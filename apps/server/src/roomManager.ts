import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  callUno,
  CARD_COLORS,
  catchUno,
  chooseSwapTarget,
  chooseTarget4,
  chooseWildColor,
  clampRules,
  decideBotMove,
  DEFAULT_HOUSE_RULES,
  drawCard,
  findBotJumpIn,
  jumpInCard,
  nextActivePlayerIndex,
  passTurn,
  playCard,
  playCards,
  respondToWild4,
  sanitizeRoomForViewer,
  shouldBotCatchUno,
  startNewGame,
} from '@uno/shared';
import type {
  AchievementId,
  AuthUser,
  BotDifficulty,
  CardColor,
  ChatMessage,
  ClientToServerEvents,
  EmoteBurst,
  GameLogEntry,
  HouseRules,
  MatchHistoryEntry,
  PlayerSeat,
  PublicRoomSummary,
  RoomState,
  RoundXpSummary,
  ServerToClientEvents,
  SoundboardBurst,
  SoundboardKey,
  TauntBurst,
} from '@uno/shared';
import { config, getEffectivePolicy } from './config.js';
import { clearRoomBanterCooldowns, maybeEmitBotBanter } from './botBanter.js';
import {
  addPublicRoom,
  appendMatchHistory,
  awardSpectatorPredictionXp,
  deleteRoom,
  getUserActiveRoom,
  listAllRoomCodes,
  listPublicRoomCodes,
  loadRoom,
  recordGameResult,
  removePublicRoom,
  saveRoom,
  setUserActiveRoom,
  updateUserProgressionAfterRound,
} from './redis.js';

type IOServer = Server<ClientToServerEvents, ServerToClientEvents>;
type IOSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

const BOT_NAMES: Record<BotDifficulty, string[]> = {
  easy: ['Bobo', 'Momo', 'Neko', 'Pipo'],
  medium: ['Kira', 'Nova', 'Zed', 'Sora'],
  hard: ['Rex', 'Vex', 'Apex', 'Luna'],
};

const BOT_AVATARS = ['🤖', '👾', '🦾', '🧠', '⚡', '🎯'];

const VALID_TAUNT_KEYS = new Set([
  'taunt_sorry',
  'taunt_no_plus4',
  'taunt_safe',
  'taunt_watch_out',
  'taunt_hurry',
  'taunt_nice',
  'taunt_uno_soon',
  'taunt_revenge',
]);

const VALID_SOUNDBOARD = new Set<SoundboardKey>(['airhorn', 'rimshot', 'applause', 'dramatic']);
const ROOM_CODE_RE = /^[A-Z0-9]{4,12}$/;

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

function makeLog(key: string, params?: Record<string, string | number>): GameLogEntry {
  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    key,
    params,
    timestamp: Date.now(),
  };
}

function hashRoomPassword(password: string): string {
  const salt = crypto.randomBytes(8).toString('hex');
  const hash = crypto.createHash('sha256').update(`${salt}:${password}`).digest('hex');
  return `${salt}:${hash}`;
}

function generateInviteToken(): string {
  return crypto.randomBytes(8).toString('hex');
}

function verifyInviteToken(candidate: string, expected: string): boolean {
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyRoomPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const actual = crypto.createHash('sha256').update(`${salt}:${password}`).digest();
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export class RoomManager {
  private rooms = new Map<string, RoomState>();
  private activeSockets = new Map<string, string>(); // userId -> socketId
  private socketToUser = new Map<string, AuthUser>(); // socketId -> user
  private socketToRoom = new Map<string, string>(); // socketId -> roomCode
  private graceTimers = new Map<string, NodeJS.Timeout>(); // userId -> timer
  private turnTimers = new Map<string, NodeJS.Timeout>(); // roomCode -> timer
  private botTimers = new Map<string, NodeJS.Timeout>(); // roomCode -> timer
  private catchTimers = new Map<string, NodeJS.Timeout>(); // roomCode -> timer
  private jumpInTimers = new Map<string, NodeJS.Timeout>(); // roomCode -> timer
  private lastChatAt = new Map<string, number>(); // socketId -> ms
  private roomsChangedTimer: NodeJS.Timeout | null = null;

  private notifyRoomsChanged(): void {
    if (this.roomsChangedTimer) return;
    this.roomsChangedTimer = setTimeout(() => {
      this.roomsChangedTimer = null;
      this.io.emit('rooms:changed');
    }, 250);
  }
  private lastEmoteAt = new Map<string, number>(); // socketId -> ms
  private lastTauntAt = new Map<string, number>(); // socketId -> ms
  private lastSoundboardAt = new Map<string, number>(); // socketId -> ms
  private lastNudgeAt = new Map<string, number>(); // "${roomCode}:${targetPlayerId}" -> ms
  private creatingSockets = new Set<string>(); // socketId -> in-flight createRoom lock
  private reaperTimer: NodeJS.Timeout | null = null;
  private startupSweepTimer: NodeJS.Timeout | null = null;

  private clearRoomNudgeCooldowns(roomCode: string): void {
    const prefix = `${roomCode}:`;
    for (const key of this.lastNudgeAt.keys()) {
      if (key.startsWith(prefix)) {
        this.lastNudgeAt.delete(key);
      }
    }
  }

  constructor(private readonly io: IOServer) {}

  startReaper(): void {
    this.stopReaper();
    this.startupSweepTimer = setTimeout(() => {
      void this.sweepRooms(false).catch((err) => {
        console.error('[Reaper] startup sweep error:', err);
      });
    }, 5000);
    this.reaperTimer = setInterval(() => {
      void this.sweepRooms(false).catch((err) => {
        console.error('[Reaper] sweep error:', err);
      });
    }, 15_000);
  }

  stopReaper(): void {
    if (this.startupSweepTimer) {
      clearTimeout(this.startupSweepTimer);
      this.startupSweepTimer = null;
    }
    if (this.reaperTimer) {
      clearInterval(this.reaperTimer);
      this.reaperTimer = null;
    }
  }

  private isUserConnectedInRoom(userId: string, roomCode: string): boolean {
    const sid = this.activeSockets.get(userId);
    return Boolean(sid && this.socketToRoom.get(sid) === roomCode);
  }

  private getLiveOnlineHumanCount(room: RoomState): number {
    return room.players.filter((p) => !p.isBot && this.isUserConnectedInRoom(p.id, room.code)).length;
  }

  private getLiveSpectatorCount(room: RoomState): number {
    return room.spectators.filter((s) => this.isUserConnectedInRoom(s.id, room.code)).length;
  }

  private reconcileRoomPresence(room: RoomState, fallbackEmptyTs?: number): boolean {
    let changed = false;
    for (const p of room.players) {
      if (!p.isBot) {
        const live = this.isUserConnectedInRoom(p.id, room.code);
        if (p.connected !== live) {
          p.connected = live;
          changed = true;
        }
      }
    }
    const beforeSpecs = room.spectators.length;
    room.spectators = room.spectators.filter((s) => this.isUserConnectedInRoom(s.id, room.code));
    if (room.spectators.length !== beforeSpecs) {
      changed = true;
    }

    const onlineHumans = this.getLiveOnlineHumanCount(room);
    const liveSpecs = room.spectators.length;
    if (onlineHumans === 0 && liveSpecs === 0) {
      if (!room.emptySince) {
        room.emptySince = fallbackEmptyTs ?? Date.now();
        changed = true;
      }
    } else if (room.emptySince) {
      room.emptySince = null;
      changed = true;
    }
    return changed;
  }

  private async forceDestroyRoom(
    room: RoomState,
    reason: 'HOST_CLOSED' | 'ADMIN_CLOSED' | 'ROOM_EXPIRED' = 'ROOM_EXPIRED',
  ): Promise<void> {
    this.clearGameTimers(room.code);
    this.clearRoomNudgeCooldowns(room.code);
    clearRoomBanterCooldowns(room.code);
    const socketsInRoom = await this.io.in(room.code).fetchSockets();
    for (const sock of socketsInRoom) {
      sock.emit('room:closed', { reason });
      this.socketToRoom.delete(sock.id);
      await sock.leave(room.code);
    }

    const idsToClear = [
      ...room.players.filter((p) => !p.isBot).map((p) => p.id),
      ...room.spectators.map((s) => s.id),
    ];
    await Promise.all(
      idsToClear.map(async (uid) => {
        const cur = await getUserActiveRoom(uid);
        if (cur === room.code) {
          await setUserActiveRoom(uid, null);
        }
      }),
    );

    this.rooms.delete(room.code);
    await deleteRoom(room.code);
    this.notifyRoomsChanged();
  }

  private async cleanupUserPreviousRoom(
    socket: IOSocket,
    user: AuthUser,
    excludeCode?: string,
  ): Promise<void> {
    const socketCode = this.socketToRoom.get(socket.id);
    const savedCode = await getUserActiveRoom(user.id);

    if (socketCode && socketCode !== excludeCode) {
      await this.leaveCurrentRoom(socket);
    }

    if (savedCode && savedCode !== excludeCode && savedCode !== socketCode) {
      const oldRoom = await this.getOrLoadRoom(savedCode);
      if (!oldRoom) {
        await setUserActiveRoom(user.id, null);
        return;
      }

      const specIdx = oldRoom.spectators.findIndex((s) => s.id === user.id);
      if (specIdx !== -1) {
        oldRoom.spectators.splice(specIdx, 1);
      }

      const seatIdx = oldRoom.players.findIndex((p) => p.id === user.id);
      if (seatIdx !== -1) {
        if (oldRoom.status === 'lobby' || oldRoom.status === 'finished') {
          const wasHost = oldRoom.players[seatIdx].isHost;
          oldRoom.players.splice(seatIdx, 1);
          const humansLeft = oldRoom.players.filter((p) => !p.isBot);
          if (wasHost && humansLeft.length > 0) {
            humansLeft[0].isHost = true;
          }
        } else {
          const seat = oldRoom.players[seatIdx];
          seat.connected = false;
          seat.botControlled = true;
          const otherLiveHumans = oldRoom.players.filter(
            (p) => !p.isBot && p.id !== user.id && this.isUserConnectedInRoom(p.id, oldRoom.code),
          );
          if (seat.isHost && otherLiveHumans.length > 0) {
            seat.isHost = false;
            otherLiveHumans[0].isHost = true;
          }
        }
      }

      await setUserActiveRoom(user.id, null);
      this.reconcileRoomPresence(oldRoom);

      if (this.getLiveOnlineHumanCount(oldRoom) === 0 && oldRoom.spectators.length === 0) {
        await this.forceDestroyRoom(oldRoom, 'ROOM_EXPIRED');
      } else {
        await this.persistAndBroadcast(oldRoom);
        if (oldRoom.status === 'playing') {
          this.scheduleTurnAndBots(oldRoom);
        }
      }
    }
  }

  async sweepRooms(forceEmpty = false): Promise<number> {
    const [pubCodes, allCodes] = await Promise.all([listPublicRoomCodes(), listAllRoomCodes()]);
    const uniqueCodes = new Set<string>([...this.rooms.keys(), ...pubCodes, ...allCodes]);
    let removed = 0;
    const now = Date.now();

    for (const code of uniqueCodes) {
      const room = await this.getOrLoadRoom(code);
      if (!room) {
        await removePublicRoom(code);
        continue;
      }

      const changed = this.reconcileRoomPresence(room, now);
      const onlineHumans = this.getLiveOnlineHumanCount(room);
      const liveSpecs = room.spectators.length;
      const emptyAgeMs = room.emptySince ? now - room.emptySince : 0;

      const policy = getEffectivePolicy();
      const idleExpired =
        now - (room.updatedAt || room.createdAt || now) >= policy.idleRoomTtlSeconds * 1000;
      const lobbyEmptyExpired =
        room.status === 'lobby' &&
        onlineHumans === 0 &&
        (forceEmpty || emptyAgeMs >= policy.emptyLobbyTtlSeconds * 1000);
      const gameEmptyExpired =
        room.status !== 'lobby' &&
        onlineHumans === 0 &&
        liveSpecs === 0 &&
        (forceEmpty || emptyAgeMs >= policy.emptyGameTtlSeconds * 1000);

      if (idleExpired || lobbyEmptyExpired || gameEmptyExpired) {
        await this.forceDestroyRoom(room, 'ROOM_EXPIRED');
        removed++;
      } else if (changed) {
        await saveRoom(room);
        this.notifyRoomsChanged();
      }
    }

    return removed;
  }

  async adminCloseRoom(rawCode: string): Promise<boolean> {
    const code = rawCode.trim().toUpperCase();
    if (!ROOM_CODE_RE.test(code)) return false;
    const room = await this.getOrLoadRoom(code);
    if (!room) {
      await deleteRoom(code);
      return false;
    }
    await this.forceDestroyRoom(room, 'ADMIN_CLOSED');
    return true;
  }

  async adminSweepEmptyRooms(): Promise<number> {
    return this.sweepRooms(true);
  }

  async getAdminOverview() {
    const [pubCodes, allCodes] = await Promise.all([listPublicRoomCodes(), listAllRoomCodes()]);
    const uniqueCodes = new Set<string>([...this.rooms.keys(), ...pubCodes, ...allCodes]);
    const rooms: Array<{
      code: string;
      name: string;
      isPublic: boolean;
      status: RoomState['status'];
      hasPassword: boolean;
      hostName: string;
      playerCount: number;
      onlineCount: number;
      spectatorCount: number;
      updatedAt: number;
    }> = [];

    for (const code of uniqueCodes) {
      const room = await this.getOrLoadRoom(code);
      if (!room) continue;
      this.reconcileRoomPresence(room, Date.now());
      const host = room.players.find((p) => p.isHost) ?? room.players[0];
      rooms.push({
        code: room.code,
        name: room.name || `UNO #${room.code}`,
        isPublic: Boolean(room.isPublic),
        status: room.status,
        hasPassword: Boolean(room.passwordHash),
        hostName: host?.displayName ?? '-',
        playerCount: room.players.length,
        onlineCount: this.getLiveOnlineHumanCount(room),
        spectatorCount: room.spectators.length,
        updatedAt: room.updatedAt || room.createdAt,
      });
    }

    rooms.sort((a, b) => b.updatedAt - a.updatedAt);

    return {
      uptimeSec: Math.round(process.uptime()),
      onlineSockets: this.activeSockets.size,
      totalRooms: rooms.length,
      publicRooms: rooms.filter((r) => r.isPublic).length,
      privateRooms: rooms.filter((r) => !r.isPublic).length,
      rooms,
    };
  }

  registerSocket(socket: IOSocket, user: AuthUser): void {
    const prevSocketId = this.activeSockets.get(user.id);
    this.activeSockets.set(user.id, socket.id);
    this.socketToUser.set(socket.id, user);

    if (prevSocketId && prevSocketId !== socket.id) {
      const prevRoomCode = this.socketToRoom.get(prevSocketId);
      this.socketToRoom.delete(prevSocketId);
      this.socketToUser.delete(prevSocketId);
      const prevSocket = this.io.sockets.sockets.get(prevSocketId);
      if (prevSocket) {
        prevSocket.emit('session:taken_over', {
          message: 'SESSION_TAKEN_OVER',
        });
        prevSocket.disconnect(true);
      }
      if (prevRoomCode) {
        void this.markSeatPendingReconnect(user.id, prevRoomCode);
      }
    }
  }

  private async markSeatPendingReconnect(userId: string, roomCode: string): Promise<void> {
    if (this.isUserConnectedInRoom(userId, roomCode)) return;
    const room = await this.getOrLoadRoom(roomCode);
    if (!room || this.isUserConnectedInRoom(userId, roomCode)) return;
    const seat = room.players.find((p) => p.id === userId);
    if (!seat) return;
    seat.connected = false;
    await this.persistAndBroadcast(room);
    if (this.isUserConnectedInRoom(userId, roomCode)) return;
    const existing = this.graceTimers.get(userId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      void this.handleGraceExpired(userId, roomCode);
    }, config.disconnectGraceMs);
    this.graceTimers.set(userId, timer);
  }

  getUser(socketId: string): AuthUser | undefined {
    return this.socketToUser.get(socketId);
  }

  getRoomCodeForSocket(socketId: string): string | undefined {
    return this.socketToRoom.get(socketId);
  }

  async getOrLoadRoom(code: string): Promise<RoomState | null> {
    const upper = code.trim().toUpperCase();
    const cached = this.rooms.get(upper);
    if (cached) return cached;
    const loaded = await loadRoom(upper);
    if (loaded) {
      loaded.rules = { ...DEFAULT_HOUSE_RULES, ...loaded.rules };
      loaded.isPublic = loaded.isPublic ?? false;
      if (!loaded.inviteToken) {
        loaded.inviteToken = generateInviteToken();
      }
      this.rooms.set(upper, loaded);
    }
    return loaded;
  }

  private getBotDelayMs(rules: HouseRules, isAutoPlayHuman = false): number {
    // Human-like pacing with ±15% natural jitter
    const fallbackSec = rules.botSpeed === 'fast' ? 1.5 : rules.botSpeed === 'slow' ? 4.5 : 3.0;
    const rawSec = rules.botDelaySeconds ?? fallbackSec;
    const clampedSec = isAutoPlayHuman ? Math.max(1.5, rawSec) : rawSec;
    const baseMs = clampedSec * 1000;
    const jitter = baseMs * (0.85 + Math.random() * 0.3);
    return Math.max(450, Math.round(jitter));
  }

  private async handleRoundFinished(room: RoomState): Promise<void> {
    if (room.status === 'finished' || room.game?.phase !== 'finished' || !room.game.winnerId) return;
    const finishedRound = room.roundNumber ?? 1;
    room.status = 'finished';
    const winner = room.players.find((p) => p.id === room.game!.winnerId);
    const pts = room.game.lastRoundPoints ?? 0;
    const winningTeam = room.game.winningTeam ?? null;

    if (room.rules.gameMode === 'team2v2' && winningTeam) {
      room.teamScores = room.teamScores ?? { A: 0, B: 0 };
      room.teamScores[winningTeam] += pts;
      room.teamSeriesWins = room.teamSeriesWins ?? { A: 0, B: 0 };
      room.teamSeriesWins[winningTeam] += 1;
      for (const p of room.players) {
        if (p.team === winningTeam) {
          p.wins = (p.wins ?? 0) + 1;
          p.score = (p.score ?? 0) + pts;
        }
      }
      if (room.rules.targetScore > 0 && room.teamScores[winningTeam] >= room.rules.targetScore) {
        room.matchWinnerTeam = winningTeam;
      } else if (
        room.rules.seriesTargetWins &&
        room.rules.seriesTargetWins > 0 &&
        room.teamSeriesWins[winningTeam] >= room.rules.seriesTargetWins
      ) {
        room.matchWinnerTeam = winningTeam;
      }
    } else if (winner) {
      winner.wins = (winner.wins ?? 0) + 1;
      winner.score = (winner.score ?? 0) + pts;
      room.seriesWins = room.seriesWins ?? {};
      room.seriesWins[winner.id] = (room.seriesWins[winner.id] ?? 0) + 1;
      if (room.rules.targetScore > 0 && winner.score >= room.rules.targetScore) {
        room.matchWinnerId = winner.id;
      } else if (
        room.rules.seriesTargetWins &&
        room.rules.seriesTargetWins > 0 &&
        room.seriesWins[winner.id] >= room.rules.seriesTargetWins
      ) {
        room.matchWinnerId = winner.id;
      }
    }

    if (winner && (winner.isBot || winner.botControlled)) {
      maybeEmitBotBanter(this.io, room, winner.id, 'bot_won');
    }

    // Evaluate Spectator Predictions (+30 XP for registered accounts)
    const predictionWinners: Array<{ userId: string; displayName: string; xpAwarded: number }> = [];
    for (const spec of room.spectators) {
      if (!spec.predictedWinnerId) continue;
      const target = room.players.find((p) => p.id === spec.predictedWinnerId);
      const isCorrect =
        room.rules.gameMode === 'team2v2' && winningTeam
          ? target?.team === winningTeam
          : spec.predictedWinnerId === winner?.id;
      if (!isCorrect) continue;
      let xpAwarded = 0;
      if (!spec.id.startsWith('guest_')) {
        const xpRes = await awardSpectatorPredictionXp(spec.id, 30).catch(() => null);
        xpAwarded = xpRes?.xpAwarded ?? 0;
      }
      predictionWinners.push({
        userId: spec.id,
        displayName: spec.displayName,
        xpAwarded,
      });
    }
    room.roundPredictionWinners = predictionWinners;

    // Persist stats, achievements, XP & daily quests for registered human accounts
    const unlockedByUser: Record<string, AchievementId[]> = {};
    const xpByUser: Record<string, RoundXpSummary> = {};
    const isSpecialMode = Boolean(
      room.rules.flipMode || room.rules.noMercyMode || room.rules.chaosMode,
    );
    await Promise.all(
      room.players
        .filter((p) => !p.isBot && !p.id.startsWith('guest_'))
        .map(async (p) => {
          const didWin =
            room.rules.gameMode === 'team2v2' && winningTeam
              ? p.team === winningTeam
              : p.id === winner?.id;
          const rs = room.game?.roundStats?.[p.id];
          const roundAch: AchievementId[] = [];
          if (rs) {
            if (rs.challengeWins >= 1) roundAch.push('bluff_buster');
            if (rs.maxCombo >= 3) roundAch.push('combo_master');
            if (rs.unoCatches >= 1) roundAch.push('eagle_eye');
          }
          if (didWin && room.game?.wonByJumpIn && p.id === winner?.id) {
            roundAch.push('jump_in_winner');
          }
          const res = await recordGameResult(p.id, didWin, didWin ? pts : 0, roundAch).catch(
            () => null,
          );
          if (res && res.newlyUnlocked.length > 0) {
            unlockedByUser[p.id] = res.newlyUnlocked;
          }
          const xpSummary = await updateUserProgressionAfterRound(p.id, {
            won: didWin,
            streak: res?.stats.currentStreak ?? 0,
            isSpecialMode,
            actionsPlayed: rs?.actionsPlayed ?? 0,
            unoCalls: rs?.unoCalls ?? 0,
          }).catch(() => null);
          if (xpSummary) {
            xpByUser[p.id] = xpSummary;
          }
          const seriesLabel =
            room.rules.seriesTargetWins === 2
              ? 'Bo3'
              : room.rules.seriesTargetWins === 3
                ? 'Bo5'
                : undefined;
          const durationSec =
            room.game?.startedAtMs && room.game?.finishedAtMs
              ? Math.max(1, Math.round((room.game.finishedAtMs - room.game.startedAtMs) / 1000))
              : undefined;
          const historyEntry: MatchHistoryEntry = {
            id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            timestamp: Date.now(),
            won: didWin,
            mode: room.rules.gameMode,
            noMercy: room.rules.noMercyMode,
            chaos: room.rules.chaosMode,
            flipMode: Boolean(room.rules.flipMode),
            seriesLabel,
            points: didWin ? pts : 0,
            playerCount: room.players.length,
            winnerName: winner?.displayName ?? '',
            durationSec,
            totalTurns: room.game?.turnSeq,
            timelineSummary: (room.game?.timelineEvents ?? []).slice(-8),
          };
          await appendMatchHistory(p.id, historyEntry).catch(() => undefined);
        }),
    );
    if (room.status !== 'finished' || (room.roundNumber ?? 1) !== finishedRound) {
      return;
    }
    room.roundUnlockedByUser = unlockedByUser;
    room.roundXpByUser = xpByUser;
    this.notifyRoomsChanged();
  }

  private async persistAndBroadcast(room: RoomState, sfx?: string): Promise<void> {
    room.updatedAt = Date.now();
    this.rooms.set(room.code, room);
    await saveRoom(room);
    if (room.status !== 'playing') {
      this.notifyRoomsChanged();
    }

    const socketsInRoom = await this.io.in(room.code).fetchSockets();
    for (const sock of socketsInRoom) {
      const user = this.socketToUser.get(sock.id);
      if (user) {
        sock.emit('room:state', sanitizeRoomForViewer(room, user.id));
        if (sfx) {
          sock.emit('game:sfx', { sound: sfx });
        }
      }
    }
  }

  private pushLog(room: RoomState, log?: GameLogEntry): void {
    if (!log) return;
    room.eventLog = [...room.eventLog.slice(-49), log];
  }

  private clearGameTimers(roomCode: string): void {
    const tt = this.turnTimers.get(roomCode);
    if (tt) {
      clearTimeout(tt);
      this.turnTimers.delete(roomCode);
    }
    const bt = this.botTimers.get(roomCode);
    if (bt) {
      clearTimeout(bt);
      this.botTimers.delete(roomCode);
    }
    const ct = this.catchTimers.get(roomCode);
    if (ct) {
      clearTimeout(ct);
      this.catchTimers.delete(roomCode);
    }
    const jt = this.jumpInTimers.get(roomCode);
    if (jt) {
      clearTimeout(jt);
      this.jumpInTimers.delete(roomCode);
    }
  }

  private scheduleTurnAndBots(room: RoomState): void {
    this.clearGameTimers(room.code);
    if (
      room.status !== 'playing' ||
      !room.game ||
      room.game.phase === 'finished' ||
      room.game.paused
    ) {
      return;
    }

    const expectedSeq = room.game.turnSeq;
    const currentPlayer = room.players[room.game.currentPlayerIndex];

    // Turn timer
    if (room.game.turnDeadlineMs && room.rules.turnTimerSeconds > 0) {
      const delay = Math.max(500, room.game.turnDeadlineMs - Date.now());
      const timer = setTimeout(() => {
        void this.handleTurnTimeout(room.code, expectedSeq);
      }, delay);
      this.turnTimers.set(room.code, timer);
    }

    // Bot turn scheduler (add 2.2s pause if a Chaos Event just popped so humans can read it)
    if (currentPlayer && (currentPlayer.isBot || currentPlayer.botControlled)) {
      const isAutoPlayHuman = !currentPlayer.isBot && currentPlayer.botControlled;
      const chaosAgo = room.game.lastDisruptionEvent
        ? Date.now() - room.game.lastDisruptionEvent.timestamp
        : 99_999;
      const chaosPause = chaosAgo < 3200 ? 2200 : 0;
      const delay = this.getBotDelayMs(room.rules, isAutoPlayHuman) + chaosPause;
      const botTimer = setTimeout(() => {
        void this.executeBotTurn(room.code, expectedSeq);
      }, delay);
      this.botTimers.set(room.code, botTimer);
    }

    // Bot Jump-In scheduler (give human players a 1.8–3.2s window first)
    if (room.rules.jumpIn && room.game.phase === 'playing' && room.game.pendingDraw === 0) {
      const candidateBots = room.players.filter(
        (p, idx) => idx !== room.game!.currentPlayerIndex && (p.isBot || p.botControlled),
      );
      for (const bot of candidateBots) {
        const diff = bot.botDifficulty ?? 'medium';
        const cardId = findBotJumpIn(room.players, room.game, room.rules, bot.id, diff);
        if (cardId) {
          const jumpDelay = 1800 + Math.floor(Math.random() * 1400);
          const jumpTimer = setTimeout(() => {
            void this.executeBotJumpIn(room.code, expectedSeq, bot.id, cardId);
          }, jumpDelay);
          this.jumpInTimers.set(room.code, jumpTimer);
          break;
        }
      }
    }

    // Bot UNO catch scheduler (2.8–4.5s reaction window)
    if (room.game.unoVulnerablePlayerId) {
      const vulnerableId = room.game.unoVulnerablePlayerId;
      const activeBots = room.players.filter(
        (p) => !p.eliminated && (p.isBot || p.botControlled) && p.id !== vulnerableId,
      );
      if (activeBots.length > 0) {
        const catcher = activeBots[Math.floor(Math.random() * activeBots.length)];
        const diff = catcher.botDifficulty ?? 'medium';
        if (shouldBotCatchUno(diff)) {
          const catchDelay = 2800 + Math.floor(Math.random() * 1700);
          const catchTimer = setTimeout(() => {
            void this.executeBotCatch(room.code, expectedSeq, catcher.id, vulnerableId);
          }, catchDelay);
          this.catchTimers.set(room.code, catchTimer);
        }
      }
    }
  }

  private async executeBotCatch(
    roomCode: string,
    expectedSeq: number,
    catcherId: string,
    targetId: string,
  ): Promise<void> {
    const room = await this.getOrLoadRoom(roomCode);
    if (!room || room.status !== 'playing' || !room.game || room.game.paused) return;
    if (room.game.turnSeq !== expectedSeq) return;
    if (room.game.unoVulnerablePlayerId !== targetId) return;

    try {
      const res = catchUno(room.players, room.game, catcherId, targetId, Math.random, room.rules);
      room.players = res.players;
      room.game = res.game;
      this.pushLog(room, res.log);
      maybeEmitBotBanter(this.io, room, catcherId, 'bot_caught_someone');
      await this.handleRoundFinished(room);
      await this.persistAndBroadcast(room, res.sfx);
      this.scheduleTurnAndBots(room);
    } catch {
      // Ignore if state changed concurrently
    }
  }

  private async executeBotJumpIn(
    roomCode: string,
    expectedSeq: number,
    botId: string,
    cardId: string,
  ): Promise<void> {
    const room = await this.getOrLoadRoom(roomCode);
    if (!room || room.status !== 'playing' || !room.game || room.game.paused || room.game.phase !== 'playing') return;
    if (room.game.turnSeq !== expectedSeq) return;

    try {
      const res = jumpInCard(room.players, room.game, room.rules, botId, cardId);
      room.players = res.players;
      room.game = res.game;
      this.pushLog(room, res.log);
      await this.handleRoundFinished(room);
      await this.persistAndBroadcast(room, res.sfx);
      this.scheduleTurnAndBots(room);
    } catch {
      // Ignore if state changed
    }
  }

  private async executeBotTurn(roomCode: string, expectedSeq: number): Promise<void> {
    const room = await this.getOrLoadRoom(roomCode);
    if (!room || room.status !== 'playing' || !room.game || room.game.paused || room.game.phase === 'finished') return;
    if (room.game.turnSeq !== expectedSeq) return;

    const current = room.players[room.game.currentPlayerIndex];
    if (!current || (!current.isBot && !current.botControlled)) return;

    const diff = current.botDifficulty ?? 'medium';
    const decision = decideBotMove(room.players, room.game, room.rules, current.id, diff);
    if (!decision) return;

    try {
      let res;
      if (decision.type === 'play_card') {
        if (decision.callUnoFirst && current.hand.length === 2) {
          const unoRes = callUno(room.players, room.game, current.id, room.rules);
          room.players = unoRes.players;
          room.game = unoRes.game;
          this.pushLog(room, unoRes.log);
          maybeEmitBotBanter(this.io, room, current.id, 'bot_uno');
        }
        res = playCard(
          room.players,
          room.game,
          room.rules,
          current.id,
          decision.cardId,
          decision.chosenColor,
        );
      } else if (decision.type === 'play_cards') {
        if (decision.callUnoFirst) {
          const unoRes = callUno(room.players, room.game, current.id, room.rules);
          room.players = unoRes.players;
          room.game = unoRes.game;
          this.pushLog(room, unoRes.log);
          maybeEmitBotBanter(this.io, room, current.id, 'bot_uno');
        }
        res = playCards(room.players, room.game, room.rules, current.id, decision.cardIds);
      } else if (decision.type === 'draw_card') {
        res = drawCard(room.players, room.game, room.rules, current.id);
        if (res.log?.key === 'drew_penalty' && Number(res.log.params?.count ?? 0) >= 4) {
          maybeEmitBotBanter(this.io, room, current.id, 'bot_hit_heavy');
        }
      } else if (decision.type === 'pass_turn') {
        res = passTurn(room.players, room.game, room.rules, current.id);
      } else if (decision.type === 'choose_color') {
        res = chooseWildColor(room.players, room.game, room.rules, current.id, decision.color);
      } else if (decision.type === 'choose_swap') {
        res = chooseSwapTarget(
          room.players,
          room.game,
          room.rules,
          current.id,
          decision.targetPlayerId,
        );
      } else if (decision.type === 'choose_target4') {
        res = chooseTarget4(
          room.players,
          room.game,
          room.rules,
          current.id,
          decision.color,
          decision.targetPlayerId,
        );
        maybeEmitBotBanter(this.io, room, current.id, 'bot_dealt_heavy');
        maybeEmitBotBanter(this.io, room, decision.targetPlayerId, 'bot_hit_heavy');
      } else {
        res = respondToWild4(room.players, room.game, room.rules, current.id, decision.action);
      }

      room.players = res.players;
      room.game = res.game;
      this.pushLog(room, res.log);
      await this.handleRoundFinished(room);
      await this.persistAndBroadcast(room, res.sfx);
      this.scheduleTurnAndBots(room);
    } catch (err) {
      console.error('[Bot] turn error:', err);
    }
  }

  private async handleTurnTimeout(roomCode: string, expectedSeq: number): Promise<void> {
    const room = await this.getOrLoadRoom(roomCode);
    if (!room || room.status !== 'playing' || !room.game || room.game.paused || room.game.phase === 'finished') return;
    if (room.game.turnSeq !== expectedSeq) return;

    const current = room.players[room.game.currentPlayerIndex];
    if (!current) return;

    try {
      let res;
      const bannedColor =
        room.game.activeDisruption?.type === 'ban_color'
          ? room.game.activeDisruption.bannedColor
          : undefined;
      const validColors = CARD_COLORS.filter((c) => c !== bannedColor);

      if (room.game.phase === 'awaiting_wild_color') {
        const color = validColors[Math.floor(Math.random() * validColors.length)] ?? 'red';
        res = chooseWildColor(room.players, room.game, room.rules, current.id, color);
      } else if (room.game.phase === 'awaiting_swap_target') {
        const others = room.players.filter((p) => p.id !== current.id && !p.eliminated);
        if (others.length === 0) return;
        const target = others[Math.floor(Math.random() * others.length)];
        res = chooseSwapTarget(room.players, room.game, room.rules, current.id, target.id);
      } else if (room.game.phase === 'awaiting_target4') {
        const color = validColors[Math.floor(Math.random() * validColors.length)] ?? 'red';
        const others = room.players.filter((p) => p.id !== current.id && !p.eliminated);
        if (others.length === 0) return;
        const target = others[Math.floor(Math.random() * others.length)];
        res = chooseTarget4(room.players, room.game, room.rules, current.id, color, target.id);
        maybeEmitBotBanter(this.io, room, target.id, 'bot_hit_heavy');
      } else if (room.game.phase === 'awaiting_wild4_response') {
        res = respondToWild4(room.players, room.game, room.rules, current.id, 'accept');
      } else if (room.game.hasDrawnThisTurn && !room.rules.drawUntilPlayable) {
        res = passTurn(room.players, room.game, room.rules, current.id);
      } else {
        res = drawCard(room.players, room.game, room.rules, current.id);
        // If drawUntilPlayable kept turn on same player, force pass to next active seat
        if (
          res.game.phase === 'playing' &&
          room.rules.drawUntilPlayable &&
          res.game.currentPlayerIndex === room.game.currentPlayerIndex
        ) {
          res.game.currentPlayerIndex = nextActivePlayerIndex(
            res.players,
            res.game.currentPlayerIndex,
            res.game.direction,
            1,
          );
          res.game.lastDrawnCardId = null;
          res.game.turnSeq += 1;
        }
      }

      room.players = res.players;
      room.game = res.game;
      this.pushLog(room, makeLog('turn_timeout', { player: current.displayName }));
      await this.handleRoundFinished(room);
      await this.persistAndBroadcast(room, res.sfx);
      this.scheduleTurnAndBots(room);
    } catch (err) {
      console.error('[Timeout] error:', err);
    }
  }

  async createRoom(
    socket: IOSocket,
    rulesPatch?: Partial<HouseRules>,
    isPublic = true,
    rawName?: string,
    rawPassword?: string,
  ): Promise<string> {
    const user = this.socketToUser.get(socket.id);
    if (!user) throw new Error('Unauthorized');
    if (this.creatingSockets.has(socket.id)) {
      throw new Error('RATE_LIMITED');
    }

    this.creatingSockets.add(socket.id);
    try {
      if (this.rooms.size >= config.maxTotalRooms) {
        throw new Error('MAX_ROOMS_REACHED');
      }
      if (isPublic) {
        const publicRooms = await this.listPublicRooms();
        if (publicRooms.length >= getEffectivePolicy().maxPublicRooms) {
          throw new Error('MAX_PUBLIC_ROOMS_REACHED');
        }
      }

      const cleanedPw = rawPassword?.trim().slice(0, 16) ?? '';
      if (cleanedPw.length > 0 && cleanedPw.length < 4) {
        throw new Error('PASSWORD_TOO_SHORT');
      }
      const passwordHash = cleanedPw.length >= 4 ? hashRoomPassword(cleanedPw) : null;

      // Enforce 1-room-per-user: clean up any previous room before creating a new one
      await this.cleanupUserPreviousRoom(socket, user);

      let code = generateRoomCode();
      while (await this.getOrLoadRoom(code)) {
        code = generateRoomCode();
      }

      const rules = clampRules(rulesPatch ?? {}, DEFAULT_HOUSE_RULES);

      const trimmedName = rawName?.trim().slice(0, 32);
      const roomName = trimmedName || `${user.displayName}'s Table`;

      const hostSeat: PlayerSeat = {
        id: user.id,
        displayName: user.displayName,
        avatar: user.avatar,
        avatarFrame: user.avatarFrame ?? 'none',
        cardBack: user.cardBack ?? 'classic',
        level: user.stats?.level,
        isBot: false,
        isHost: true,
        ready: true,
        connected: true,
        botControlled: false,
        hand: [],
        calledUno: false,
        wins: 0,
        score: 0,
      };

      const room: RoomState = {
        code,
        name: roomName,
        isPublic,
        passwordHash,
        inviteToken: generateInviteToken(),
        status: 'lobby',
        rules,
        players: [hostSeat],
        spectators: [],
        game: null,
        roundNumber: 1,
        teamScores: { A: 0, B: 0 },
        matchWinnerId: null,
        matchWinnerTeam: null,
        chat: [],
        eventLog: [makeLog('room_created', { player: user.displayName })],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      await socket.join(code);
      this.socketToRoom.set(socket.id, code);
      await setUserActiveRoom(user.id, code);
      if (isPublic) {
        await addPublicRoom(code);
      }
      await this.persistAndBroadcast(room);
      this.notifyRoomsChanged();
      return code;
    } finally {
      this.creatingSockets.delete(socket.id);
    }
  }

  async quickPlay(socket: IOSocket): Promise<string> {
    const user = this.socketToUser.get(socket.id);
    if (!user) throw new Error('Unauthorized');
    const code = await this.createRoom(socket, undefined, false, `${user.displayName} vs Bots`);
    await this.addBot(socket, 'easy');
    await this.addBot(socket, 'medium');
    await this.addBot(socket, 'hard');
    await this.startGame(socket);
    return code;
  }

  async updateRoomName(socket: IOSocket, rawName: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'lobby') throw new Error('Can only rename room in lobby');
    const cleaned = rawName.trim().slice(0, 32);
    if (!cleaned) return;
    room.name = cleaned;
    await this.persistAndBroadcast(room);
  }

  async shuffleSeats(socket: IOSocket): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'lobby') throw new Error('Can only shuffle seats in lobby');
    for (let i = room.players.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [room.players[i], room.players[j]] = [room.players[j], room.players[i]];
    }
    await this.persistAndBroadcast(room);
  }

  async transferHost(socket: IOSocket, targetPlayerId: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'lobby') throw new Error('Can only transfer host in lobby');
    if (targetPlayerId === user.id) return;
    const target = room.players.find((p) => p.id === targetPlayerId && !p.isBot);
    if (!target) throw new Error('Target must be a human player');
    for (const p of room.players) {
      p.isHost = p.id === target.id;
    }
    this.pushLog(room, makeLog('host_transferred', { player: target.displayName }));
    await this.persistAndBroadcast(room);
  }

  async updateVisibility(socket: IOSocket, isPublic: boolean): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'lobby') throw new Error('Can only change visibility in lobby');
    if (isPublic && !room.isPublic) {
      const publicRooms = await this.listPublicRooms();
      if (publicRooms.length >= getEffectivePolicy().maxPublicRooms) {
        throw new Error('MAX_PUBLIC_ROOMS_REACHED');
      }
    }
    room.isPublic = isPublic;
    if (isPublic) {
      await addPublicRoom(room.code);
    } else {
      await removePublicRoom(room.code);
    }
    await this.persistAndBroadcast(room);
  }

  async updatePassword(socket: IOSocket, rawPassword?: string | null): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'lobby') throw new Error('Can only change password in lobby');
    const cleaned = (rawPassword ?? '').trim().slice(0, 16);
    if (!cleaned) {
      room.passwordHash = null;
    } else if (cleaned.length < 4) {
      throw new Error('PASSWORD_TOO_SHORT');
    } else {
      room.passwordHash = hashRoomPassword(cleaned);
    }
    room.inviteToken = generateInviteToken();
    await this.persistAndBroadcast(room);
  }

  async nudgePlayer(socket: IOSocket, targetPlayerId: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'lobby') throw new Error('Can only nudge in lobby');
    const target = room.players.find((p) => p.id === targetPlayerId);
    if (!target || target.isBot || target.isHost) {
      throw new Error('Invalid nudge target');
    }
    if (target.ready) {
      throw new Error('PLAYER_ALREADY_READY');
    }
    const key = `${room.code}:${targetPlayerId}`;
    const now = Date.now();
    const last = this.lastNudgeAt.get(key) ?? 0;
    if (now - last < 10_000) {
      throw new Error('NUDGE_COOLDOWN');
    }
    this.lastNudgeAt.set(key, now);
    this.io.to(room.code).emit('room:nudged', {
      id: `nudge_${now}_${Math.random().toString(36).slice(2, 6)}`,
      fromName: user.displayName,
      targetPlayerId,
      timestamp: now,
    });
  }

  async toggleReady(socket: IOSocket): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'lobby') throw new Error('Can only toggle ready in lobby');
    const seat = room.players.find((p) => p.id === user.id);
    if (!seat || seat.isHost || seat.isBot) return;
    seat.ready = !seat.ready;
    await this.persistAndBroadcast(room);
  }

  async listPublicRooms(includeEmpty = false): Promise<PublicRoomSummary[]> {
    const codes = await listPublicRoomCodes();
    const summaries: PublicRoomSummary[] = [];
    for (const code of codes) {
      const room = await this.getOrLoadRoom(code);
      if (!room || !room.isPublic) {
        await removePublicRoom(code);
        continue;
      }
      const host = room.players.find((p) => p.isHost) ?? room.players[0];
      if (!host) continue;

      this.reconcileRoomPresence(room, Date.now());
      const onlineCount = this.getLiveOnlineHumanCount(room);
      if (!includeEmpty && onlineCount === 0) {
        continue;
      }

      summaries.push({
        code: room.code,
        name: room.name || `UNO #${room.code}`,
        status: room.status,
        hasPassword: Boolean(room.passwordHash),
        hostName: host.displayName,
        hostAvatar: host.avatar,
        playerCount: room.players.length,
        onlineCount,
        maxPlayers: 8,
        spectatorCount: room.spectators.length,
        rules: room.rules,
        createdAt: room.createdAt,
        updatedAt: room.updatedAt || room.createdAt,
      });
    }
    return summaries.sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'lobby' ? -1 : 1;
      }
      if (a.onlineCount !== b.onlineCount) {
        return b.onlineCount - a.onlineCount;
      }
      return b.updatedAt - a.updatedAt;
    });
  }

  async joinRoom(
    socket: IOSocket,
    rawCode: string,
    rawPassword?: string,
    rawInviteToken?: string,
  ): Promise<string> {
    const user = this.socketToUser.get(socket.id);
    if (!user) throw new Error('Unauthorized');

    const code = rawCode.trim().toUpperCase();
    if (!ROOM_CODE_RE.test(code)) throw new Error('ROOM_NOT_FOUND');
    const room = await this.getOrLoadRoom(code);
    if (!room) throw new Error('ROOM_NOT_FOUND');

    if (room.kickedIds?.includes(user.id)) {
      throw new Error('KICKED_FROM_ROOM');
    }

    const existingSeat = room.players.find((p) => p.id === user.id);
    const existingSpectator = room.spectators.find((s) => s.id === user.id);

    if (!existingSeat && !existingSpectator) {
      if (room.passwordHash) {
        const tokenValid = Boolean(
          rawInviteToken &&
            room.inviteToken &&
            verifyInviteToken(rawInviteToken.trim(), room.inviteToken),
        );
        if (!tokenValid) {
          const candidate = rawPassword?.trim() ?? '';
          if (!candidate) throw new Error('PASSWORD_REQUIRED');
          if (!verifyRoomPassword(candidate, room.passwordHash)) {
            throw new Error('WRONG_PASSWORD');
          }
        }
      }
      if (room.status === 'lobby' && room.players.length >= 8) {
        throw new Error('ROOM_FULL');
      }
      if (room.status !== 'lobby' && room.spectators.length >= 50) {
        throw new Error('SPECTATORS_FULL');
      }
    }

    await this.cleanupUserPreviousRoom(socket, user, code);

    const grace = this.graceTimers.get(user.id);
    if (grace) {
      clearTimeout(grace);
      this.graceTimers.delete(user.id);
    }

    if (existingSeat) {
      // Reconnect or cross-device seat takeover
      existingSeat.connected = true;
      existingSeat.botControlled = false;
      existingSeat.displayName = user.displayName;
      existingSeat.avatar = user.avatar;
      existingSeat.avatarFrame = user.avatarFrame ?? existingSeat.avatarFrame ?? 'none';
      existingSeat.cardBack = user.cardBack ?? existingSeat.cardBack ?? 'classic';
      existingSeat.level = user.stats?.level ?? existingSeat.level;
      await socket.join(code);
      this.socketToRoom.set(socket.id, code);
      await setUserActiveRoom(user.id, code);
      this.pushLog(room, makeLog('player_reconnected', { player: user.displayName }));
      await this.persistAndBroadcast(room);
      this.scheduleTurnAndBots(room);
      return code;
    }

    if (existingSpectator) {
      existingSpectator.displayName = user.displayName;
      existingSpectator.avatar = user.avatar;
      await socket.join(code);
      this.socketToRoom.set(socket.id, code);
      await setUserActiveRoom(user.id, code);
      await this.persistAndBroadcast(room);
      return code;
    }

    if (room.status === 'lobby') {
      if (room.players.length >= 8) {
        throw new Error('ROOM_FULL');
      }
      room.players.push({
        id: user.id,
        displayName: user.displayName,
        avatar: user.avatar,
        avatarFrame: user.avatarFrame ?? 'none',
        cardBack: user.cardBack ?? 'classic',
        level: user.stats?.level,
        isBot: false,
        isHost: false,
        ready: false,
        connected: true,
        botControlled: false,
        hand: [],
        calledUno: false,
        wins: 0,
        score: 0,
      });
      this.pushLog(room, makeLog('player_joined', { player: user.displayName }));
    } else {
      // Join as Spectator
      room.spectators.push({
        id: user.id,
        displayName: user.displayName,
        avatar: user.avatar,
        wantsToJoinNext: false,
      });
      this.pushLog(room, makeLog('spectator_joined', { player: user.displayName }));
    }

    await socket.join(code);
    this.socketToRoom.set(socket.id, code);
    await setUserActiveRoom(user.id, code);
    await this.persistAndBroadcast(room);
    this.notifyRoomsChanged();
    return code;
  }

  async leaveCurrentRoom(socket: IOSocket): Promise<void> {
    const user = this.socketToUser.get(socket.id);
    const code = this.socketToRoom.get(socket.id);
    if (!user || !code) return;

    this.socketToRoom.delete(socket.id);
    await socket.leave(code);
    await setUserActiveRoom(user.id, null);

    const room = await this.getOrLoadRoom(code);
    if (!room) return;

    const specIdx = room.spectators.findIndex((s) => s.id === user.id);
    if (specIdx !== -1) {
      room.spectators.splice(specIdx, 1);
      this.reconcileRoomPresence(room);
      if (this.getLiveOnlineHumanCount(room) === 0 && room.spectators.length === 0) {
        await this.forceDestroyRoom(room, 'ROOM_EXPIRED');
      } else {
        await this.persistAndBroadcast(room);
      }
      return;
    }

    const seatIdx = room.players.findIndex((p) => p.id === user.id);
    if (seatIdx === -1) return;

    if (room.status === 'lobby' || room.status === 'finished') {
      const wasHost = room.players[seatIdx].isHost;
      room.players.splice(seatIdx, 1);
      const humansLeft = room.players.filter((p) => !p.isBot);
      if (humansLeft.length === 0) {
        await this.forceDestroyRoom(room, 'ROOM_EXPIRED');
        return;
      }
      if (wasHost) {
        humansLeft[0].isHost = true;
      }
      this.pushLog(room, makeLog('player_left', { player: user.displayName }));
      await this.persistAndBroadcast(room);
      return;
    }

    // Mid-game leave: mark as botControlled, or destroy immediately if no live humans remain
    const seat = room.players[seatIdx];
    seat.connected = false;
    seat.botControlled = true;
    const humansConnected = room.players.filter(
      (p) => !p.isBot && p.id !== user.id && this.isUserConnectedInRoom(p.id, room.code),
    );
    const liveSpecs = room.spectators.filter((s) => this.isUserConnectedInRoom(s.id, room.code));
    if (humansConnected.length === 0 && liveSpecs.length === 0) {
      await this.forceDestroyRoom(room, 'ROOM_EXPIRED');
      return;
    }
    if (seat.isHost && humansConnected.length > 0) {
      seat.isHost = false;
      humansConnected[0].isHost = true;
    }
    this.pushLog(room, makeLog('player_bot_takeover', { player: user.displayName }));
    await this.persistAndBroadcast(room);
    this.scheduleTurnAndBots(room);
  }

  async handleDisconnect(socket: IOSocket): Promise<void> {
    const user = this.socketToUser.get(socket.id);
    const code = this.socketToRoom.get(socket.id);

    this.socketToUser.delete(socket.id);
    this.socketToRoom.delete(socket.id);
    this.lastChatAt.delete(socket.id);
    this.lastEmoteAt.delete(socket.id);
    this.lastTauntAt.delete(socket.id);
    this.lastSoundboardAt.delete(socket.id);

    if (!user) return;
    // If another socket already took over this userId, do NOT mark offline!
    if (this.activeSockets.get(user.id) !== socket.id) {
      return;
    }
    this.activeSockets.delete(user.id);

    if (!code) return;
    const room = await this.getOrLoadRoom(code);
    if (!room) return;
    if (this.isUserConnectedInRoom(user.id, code)) return;

    const seat = room.players.find((p) => p.id === user.id);
    if (!seat) {
      // Spectator disconnected
      room.spectators = room.spectators.filter((s) => s.id !== user.id);
      const curActive = await getUserActiveRoom(user.id);
      if (curActive === code) {
        await setUserActiveRoom(user.id, null);
      }
      this.reconcileRoomPresence(room);
      await this.persistAndBroadcast(room);
      return;
    }

    seat.connected = false;
    await this.persistAndBroadcast(room);
    if (this.isUserConnectedInRoom(user.id, code)) return;

    const existingGrace = this.graceTimers.get(user.id);
    if (existingGrace) {
      clearTimeout(existingGrace);
    }
    const timer = setTimeout(() => {
      void this.handleGraceExpired(user.id, code);
    }, config.disconnectGraceMs);
    this.graceTimers.set(user.id, timer);
  }

  private async handleGraceExpired(userId: string, roomCode: string): Promise<void> {
    this.graceTimers.delete(userId);
    if (this.isUserConnectedInRoom(userId, roomCode)) return;

    const room = await this.getOrLoadRoom(roomCode);
    if (!room) return;

    const seatIdx = room.players.findIndex((p) => p.id === userId);
    if (seatIdx === -1) return;
    const seat = room.players[seatIdx];
    if (seat.connected || this.isUserConnectedInRoom(userId, roomCode)) return;

    if (room.status === 'lobby') {
      const wasHost = seat.isHost;
      room.players.splice(seatIdx, 1);
      const curActive = await getUserActiveRoom(userId);
      if (curActive === roomCode) {
        await setUserActiveRoom(userId, null);
      }

      const humansLeft = room.players.filter((p) => !p.isBot);
      if (humansLeft.length === 0) {
        await this.forceDestroyRoom(room, 'ROOM_EXPIRED');
        return;
      }
      if (wasHost) {
        const liveNext = humansLeft.find((h) => this.isUserConnectedInRoom(h.id, roomCode));
        (liveNext ?? humansLeft[0]).isHost = true;
      }
      this.reconcileRoomPresence(room);
      this.pushLog(room, makeLog('player_left', { player: seat.displayName }));
      await this.persistAndBroadcast(room);
      return;
    }

    if (room.status === 'playing') {
      seat.botControlled = true;
      const liveHumans = room.players.filter(
        (p) => !p.isBot && this.isUserConnectedInRoom(p.id, roomCode),
      );
      const liveSpecs = this.getLiveSpectatorCount(room);

      if (liveHumans.length === 0 && liveSpecs === 0) {
        this.reconcileRoomPresence(room);
        this.clearGameTimers(room.code);
        await saveRoom(room);
        return;
      }

      if (seat.isHost && liveHumans.length > 0) {
        seat.isHost = false;
        liveHumans[0].isHost = true;
      }
      this.pushLog(room, makeLog('player_bot_takeover', { player: seat.displayName }));
      await this.persistAndBroadcast(room);
      this.scheduleTurnAndBots(room);
      return;
    }

    // Finished room: reconcile emptySince so reaper cleans it up
    if (this.reconcileRoomPresence(room)) {
      await saveRoom(room);
    }
  }

  async syncUserProfileInActiveRoom(user: AuthUser): Promise<void> {
    const sid = this.activeSockets.get(user.id);
    if (sid) {
      this.socketToUser.set(sid, user);
    }
    const code = await getUserActiveRoom(user.id);
    if (!code) return;
    const room = await this.getOrLoadRoom(code);
    if (!room) return;

    let changed = false;
    const seat = room.players.find((p) => p.id === user.id);
    if (seat) {
      seat.displayName = user.displayName;
      seat.avatar = user.avatar;
      seat.avatarFrame = user.avatarFrame ?? 'none';
      seat.cardBack = user.cardBack ?? 'classic';
      changed = true;
    }
    const spec = room.spectators.find((s) => s.id === user.id);
    if (spec) {
      spec.displayName = user.displayName;
      spec.avatar = user.avatar;
      changed = true;
    }
    if (changed) {
      await this.persistAndBroadcast(room);
    }
  }

  private requireContext(socket: IOSocket): { user: AuthUser; room: RoomState } {
    const user = this.socketToUser.get(socket.id);
    const code = this.socketToRoom.get(socket.id);
    if (!user || !code) throw new Error('Not in a room');
    const room = this.rooms.get(code);
    if (!room) throw new Error('Room not found');
    return { user, room };
  }

  private requireHost(room: RoomState, userId: string): void {
    const seat = room.players.find((p) => p.id === userId);
    if (!seat?.isHost) throw new Error('Only host can perform this action');
  }

  async updateRules(socket: IOSocket, patch: Partial<HouseRules>): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'lobby') throw new Error('Can only change rules in lobby');

    room.rules = clampRules(patch, room.rules);
    await this.persistAndBroadcast(room);
  }

  async addBot(socket: IOSocket, difficulty: BotDifficulty): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'lobby') throw new Error('Can only add bots in lobby');
    if (room.players.length >= 8) throw new Error('ROOM_FULL');
    const validDiff: BotDifficulty =
      difficulty === 'easy' || difficulty === 'medium' || difficulty === 'hard'
        ? difficulty
        : 'medium';

    const usedNames = new Set(room.players.map((p) => p.displayName));
    const pool = BOT_NAMES[validDiff];
    const picked = pool.find((n) => !usedNames.has(`Bot ${n}`));
    const displayName = picked ? `Bot ${picked}` : `Bot #${room.players.length + 1}`;
    const avatar = BOT_AVATARS[room.players.length % BOT_AVATARS.length];

    room.players.push({
      id: `bot_${crypto.randomUUID().slice(0, 8)}`,
      displayName,
      avatar,
      isBot: true,
      botDifficulty: validDiff,
      isHost: false,
      connected: true,
      botControlled: false,
      hand: [],
      calledUno: false,
    });

    this.pushLog(room, makeLog('bot_added', { player: displayName, difficulty: validDiff }));
    await this.persistAndBroadcast(room);
  }

  async updateBotDifficulty(
    socket: IOSocket,
    targetPlayerId: string,
    difficulty: BotDifficulty,
  ): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'lobby') throw new Error('Can only edit bots in lobby');
    if (difficulty !== 'easy' && difficulty !== 'medium' && difficulty !== 'hard') {
      throw new Error('INVALID_PAYLOAD');
    }

    const bot = room.players.find((p) => p.id === targetPlayerId && p.isBot);
    if (!bot) throw new Error('Bot not found');
    bot.botDifficulty = difficulty;
    await this.persistAndBroadcast(room);
  }

  async removePlayer(socket: IOSocket, targetPlayerId: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'lobby') throw new Error('Can only remove players in lobby');
    if (targetPlayerId === user.id) throw new Error('Host cannot kick self');

    const idx = room.players.findIndex((p) => p.id === targetPlayerId);
    if (idx === -1) throw new Error('Player not found');

    const [removed] = room.players.splice(idx, 1);
    if (!removed.isBot) {
      const curActive = await getUserActiveRoom(removed.id);
      if (curActive === room.code) {
        await setUserActiveRoom(removed.id, null);
      }
      const targetSocketId = this.activeSockets.get(removed.id);
      if (targetSocketId && this.socketToRoom.get(targetSocketId) === room.code) {
        const targetSocket = this.io.sockets.sockets.get(targetSocketId);
        if (targetSocket) {
          this.socketToRoom.delete(targetSocketId);
          await targetSocket.leave(room.code);
          targetSocket.emit('room:closed', { reason: 'KICKED' });
        }
      }
    }

    this.pushLog(room, makeLog('player_removed', { player: removed.displayName }));
    await this.persistAndBroadcast(room);
  }

  async startGame(socket: IOSocket, force = false): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'lobby') throw new Error('GAME_ALREADY_STARTED');
    if (room.players.length < 2) throw new Error('NEED_TWO_PLAYERS');

    const unready = room.players.filter((p) => !p.isBot && !p.isHost && !p.ready);
    if (unready.length > 0 && !force) {
      throw new Error('PLAYERS_NOT_READY');
    }

    for (const s of room.spectators) {
      s.cheeredPlayerId = null;
      s.predictedWinnerId = null;
    }

    room.roundNumber = 1;
    room.teamScores = { A: 0, B: 0 };
    room.seriesWins = {};
    room.teamSeriesWins = { A: 0, B: 0 };
    room.matchWinnerId = null;
    room.matchWinnerTeam = null;
    room.roundPredictionWinners = [];
    for (const p of room.players) {
      p.wins = 0;
      p.score = 0;
    }

    const res = startNewGame(room.players, room.rules);
    room.players = res.players;
    room.game = res.game;
    room.status = 'playing';
    room.roundUnlockedByUser = {};
    room.kickedIds = [];
    this.pushLog(room, res.log);
    await this.persistAndBroadcast(room, res.sfx);
    this.notifyRoomsChanged();
    this.scheduleTurnAndBots(room);
  }

  private pruneInactiveSeats(room: RoomState): void {
    const kicked = new Set(room.kickedIds ?? []);
    room.players = room.players.filter((p) => {
      if (p.isBot) return true;
      if (kicked.has(p.id)) return false;
      return this.isUserConnectedInRoom(p.id, room.code);
    });
    if (!room.players.some((p) => p.isHost && !p.isBot)) {
      const nextHost = room.players.find((p) => !p.isBot);
      if (nextHost) nextHost.isHost = true;
    }
  }

  private promoteQueuedSpectators(room: RoomState, maxPlayers = 8): void {
    const queued = room.spectators.filter((s) => s.wantsToJoinNext);
    for (const spec of queued) {
      if (room.players.length >= maxPlayers) break;
      const sid = this.activeSockets.get(spec.id);
      const liveUser = sid ? this.socketToUser.get(sid) : undefined;
      room.players.push({
        id: spec.id,
        displayName: liveUser?.displayName ?? spec.displayName,
        avatar: liveUser?.avatar ?? spec.avatar,
        avatarFrame: liveUser?.avatarFrame ?? 'none',
        cardBack: liveUser?.cardBack ?? 'classic',
        level: liveUser?.stats?.level,
        isBot: false,
        isHost: false,
        connected: this.isUserConnectedInRoom(spec.id, room.code),
        botControlled: false,
        hand: [],
        calledUno: false,
      });
      room.spectators = room.spectators.filter((s) => s.id !== spec.id);
    }
  }

  async rematch(socket: IOSocket): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'finished') throw new Error('GAME_NOT_FINISHED');

    this.pruneInactiveSeats(room);
    const maxSeats = room.rules.gameMode === 'team2v2' ? 4 : 8;
    this.promoteQueuedSpectators(room, maxSeats);
    if (room.players.length < 2) throw new Error('NEED_TWO_PLAYERS');
    if (room.rules.gameMode === 'team2v2' && room.players.length !== 4) {
      throw new Error('TEAM_2V2_REQUIRES_4');
    }

    const isSeriesOrScoreActive =
      room.rules.targetScore > 0 || (room.rules.seriesTargetWins ?? 0) > 0;
    const resetMatch = Boolean(room.matchWinnerId || room.matchWinnerTeam || !isSeriesOrScoreActive);

    const candidatePlayers = room.players.map((p) => ({
      ...p,
      wins: resetMatch ? 0 : p.wins,
      score: resetMatch ? 0 : p.score,
    }));

    const res = startNewGame(candidatePlayers, room.rules);
    if (resetMatch) {
      room.roundNumber = 1;
      room.teamScores = { A: 0, B: 0 };
      room.seriesWins = {};
      room.teamSeriesWins = { A: 0, B: 0 };
      room.matchWinnerId = null;
      room.matchWinnerTeam = null;
    } else {
      room.roundNumber = (room.roundNumber ?? 1) + 1;
    }

    room.roundPredictionWinners = [];
    for (const s of room.spectators) {
      s.cheeredPlayerId = null;
      s.predictedWinnerId = null;
    }

    room.players = res.players;
    room.game = res.game;
    room.status = 'playing';
    room.roundUnlockedByUser = {};
    room.kickedIds = [];
    this.pushLog(room, res.log);
    await this.persistAndBroadcast(room, res.sfx);
    this.notifyRoomsChanged();
    this.scheduleTurnAndBots(room);
  }

  async returnToLobby(socket: IOSocket): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    this.clearGameTimers(room.code);
    this.pruneInactiveSeats(room);
    this.promoteQueuedSpectators(room);

    room.status = 'lobby';
    room.game = null;
    room.roundNumber = 1;
    room.teamScores = { A: 0, B: 0 };
    room.seriesWins = {};
    room.teamSeriesWins = { A: 0, B: 0 };
    room.matchWinnerId = null;
    room.matchWinnerTeam = null;
    room.roundPredictionWinners = [];
    room.roundUnlockedByUser = {};
    room.kickedIds = [];
    for (const p of room.players) {
      p.hand = [];
      p.calledUno = false;
      p.ready = Boolean(p.isHost || p.isBot);
      p.eliminated = false;
      p.botControlled = false;
      p.score = 0;
      p.team = undefined;
    }
    for (const s of room.spectators) {
      s.cheeredPlayerId = null;
    }
    await this.persistAndBroadcast(room);
  }

  async endGameByHost(socket: IOSocket): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'playing') throw new Error('Game not active');

    this.clearGameTimers(room.code);
    this.pruneInactiveSeats(room);
    this.promoteQueuedSpectators(room);

    room.status = 'lobby';
    room.game = null;
    room.roundNumber = 1;
    room.teamScores = { A: 0, B: 0 };
    room.seriesWins = {};
    room.teamSeriesWins = { A: 0, B: 0 };
    room.matchWinnerId = null;
    room.matchWinnerTeam = null;
    room.roundPredictionWinners = [];
    room.roundUnlockedByUser = {};
    room.kickedIds = [];
    for (const p of room.players) {
      p.hand = [];
      p.calledUno = false;
      p.ready = Boolean(p.isHost || p.isBot);
      p.eliminated = false;
      p.botControlled = false;
      p.score = 0;
      p.team = undefined;
    }
    for (const s of room.spectators) {
      s.cheeredPlayerId = null;
      s.predictedWinnerId = null;
    }
    this.pushLog(room, makeLog('game_ended_by_host', { player: user.displayName }));
    await this.persistAndBroadcast(room);
  }

  async closeRoomByHost(socket: IOSocket): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);

    this.clearGameTimers(room.code);
    this.clearRoomNudgeCooldowns(room.code);
    clearRoomBanterCooldowns(room.code);
    const socketsInRoom = await this.io.in(room.code).fetchSockets();
    const userIds = new Set<string>([
      ...room.players.filter((p) => !p.isBot).map((p) => p.id),
      ...room.spectators.map((s) => s.id),
    ]);

    this.rooms.delete(room.code);
    await deleteRoom(room.code);
    await Promise.all(
      Array.from(userIds).map(async (uid) => {
        const cur = await getUserActiveRoom(uid);
        if (cur === room.code) {
          await setUserActiveRoom(uid, null);
        }
      }),
    );

    for (const sock of socketsInRoom) {
      this.socketToRoom.delete(sock.id);
      await sock.leave(room.code);
      sock.emit('room:closed', { reason: 'HOST_CLOSED' });
    }
    this.notifyRoomsChanged();
  }

  async kickMidGame(socket: IOSocket, targetPlayerId: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');
    if (targetPlayerId === user.id) throw new Error('Host cannot kick self');

    const target = room.players.find((p) => p.id === targetPlayerId && !p.isBot);
    if (!target) throw new Error('Target must be a human player');

    target.connected = false;
    target.botControlled = true;
    room.kickedIds = [...(room.kickedIds ?? []), target.id];
    const curActive = await getUserActiveRoom(target.id);
    if (curActive === room.code) {
      await setUserActiveRoom(target.id, null);
    }

    const targetSocketId = this.activeSockets.get(target.id);
    if (targetSocketId && this.socketToRoom.get(targetSocketId) === room.code) {
      const targetSocket = this.io.sockets.sockets.get(targetSocketId);
      if (targetSocket) {
        this.socketToRoom.delete(targetSocketId);
        await targetSocket.leave(room.code);
        targetSocket.emit('room:closed', { reason: 'KICKED' });
      }
    }

    this.pushLog(room, makeLog('player_kicked_midgame', { player: target.displayName }));
    await this.persistAndBroadcast(room);
    this.scheduleTurnAndBots(room);
  }

  async toggleSpectatorQueue(socket: IOSocket, wantsToJoin: boolean): Promise<void> {
    const { user, room } = this.requireContext(socket);
    const spec = room.spectators.find((s) => s.id === user.id);
    if (!spec) throw new Error('Not a spectator');
    spec.wantsToJoinNext = wantsToJoin;
    await this.persistAndBroadcast(room);
  }

  async cheerPlayer(socket: IOSocket, targetPlayerId: string | null): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');
    const spec = room.spectators.find((s) => s.id === user.id);
    if (!spec) throw new Error('Only spectators can cheer');
    if (targetPlayerId !== null && !room.players.some((p) => p.id === targetPlayerId && !p.eliminated)) {
      throw new Error('Target player not found');
    }
    spec.cheeredPlayerId = targetPlayerId;
    await this.persistAndBroadcast(room, targetPlayerId ? 'emote' : undefined);
  }

  async spectatorPredict(socket: IOSocket, targetPlayerId: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game || room.game.phase === 'finished') {
      throw new Error('Game not active');
    }
    const spec = room.spectators.find((s) => s.id === user.id);
    if (!spec) throw new Error('Only spectators can predict');
    if (room.game.predictionsLocked) {
      throw new Error('PREDICTIONS_LOCKED');
    }
    if (spec.predictedWinnerId) {
      throw new Error('ALREADY_PREDICTED');
    }
    const target = room.players.find((p) => p.id === targetPlayerId && !p.eliminated);
    if (!target) {
      throw new Error('Target player not found');
    }
    spec.predictedWinnerId = targetPlayerId;
    await this.persistAndBroadcast(room);
  }

  async togglePause(socket: IOSocket): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'playing' || !room.game || room.game.phase === 'finished') {
      throw new Error('Game not active');
    }

    if (!room.game.paused) {
      const remaining = room.game.turnDeadlineMs
        ? Math.max(1000, room.game.turnDeadlineMs - Date.now())
        : null;
      room.game.paused = true;
      room.game.pausedRemainingMs = remaining;
      room.game.turnDeadlineMs = null;
      this.clearGameTimers(room.code);
      this.pushLog(room, makeLog('game_paused', { player: user.displayName }));
      await this.persistAndBroadcast(room, 'pause');
    } else {
      const fallbackMs =
        room.rules.turnTimerSeconds > 0 ? room.rules.turnTimerSeconds * 1000 : null;
      const resumeMs = room.game.pausedRemainingMs ?? fallbackMs;
      room.game.paused = false;
      room.game.pausedRemainingMs = null;
      room.game.turnDeadlineMs =
        room.rules.turnTimerSeconds > 0 && resumeMs ? Date.now() + Math.max(1000, resumeMs) : null;
      this.pushLog(room, makeLog('game_resumed', { player: user.displayName }));
      await this.persistAndBroadcast(room, 'pause');
      this.scheduleTurnAndBots(room);
    }
  }

  async playCardAction(socket: IOSocket, cardId: string, chosenColor?: CardColor): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');
    if (room.game.paused) throw new Error('GAME_PAUSED');

    const res = playCard(room.players, room.game, room.rules, user.id, cardId, chosenColor);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.handleRoundFinished(room);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async playCardsAction(
    socket: IOSocket,
    cardIds: string[],
    chosenColor?: CardColor,
  ): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');
    if (room.game.paused) throw new Error('GAME_PAUSED');

    const res = playCards(room.players, room.game, room.rules, user.id, cardIds, chosenColor);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.handleRoundFinished(room);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async jumpInAction(socket: IOSocket, cardId: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');
    if (room.game.paused) throw new Error('GAME_PAUSED');

    const res = jumpInCard(room.players, room.game, room.rules, user.id, cardId);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.handleRoundFinished(room);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async toggleAutoPlayAction(socket: IOSocket, enabled: boolean): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');
    if (enabled && !room.rules.allowAutoPlay) throw new Error('AUTOPLAY_DISABLED');

    const seat = room.players.find((p) => p.id === user.id);
    if (!seat) throw new Error('Spectators cannot toggle auto-play');
    seat.botControlled = enabled;
    this.pushLog(
      room,
      makeLog(enabled ? 'autoplay_on' : 'autoplay_off', { player: user.displayName }),
    );
    await this.persistAndBroadcast(room);
    this.scheduleTurnAndBots(room);
  }

  async drawCardAction(socket: IOSocket): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');
    if (room.game.paused) throw new Error('GAME_PAUSED');

    const res = drawCard(room.players, room.game, room.rules, user.id);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.handleRoundFinished(room);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async passTurnAction(socket: IOSocket): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');
    if (room.game.paused) throw new Error('GAME_PAUSED');

    const res = passTurn(room.players, room.game, room.rules, user.id);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.handleRoundFinished(room);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async chooseColorAction(socket: IOSocket, color: CardColor): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');
    if (room.game.paused) throw new Error('GAME_PAUSED');

    const res = chooseWildColor(room.players, room.game, room.rules, user.id, color);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.handleRoundFinished(room);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async chooseSwapAction(socket: IOSocket, targetPlayerId: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');
    if (room.game.paused) throw new Error('GAME_PAUSED');

    const res = chooseSwapTarget(room.players, room.game, room.rules, user.id, targetPlayerId);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.handleRoundFinished(room);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async chooseTarget4Action(
    socket: IOSocket,
    color: CardColor,
    targetPlayerId: string,
  ): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');
    if (room.game.paused) throw new Error('GAME_PAUSED');

    const res = chooseTarget4(room.players, room.game, room.rules, user.id, color, targetPlayerId);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    maybeEmitBotBanter(this.io, room, targetPlayerId, 'bot_hit_heavy');
    await this.handleRoundFinished(room);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  disconnectOldUserSockets(userId: string, keepToken?: string): void {
    for (const sock of this.io.sockets.sockets.values()) {
      if (sock.data?.user?.id === userId && (!keepToken || sock.data?.sessionToken !== keepToken)) {
        sock.emit('session:taken_over', { message: 'SESSION_EXPIRED' });
        sock.disconnect(true);
      }
    }
  }

  async handleAccountDeleted(userId: string): Promise<void> {
    const grace = this.graceTimers.get(userId);
    if (grace) {
      clearTimeout(grace);
      this.graceTimers.delete(userId);
    }

    const sid = this.activeSockets.get(userId);
    const socketRoomCode = sid ? this.socketToRoom.get(sid) : undefined;
    if (sid) {
      this.activeSockets.delete(userId);
      this.socketToUser.delete(sid);
      this.socketToRoom.delete(sid);
      const sock = this.io.sockets.sockets.get(sid);
      if (sock) {
        if (socketRoomCode) {
          await sock.leave(socketRoomCode);
        }
        sock.disconnect(true);
      }
    }

    const code = (await getUserActiveRoom(userId)) ?? socketRoomCode;
    if (!code) return;
    await setUserActiveRoom(userId, null);
    const room = await this.getOrLoadRoom(code);
    if (!room) return;

    room.spectators = room.spectators.filter((s) => s.id !== userId);
    if (room.status === 'lobby' || room.status === 'finished') {
      room.players = room.players.filter((p) => p.id !== userId);
      if (room.players.filter((p) => !p.isBot).length === 0) {
        await this.forceDestroyRoom(room, 'HOST_CLOSED');
        return;
      }
      if (!room.players.some((p) => p.isHost && !p.isBot)) {
        const nextHost = room.players.find((p) => !p.isBot);
        if (nextHost) nextHost.isHost = true;
      }
    } else {
      const seat = room.players.find((p) => p.id === userId);
      if (seat) {
        seat.connected = false;
        seat.botControlled = true;
        if (seat.isHost) {
          seat.isHost = false;
          const nextHost = room.players.find(
            (p) => !p.isBot && p.id !== userId && this.isUserConnectedInRoom(p.id, room.code),
          );
          if (nextHost) nextHost.isHost = true;
        }
      }
    }
    this.reconcileRoomPresence(room);
    if (this.getLiveOnlineHumanCount(room) === 0 && room.spectators.length === 0) {
      await this.forceDestroyRoom(room, 'ROOM_EXPIRED');
      return;
    }
    await this.persistAndBroadcast(room);
    this.scheduleTurnAndBots(room);
  }

  async respondWild4Action(socket: IOSocket, action: 'accept' | 'challenge'): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');
    if (room.game.paused) throw new Error('GAME_PAUSED');

    const res = respondToWild4(room.players, room.game, room.rules, user.id, action);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.handleRoundFinished(room);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async callUnoAction(socket: IOSocket): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');
    if (room.game.paused) throw new Error('GAME_PAUSED');

    const res = callUno(room.players, room.game, user.id, room.rules);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.persistAndBroadcast(room, res.sfx);
  }

  async catchUnoAction(socket: IOSocket, targetPlayerId: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');
    if (room.game.paused) throw new Error('GAME_PAUSED');

    const res = catchUno(room.players, room.game, user.id, targetPlayerId, Math.random, room.rules);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.handleRoundFinished(room);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async sendChat(socket: IOSocket, rawText: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    const now = Date.now();
    if (now - (this.lastChatAt.get(socket.id) ?? 0) < 800) {
      return;
    }
    this.lastChatAt.set(socket.id, now);
    const text = rawText.trim().slice(0, 240);
    if (!text) return;

    const msg: ChatMessage = {
      id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: user.id,
      senderName: user.displayName,
      senderAvatar: user.avatar,
      text,
      timestamp: Date.now(),
    };
    room.chat = [...room.chat.slice(-49), msg];
    await saveRoom(room);
    this.io.to(room.code).emit('chat:message', msg);
  }

  async sendEmote(socket: IOSocket, rawEmoji: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    const now = Date.now();
    if (now - (this.lastEmoteAt.get(socket.id) ?? 0) < 1200) {
      return;
    }
    this.lastEmoteAt.set(socket.id, now);
    const emoji = rawEmoji.trim().slice(0, 8);
    if (!emoji) return;

    const burst: EmoteBurst = {
      id: `emo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: user.id,
      senderName: user.displayName,
      emoji,
      timestamp: Date.now(),
    };
    this.io.to(room.code).emit('emote:burst', burst);
    this.io.to(room.code).emit('game:sfx', { sound: 'emote' });
  }

  async sendTaunt(socket: IOSocket, rawPhraseKey: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    const now = Date.now();
    if (now - (this.lastTauntAt.get(socket.id) ?? 0) < 1500) {
      return;
    }
    const phraseKey = rawPhraseKey.trim();
    if (!VALID_TAUNT_KEYS.has(phraseKey)) return;
    this.lastTauntAt.set(socket.id, now);

    const burst: TauntBurst = {
      id: `tnt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: user.id,
      senderName: user.displayName,
      phraseKey,
      timestamp: Date.now(),
    };
    this.io.to(room.code).emit('taunt:burst', burst);
    this.io.to(room.code).emit('game:sfx', { sound: 'emote' });
  }

  async sendSoundboard(socket: IOSocket, sound: SoundboardKey): Promise<void> {
    const { user, room } = this.requireContext(socket);
    const now = Date.now();
    if (now - (this.lastSoundboardAt.get(socket.id) ?? 0) < 3000) {
      return;
    }
    if (!VALID_SOUNDBOARD.has(sound)) return;
    this.lastSoundboardAt.set(socket.id, now);

    const burst: SoundboardBurst = {
      id: `sb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: user.id,
      senderName: user.displayName,
      sound,
      timestamp: Date.now(),
    };
    this.io.to(room.code).emit('soundboard:burst', burst);
  }
}
