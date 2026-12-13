import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  callUno,
  CARD_COLORS,
  catchUno,
  chooseSwapTarget,
  chooseWildColor,
  decideBotMove,
  DEFAULT_HOUSE_RULES,
  drawCard,
  findBotJumpIn,
  jumpInCard,
  passTurn,
  playCard,
  playCards,
  respondToWild4,
  sanitizeRoomForViewer,
  shouldBotCatchUno,
  startNewGame,
} from '@uno/shared';
import type {
  AuthUser,
  BotDifficulty,
  BotSpeed,
  CardColor,
  ChatMessage,
  ClientToServerEvents,
  EmoteBurst,
  GameLogEntry,
  HouseRules,
  PlayerSeat,
  PublicRoomSummary,
  RoomState,
  ServerToClientEvents,
} from '@uno/shared';
import { config } from './config.js';
import {
  addPublicRoom,
  deleteRoom,
  getUserActiveRoom,
  listPublicRoomCodes,
  loadRoom,
  removePublicRoom,
  saveRoom,
  setUserActiveRoom,
} from './redis.js';

type IOServer = Server<ClientToServerEvents, ServerToClientEvents>;
type IOSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

const BOT_NAMES: Record<BotDifficulty, string[]> = {
  easy: ['Bobo', 'Momo', 'Neko', 'Pipo'],
  medium: ['Kira', 'Nova', 'Zed', 'Sora'],
  hard: ['Rex', 'Vex', 'Apex', 'Luna'],
};

const BOT_AVATARS = ['🤖', '👾', '🦾', '🧠', '⚡', '🎯'];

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

  constructor(private readonly io: IOServer) {}

  registerSocket(socket: IOSocket, user: AuthUser): void {
    const prevSocketId = this.activeSockets.get(user.id);
    this.activeSockets.set(user.id, socket.id);
    this.socketToUser.set(socket.id, user);

    // Cancel any pending disconnect grace timer
    const grace = this.graceTimers.get(user.id);
    if (grace) {
      clearTimeout(grace);
      this.graceTimers.delete(user.id);
    }

    if (prevSocketId && prevSocketId !== socket.id) {
      const prevSocket = this.io.sockets.sockets.get(prevSocketId);
      if (prevSocket) {
        prevSocket.emit('session:taken_over', {
          message: 'SESSION_TAKEN_OVER',
        });
        prevSocket.disconnect(true);
      }
    }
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
      this.rooms.set(upper, loaded);
    }
    return loaded;
  }

  private getBotDelayMs(speed: BotSpeed = 'normal'): number {
    if (speed === 'fast') return 350 + Math.floor(Math.random() * 300);
    if (speed === 'slow') return 1500 + Math.floor(Math.random() * 700);
    return config.botMinDelayMs + Math.floor(Math.random() * (config.botMaxDelayMs - config.botMinDelayMs));
  }

  private recordWinnerWin(room: RoomState): void {
    if (room.game?.phase !== 'finished' || !room.game.winnerId) return;
    room.status = 'finished';
    const winner = room.players.find((p) => p.id === room.game!.winnerId);
    if (winner) {
      winner.wins = (winner.wins ?? 0) + 1;
    }
  }

  private async persistAndBroadcast(room: RoomState, sfx?: string): Promise<void> {
    room.updatedAt = Date.now();
    this.rooms.set(room.code, room);
    await saveRoom(room);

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
    if (room.status !== 'playing' || !room.game || room.game.phase === 'finished') {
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

    // Bot turn scheduler
    if (currentPlayer && (currentPlayer.isBot || currentPlayer.botControlled)) {
      const delay = this.getBotDelayMs(room.rules.botSpeed);
      const botTimer = setTimeout(() => {
        void this.executeBotTurn(room.code, expectedSeq);
      }, delay);
      this.botTimers.set(room.code, botTimer);
    }

    // Bot Jump-In scheduler (give human players a 1.1–2.2s window first)
    if (room.rules.jumpIn && room.game.phase === 'playing' && room.game.pendingDraw === 0) {
      const candidateBots = room.players.filter(
        (p, idx) => idx !== room.game!.currentPlayerIndex && (p.isBot || p.botControlled),
      );
      for (const bot of candidateBots) {
        const diff = bot.botDifficulty ?? 'medium';
        const cardId = findBotJumpIn(room.players, room.game, room.rules, bot.id, diff);
        if (cardId) {
          const jumpDelay = 1100 + Math.floor(Math.random() * 1100);
          const jumpTimer = setTimeout(() => {
            void this.executeBotJumpIn(room.code, expectedSeq, bot.id, cardId);
          }, jumpDelay);
          this.jumpInTimers.set(room.code, jumpTimer);
          break;
        }
      }
    }

    // Bot UNO catch scheduler
    if (room.game.unoVulnerablePlayerId) {
      const vulnerableId = room.game.unoVulnerablePlayerId;
      const activeBots = room.players.filter(
        (p) => (p.isBot || p.botControlled) && p.id !== vulnerableId,
      );
      if (activeBots.length > 0) {
        const catcher = activeBots[Math.floor(Math.random() * activeBots.length)];
        const diff = catcher.botDifficulty ?? 'medium';
        if (shouldBotCatchUno(diff)) {
          const catchDelay = 2200 + Math.floor(Math.random() * 1400);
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
    if (!room || room.status !== 'playing' || !room.game) return;
    if (room.game.turnSeq !== expectedSeq) return;
    if (room.game.unoVulnerablePlayerId !== targetId) return;

    try {
      const res = catchUno(room.players, room.game, catcherId, targetId);
      room.players = res.players;
      room.game = res.game;
      this.pushLog(room, res.log);
      await this.persistAndBroadcast(room, res.sfx);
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
    if (!room || room.status !== 'playing' || !room.game || room.game.phase !== 'playing') return;
    if (room.game.turnSeq !== expectedSeq) return;

    try {
      const res = jumpInCard(room.players, room.game, room.rules, botId, cardId);
      room.players = res.players;
      room.game = res.game;
      this.pushLog(room, res.log);
      this.recordWinnerWin(room);
      await this.persistAndBroadcast(room, res.sfx);
      this.scheduleTurnAndBots(room);
    } catch {
      // Ignore if state changed
    }
  }

  private async executeBotTurn(roomCode: string, expectedSeq: number): Promise<void> {
    const room = await this.getOrLoadRoom(roomCode);
    if (!room || room.status !== 'playing' || !room.game || room.game.phase === 'finished') return;
    if (room.game.turnSeq !== expectedSeq) return;

    const current = room.players[room.game.currentPlayerIndex];
    if (!current || (!current.isBot && !current.botControlled)) return;

    const diff = current.botDifficulty ?? 'medium';
    const decision = decideBotMove(room.players, room.game, room.rules, current.id, diff);

    try {
      let res;
      if (decision.type === 'play_card') {
        if (decision.callUnoFirst && current.hand.length === 2) {
          const unoRes = callUno(room.players, room.game, current.id, room.rules);
          room.players = unoRes.players;
          room.game = unoRes.game;
          this.pushLog(room, unoRes.log);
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
        }
        res = playCards(room.players, room.game, room.rules, current.id, decision.cardIds);
      } else if (decision.type === 'draw_card') {
        res = drawCard(room.players, room.game, room.rules, current.id);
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
      } else {
        res = respondToWild4(room.players, room.game, room.rules, current.id, decision.action);
      }

      room.players = res.players;
      room.game = res.game;
      this.pushLog(room, res.log);
      this.recordWinnerWin(room);
      await this.persistAndBroadcast(room, res.sfx);
      this.scheduleTurnAndBots(room);
    } catch (err) {
      console.error('[Bot] turn error:', err);
    }
  }

  private async handleTurnTimeout(roomCode: string, expectedSeq: number): Promise<void> {
    const room = await this.getOrLoadRoom(roomCode);
    if (!room || room.status !== 'playing' || !room.game || room.game.phase === 'finished') return;
    if (room.game.turnSeq !== expectedSeq) return;

    const current = room.players[room.game.currentPlayerIndex];
    if (!current) return;

    try {
      let res;
      if (room.game.phase === 'awaiting_wild_color') {
        const color = CARD_COLORS[Math.floor(Math.random() * CARD_COLORS.length)];
        res = chooseWildColor(room.players, room.game, room.rules, current.id, color);
      } else if (room.game.phase === 'awaiting_swap_target') {
        const others = room.players.filter((p) => p.id !== current.id);
        res = chooseSwapTarget(room.players, room.game, room.rules, current.id, others[0].id);
      } else if (room.game.phase === 'awaiting_wild4_response') {
        res = respondToWild4(room.players, room.game, room.rules, current.id, 'accept');
      } else if (room.game.hasDrawnThisTurn && !room.rules.drawUntilPlayable) {
        res = passTurn(room.players, room.game, room.rules, current.id);
      } else {
        res = drawCard(room.players, room.game, room.rules, current.id);
        // If drawUntilPlayable kept turn on same player, force pass if still their turn
        if (
          room.rules.drawUntilPlayable &&
          res.game.currentPlayerIndex === room.game.currentPlayerIndex
        ) {
          res.game.currentPlayerIndex =
            (res.game.currentPlayerIndex + res.game.direction + res.players.length) %
            res.players.length;
          res.game.turnSeq += 1;
        }
      }

      room.players = res.players;
      room.game = res.game;
      this.pushLog(room, makeLog('turn_timeout', { player: current.displayName }));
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
  ): Promise<string> {
    const user = this.socketToUser.get(socket.id);
    if (!user) throw new Error('Unauthorized');

    // Leave any previous room first
    await this.leaveCurrentRoom(socket);

    let code = generateRoomCode();
    while (await this.getOrLoadRoom(code)) {
      code = generateRoomCode();
    }

    const rules: HouseRules = {
      ...DEFAULT_HOUSE_RULES,
      ...rulesPatch,
    };

    const hostSeat: PlayerSeat = {
      id: user.id,
      displayName: user.displayName,
      avatar: user.avatar,
      isBot: false,
      isHost: true,
      connected: true,
      botControlled: false,
      hand: [],
      calledUno: false,
      wins: 0,
    };

    const room: RoomState = {
      code,
      isPublic,
      status: 'lobby',
      rules,
      players: [hostSeat],
      spectators: [],
      game: null,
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
    return code;
  }

  async updateVisibility(socket: IOSocket, isPublic: boolean): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'lobby') throw new Error('Can only change visibility in lobby');
    room.isPublic = isPublic;
    if (isPublic) {
      await addPublicRoom(room.code);
    } else {
      await removePublicRoom(room.code);
    }
    await this.persistAndBroadcast(room);
  }

  async listPublicRooms(): Promise<PublicRoomSummary[]> {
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
      summaries.push({
        code: room.code,
        status: room.status,
        hostName: host.displayName,
        hostAvatar: host.avatar,
        playerCount: room.players.length,
        maxPlayers: 8,
        spectatorCount: room.spectators.length,
        rules: room.rules,
        createdAt: room.createdAt,
      });
    }
    return summaries.sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'lobby' ? -1 : 1;
      }
      return b.createdAt - a.createdAt;
    });
  }

  async joinRoom(socket: IOSocket, rawCode: string): Promise<string> {
    const user = this.socketToUser.get(socket.id);
    if (!user) throw new Error('Unauthorized');

    const code = rawCode.trim().toUpperCase();
    const room = await this.getOrLoadRoom(code);
    if (!room) throw new Error('ROOM_NOT_FOUND');

    const prevRoomCode = this.socketToRoom.get(socket.id);
    if (prevRoomCode && prevRoomCode !== code) {
      await this.leaveCurrentRoom(socket);
    }

    const existingSeat = room.players.find((p) => p.id === user.id);
    if (existingSeat) {
      // Reconnect or cross-device seat takeover
      existingSeat.connected = true;
      existingSeat.botControlled = false;
      existingSeat.displayName = user.displayName;
      existingSeat.avatar = user.avatar;
      await socket.join(code);
      this.socketToRoom.set(socket.id, code);
      await setUserActiveRoom(user.id, code);
      this.pushLog(room, makeLog('player_reconnected', { player: user.displayName }));
      await this.persistAndBroadcast(room);
      this.scheduleTurnAndBots(room);
      return code;
    }

    const existingSpectator = room.spectators.find((s) => s.id === user.id);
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
        isBot: false,
        isHost: false,
        connected: true,
        botControlled: false,
        hand: [],
        calledUno: false,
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
      await this.persistAndBroadcast(room);
      return;
    }

    const seatIdx = room.players.findIndex((p) => p.id === user.id);
    if (seatIdx === -1) return;

    if (room.status === 'lobby') {
      const wasHost = room.players[seatIdx].isHost;
      room.players.splice(seatIdx, 1);
      const humansLeft = room.players.filter((p) => !p.isBot);
      if (humansLeft.length === 0) {
        this.clearGameTimers(room.code);
        this.rooms.delete(room.code);
        await deleteRoom(room.code);
        return;
      }
      if (wasHost) {
        humansLeft[0].isHost = true;
      }
      this.pushLog(room, makeLog('player_left', { player: user.displayName }));
      await this.persistAndBroadcast(room);
      return;
    }

    // Mid-game leave: mark as botControlled so remaining players aren't soft-locked
    const seat = room.players[seatIdx];
    seat.connected = false;
    seat.botControlled = true;
    const humansConnected = room.players.filter((p) => !p.isBot && p.connected);
    if (humansConnected.length === 0 && room.spectators.length === 0) {
      // Keep room in Redis so players can resume if they return, just pause timers
      this.clearGameTimers(room.code);
      await saveRoom(room);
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

    if (!user) return;
    // If another socket already took over this userId, do NOT mark offline!
    if (this.activeSockets.get(user.id) !== socket.id) {
      return;
    }
    this.activeSockets.delete(user.id);

    if (!code) return;
    const room = await this.getOrLoadRoom(code);
    if (!room) return;

    const seat = room.players.find((p) => p.id === user.id);
    if (!seat) {
      // Spectator disconnected
      room.spectators = room.spectators.filter((s) => s.id !== user.id);
      await this.persistAndBroadcast(room);
      return;
    }

    seat.connected = false;
    await this.persistAndBroadcast(room);

    const timer = setTimeout(() => {
      void this.handleGraceExpired(user.id, code);
    }, config.disconnectGraceMs);
    this.graceTimers.set(user.id, timer);
  }

  private async handleGraceExpired(userId: string, roomCode: string): Promise<void> {
    this.graceTimers.delete(userId);
    if (this.activeSockets.has(userId)) return;

    const room = await this.getOrLoadRoom(roomCode);
    if (!room) return;

    const seat = room.players.find((p) => p.id === userId);
    if (!seat || seat.connected) return;

    if (room.status === 'playing') {
      seat.botControlled = true;
      this.pushLog(room, makeLog('player_bot_takeover', { player: seat.displayName }));
      await this.persistAndBroadcast(room);
      this.scheduleTurnAndBots(room);
    }
  }

  async syncUserProfileInActiveRoom(user: AuthUser): Promise<void> {
    const code = await getUserActiveRoom(user.id);
    if (!code) return;
    const room = await this.getOrLoadRoom(code);
    if (!room) return;

    let changed = false;
    const seat = room.players.find((p) => p.id === user.id);
    if (seat) {
      seat.displayName = user.displayName;
      seat.avatar = user.avatar;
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

    room.rules = { ...room.rules, ...patch };
    await this.persistAndBroadcast(room);
  }

  async addBot(socket: IOSocket, difficulty: BotDifficulty): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.status !== 'lobby') throw new Error('Can only add bots in lobby');
    if (room.players.length >= 8) throw new Error('ROOM_FULL');

    const usedNames = new Set(room.players.map((p) => p.displayName));
    const pool = BOT_NAMES[difficulty] ?? BOT_NAMES.medium;
    const baseName = pool.find((n) => !usedNames.has(`Bot ${n}`)) ?? `Bot ${room.players.length + 1}`;
    const displayName = usedNames.has(`Bot ${baseName}`) ? `${baseName} #${room.players.length}` : `Bot ${baseName}`;
    const avatar = BOT_AVATARS[room.players.length % BOT_AVATARS.length];

    room.players.push({
      id: `bot_${crypto.randomUUID().slice(0, 8)}`,
      displayName,
      avatar,
      isBot: true,
      botDifficulty: difficulty,
      isHost: false,
      connected: true,
      botControlled: false,
      hand: [],
      calledUno: false,
    });

    this.pushLog(room, makeLog('bot_added', { player: displayName, difficulty }));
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
      await setUserActiveRoom(removed.id, null);
      const targetSocketId = this.activeSockets.get(removed.id);
      if (targetSocketId) {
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

  async startGame(socket: IOSocket): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    if (room.players.length < 2) throw new Error('NEED_TWO_PLAYERS');

    const res = startNewGame(room.players, room.rules);
    room.players = res.players;
    room.game = res.game;
    room.status = 'playing';
    this.pushLog(room, res.log);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  private promoteQueuedSpectators(room: RoomState): void {
    const queued = room.spectators.filter((s) => s.wantsToJoinNext);
    for (const spec of queued) {
      if (room.players.length >= 8) break;
      room.players.push({
        id: spec.id,
        displayName: spec.displayName,
        avatar: spec.avatar,
        isBot: false,
        isHost: false,
        connected: this.activeSockets.has(spec.id),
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
    this.promoteQueuedSpectators(room);
    if (room.players.length < 2) throw new Error('NEED_TWO_PLAYERS');

    const res = startNewGame(room.players, room.rules);
    room.players = res.players;
    room.game = res.game;
    room.status = 'playing';
    this.pushLog(room, res.log);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async returnToLobby(socket: IOSocket): Promise<void> {
    const { user, room } = this.requireContext(socket);
    this.requireHost(room, user.id);
    this.clearGameTimers(room.code);
    this.promoteQueuedSpectators(room);

    room.status = 'lobby';
    room.game = null;
    for (const p of room.players) {
      p.hand = [];
      p.calledUno = false;
      p.botControlled = false;
    }
    await this.persistAndBroadcast(room);
  }

  async toggleSpectatorQueue(socket: IOSocket, wantsToJoin: boolean): Promise<void> {
    const { user, room } = this.requireContext(socket);
    const spec = room.spectators.find((s) => s.id === user.id);
    if (!spec) throw new Error('Not a spectator');
    spec.wantsToJoinNext = wantsToJoin;
    await this.persistAndBroadcast(room);
  }

  async playCardAction(socket: IOSocket, cardId: string, chosenColor?: CardColor): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');

    const res = playCard(room.players, room.game, room.rules, user.id, cardId, chosenColor);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    this.recordWinnerWin(room);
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

    const res = playCards(room.players, room.game, room.rules, user.id, cardIds, chosenColor);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    this.recordWinnerWin(room);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async jumpInAction(socket: IOSocket, cardId: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');

    const res = jumpInCard(room.players, room.game, room.rules, user.id, cardId);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    this.recordWinnerWin(room);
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

    const res = drawCard(room.players, room.game, room.rules, user.id);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async passTurnAction(socket: IOSocket): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');

    const res = passTurn(room.players, room.game, room.rules, user.id);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async chooseColorAction(socket: IOSocket, color: CardColor): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');

    const res = chooseWildColor(room.players, room.game, room.rules, user.id, color);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async chooseSwapAction(socket: IOSocket, targetPlayerId: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');

    const res = chooseSwapTarget(room.players, room.game, room.rules, user.id, targetPlayerId);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async respondWild4Action(socket: IOSocket, action: 'accept' | 'challenge'): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');

    const res = respondToWild4(room.players, room.game, room.rules, user.id, action);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.persistAndBroadcast(room, res.sfx);
    this.scheduleTurnAndBots(room);
  }

  async callUnoAction(socket: IOSocket): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');

    const res = callUno(room.players, room.game, user.id, room.rules);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.persistAndBroadcast(room, res.sfx);
  }

  async catchUnoAction(socket: IOSocket, targetPlayerId: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
    if (room.status !== 'playing' || !room.game) throw new Error('Game not active');

    const res = catchUno(room.players, room.game, user.id, targetPlayerId);
    room.players = res.players;
    room.game = res.game;
    this.pushLog(room, res.log);
    await this.persistAndBroadcast(room, res.sfx);
  }

  async sendChat(socket: IOSocket, rawText: string): Promise<void> {
    const { user, room } = this.requireContext(socket);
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
}
