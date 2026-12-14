import { Redis } from 'ioredis';
import { computeLevelInfo, getDailyQuestDefs, getUtcDateKey } from '@uno/shared';
import type {
  AchievementId,
  AuthUser,
  AvatarFrameId,
  CardBackSkin,
  DailyQuestId,
  DailyQuestProgress,
  LeaderboardEntry,
  MatchHistoryEntry,
  RoomState,
  RoundXpSummary,
  UserStats,
} from '@uno/shared';
import { config } from './config.js';

export const redis = new Redis(config.redisUrl, {
  maxRetriesPerRequest: 3,
  retryStrategy: (times: number) => Math.min(times * 200, 2000),
});

redis.on('error', (err: Error) => {
  console.error('[Redis] error:', err.message);
});

const KEYS = {
  room: (code: string) => `uno:room:${code}`,
  publicRooms: 'uno:public_rooms',
  userByName: (username: string) => `uno:user:name:${username.toLowerCase()}`,
  userProfile: (userId: string) => `uno:user:profile:${userId}`,
  userStats: (userId: string) => `uno:user:stats:${userId}`,
  userQuests: (userId: string, dateKey: string) => `uno:user:quests:${userId}:${dateKey}`,
  userHistory: (userId: string) => `uno:user:history:${userId}`,
  leaderboardWins: 'uno:leaderboard:wins',
  session: (token: string) => `uno:session:${token}`,
  userSessions: (userId: string) => `uno:user:sessions:${userId}`,
  activeRoom: (userId: string) => `uno:user:activeRoom:${userId}`,
  serverPolicy: 'uno:server:policy',
};

export interface ServerPolicyOverride {
  allowAvatarUpload?: boolean;
  allowGuestPlay?: boolean;
  allowRegistration?: boolean;
  maxPublicRooms?: number;
  emptyLobbyTtlSeconds?: number;
  emptyGameTtlSeconds?: number;
  idleRoomTtlSeconds?: number;
  announcement?: string | null;
}

export interface StoredAccount {
  id: string;
  username: string;
  passwordHash: string;
  displayName: string;
  avatar: string;
  avatarFrame?: AvatarFrameId;
  cardBack?: CardBackSkin;
  createdAt: number;
}

export async function pingRedis(): Promise<boolean> {
  try {
    const res = await redis.ping();
    return res === 'PONG';
  } catch {
    return false;
  }
}

export async function saveRoom(room: RoomState): Promise<void> {
  await redis.set(KEYS.room(room.code), JSON.stringify(room), 'EX', config.roomTtlSeconds);
}

export async function loadRoom(code: string): Promise<RoomState | null> {
  const raw = await redis.get(KEYS.room(code));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as RoomState;
  } catch {
    return null;
  }
}

export async function deleteRoom(code: string): Promise<void> {
  await redis.del(KEYS.room(code));
  await redis.srem(KEYS.publicRooms, code);
}

export async function addPublicRoom(code: string): Promise<void> {
  await redis.sadd(KEYS.publicRooms, code);
}

export async function removePublicRoom(code: string): Promise<void> {
  await redis.srem(KEYS.publicRooms, code);
}

export async function listPublicRoomCodes(): Promise<string[]> {
  return redis.smembers(KEYS.publicRooms);
}

export async function listAllRoomCodes(): Promise<string[]> {
  const codes = new Set<string>();
  let cursor = '0';
  do {
    const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', 'uno:room:*', 'COUNT', 100);
    cursor = nextCursor;
    for (const k of keys) {
      if (k.startsWith('uno:room:')) {
        codes.add(k.slice('uno:room:'.length));
      }
    }
  } while (cursor !== '0');
  return Array.from(codes);
}

export async function claimUsername(username: string, userId: string): Promise<boolean> {
  const res = await redis.set(KEYS.userByName(username), userId, 'NX');
  return res === 'OK';
}

export async function releaseUsername(username: string): Promise<void> {
  await redis.del(KEYS.userByName(username));
}

export async function saveAccount(account: StoredAccount): Promise<void> {
  const pipeline = redis.pipeline();
  pipeline.set(KEYS.userByName(account.username), account.id);
  pipeline.set(KEYS.userProfile(account.id), JSON.stringify(account));
  await pipeline.exec();
}

export async function loadAccountByUsername(username: string): Promise<StoredAccount | null> {
  const userId = await redis.get(KEYS.userByName(username));
  if (!userId) return null;
  return loadAccountById(userId);
}

export async function loadAccountById(userId: string): Promise<StoredAccount | null> {
  const raw = await redis.get(KEYS.userProfile(userId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredAccount;
  } catch {
    return null;
  }
}

export async function saveSession(token: string, user: AuthUser, ttlSeconds: number): Promise<void> {
  const pipeline = redis.pipeline();
  pipeline.set(KEYS.session(token), JSON.stringify(user), 'EX', ttlSeconds);
  pipeline.sadd(KEYS.userSessions(user.id), token);
  pipeline.expire(KEYS.userSessions(user.id), Math.max(ttlSeconds, config.accountSessionTtlSeconds));
  await pipeline.exec();
}

export async function loadSession(token: string): Promise<AuthUser | null> {
  const raw = await redis.get(KEYS.session(token));
  if (!raw) return null;
  try {
    const user = JSON.parse(raw) as AuthUser;
    const ttl = user.isGuest ? config.guestSessionTtlSeconds : config.accountSessionTtlSeconds;
    void redis.expire(KEYS.session(token), ttl).catch(() => undefined);
    return user;
  } catch {
    return null;
  }
}

export async function deleteSession(token: string): Promise<void> {
  const raw = await redis.get(KEYS.session(token));
  await redis.del(KEYS.session(token));
  if (raw) {
    try {
      const user = JSON.parse(raw) as AuthUser;
      if (user?.id) {
        await redis.srem(KEYS.userSessions(user.id), token);
      }
    } catch {
      // Ignore parse error
    }
  }
}

export async function revokeAllUserSessions(userId: string, exceptToken?: string): Promise<void> {
  const setKey = KEYS.userSessions(userId);
  const tokens = await redis.smembers(setKey);
  if (tokens.length === 0) return;
  const toDelete = exceptToken ? tokens.filter((t) => t !== exceptToken) : tokens;
  if (toDelete.length === 0) return;
  const pipeline = redis.pipeline();
  for (const t of toDelete) {
    pipeline.del(KEYS.session(t));
    pipeline.srem(setKey, t);
  }
  await pipeline.exec();
}

export async function setUserActiveRoom(userId: string, roomCode: string | null): Promise<void> {
  if (!roomCode) {
    await redis.del(KEYS.activeRoom(userId));
    return;
  }
  await redis.set(KEYS.activeRoom(userId), roomCode, 'EX', config.roomTtlSeconds);
}

export async function getUserActiveRoom(userId: string): Promise<string | null> {
  return redis.get(KEYS.activeRoom(userId));
}

const DEFAULT_STATS: UserStats = {
  gamesPlayed: 0,
  gamesWon: 0,
  currentStreak: 0,
  bestStreak: 0,
  highestRoundScore: 0,
  achievements: [],
  xp: 0,
  level: 1,
};

export async function loadDailyQuests(userId: string): Promise<DailyQuestProgress[]> {
  const dateKey = getUtcDateKey();
  const key = KEYS.userQuests(userId, dateKey);
  const raw = await redis.get(key);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DailyQuestProgress[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      // Fallback to fresh quests
    }
  }
  const defs = getDailyQuestDefs(dateKey);
  const fresh: DailyQuestProgress[] = defs.map((d) => ({
    id: d.id,
    progress: 0,
    target: d.target,
    xpReward: d.xpReward,
    completed: false,
  }));
  await redis.set(key, JSON.stringify(fresh), 'EX', 60 * 60 * 48);
  return fresh;
}

export async function loadUserStats(userId: string): Promise<UserStats> {
  const raw = await redis.get(KEYS.userStats(userId));
  const dailyQuests = await loadDailyQuests(userId);
  if (!raw) return { ...DEFAULT_STATS, achievements: [], dailyQuests };
  try {
    const parsed = JSON.parse(raw) as Partial<UserStats>;
    const xp = parsed.xp ?? 0;
    const lvl = computeLevelInfo(xp).level;
    return {
      ...DEFAULT_STATS,
      ...parsed,
      xp,
      level: lvl,
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      dailyQuests,
    };
  } catch {
    return { ...DEFAULT_STATS, achievements: [], dailyQuests };
  }
}

export async function updateUserProgressionAfterRound(
  userId: string,
  opts: {
    won: boolean;
    streak: number;
    isSpecialMode: boolean;
    actionsPlayed: number;
    unoCalls: number;
  },
): Promise<RoundXpSummary> {
  const dateKey = getUtcDateKey();
  const qKey = KEYS.userQuests(userId, dateKey);
  const stats = await loadUserStats(userId);
  const quests = stats.dailyQuests ?? [];

  const oldXp = stats.xp ?? 0;
  const oldLevel = computeLevelInfo(oldXp).level;

  let xpGained = 30;
  if (opts.won) {
    xpGained += 50 + Math.min(5, opts.streak) * 10;
  }
  if (opts.isSpecialMode) {
    xpGained += 20;
  }

  const completedQuestIds: DailyQuestId[] = [];
  for (const q of quests) {
    if (q.completed) continue;
    let delta = 0;
    if (q.id === 'play_2') delta = 1;
    else if (q.id === 'win_1' && opts.won) delta = 1;
    else if (q.id === 'play_actions_5') delta = Math.max(0, opts.actionsPlayed);
    else if (q.id === 'play_special_mode' && opts.isSpecialMode) delta = 1;
    else if (q.id === 'call_uno_1') delta = Math.max(0, opts.unoCalls);

    if (delta > 0) {
      q.progress = Math.min(q.target, q.progress + delta);
      if (q.progress >= q.target) {
        q.completed = true;
        xpGained += q.xpReward;
        completedQuestIds.push(q.id);
      }
    }
  }

  const newXp = oldXp + xpGained;
  const newLevel = computeLevelInfo(newXp).level;
  stats.xp = newXp;
  stats.level = newLevel;

  await Promise.all([
    redis.set(KEYS.userStats(userId), JSON.stringify({ ...stats, dailyQuests: undefined })),
    redis.set(qKey, JSON.stringify(quests), 'EX', 60 * 60 * 48),
  ]);

  return {
    xpGained,
    oldLevel,
    newLevel,
    leveledUp: newLevel > oldLevel,
    completedQuestIds,
  };
}

export async function recordGameResult(
  userId: string,
  won: boolean,
  roundScore: number,
  roundAchievements: AchievementId[] = [],
): Promise<{ stats: UserStats; newlyUnlocked: AchievementId[] }> {
  const stats = await loadUserStats(userId);
  const owned = new Set<AchievementId>(stats.achievements ?? []);

  stats.gamesPlayed += 1;
  if (won) {
    stats.gamesWon += 1;
    stats.currentStreak += 1;
    if (stats.currentStreak > stats.bestStreak) {
      stats.bestStreak = stats.currentStreak;
    }
    if (roundScore > stats.highestRoundScore) {
      stats.highestRoundScore = roundScore;
    }
  } else {
    stats.currentStreak = 0;
  }

  const candidates = new Set<AchievementId>(roundAchievements);
  if (stats.gamesWon >= 1) candidates.add('first_win');
  if (stats.bestStreak >= 3) candidates.add('streak_3');
  if (stats.highestRoundScore >= 100) candidates.add('high_scorer');
  if (stats.gamesPlayed >= 10) candidates.add('veteran_10');

  const newlyUnlocked: AchievementId[] = [];
  for (const id of candidates) {
    if (!owned.has(id)) {
      owned.add(id);
      newlyUnlocked.push(id);
    }
  }
  stats.achievements = Array.from(owned);

  await redis.set(KEYS.userStats(userId), JSON.stringify({ ...stats, dailyQuests: undefined }));
  if (stats.gamesWon > 0) {
    await redis.zadd(KEYS.leaderboardWins, stats.gamesWon, userId);
  }
  return { stats, newlyUnlocked };
}

export async function getLeaderboard(limit = 10): Promise<LeaderboardEntry[]> {
  const userIds = await redis.zrevrange(KEYS.leaderboardWins, 0, Math.max(limit * 3 - 1, 29));
  const entries: LeaderboardEntry[] = [];
  for (const uid of userIds) {
    if (entries.length >= limit) break;
    const [account, rawStats] = await Promise.all([
      loadAccountById(uid),
      redis.get(KEYS.userStats(uid)),
    ]);
    if (!account || !rawStats) continue;
    let parsed: Partial<UserStats>;
    try {
      parsed = JSON.parse(rawStats) as Partial<UserStats>;
    } catch {
      continue;
    }
    const wins = parsed.gamesWon ?? 0;
    if (wins <= 0) continue;
    entries.push({
      userId: uid,
      displayName: account.displayName,
      avatar: account.avatar,
      wins,
      gamesPlayed: parsed.gamesPlayed ?? wins,
      bestStreak: parsed.bestStreak ?? 0,
    });
  }
  return entries;
}

export async function appendMatchHistory(userId: string, entry: MatchHistoryEntry): Promise<void> {
  const key = KEYS.userHistory(userId);
  await redis.lpush(key, JSON.stringify(entry));
  await redis.ltrim(key, 0, 9);
}

export async function loadMatchHistory(userId: string): Promise<MatchHistoryEntry[]> {
  const rows = await redis.lrange(KEYS.userHistory(userId), 0, 9);
  const out: MatchHistoryEntry[] = [];
  for (const r of rows) {
    try {
      out.push(JSON.parse(r) as MatchHistoryEntry);
    } catch {
      // Ignore malformed rows
    }
  }
  return out;
}

export async function awardSpectatorPredictionXp(
  userId: string,
  xpBonus = 30,
): Promise<{ xpAwarded: number; newLevel: number }> {
  const stats = await loadUserStats(userId);
  const newXp = (stats.xp ?? 0) + xpBonus;
  const newLevel = computeLevelInfo(newXp).level;
  stats.xp = newXp;
  stats.level = newLevel;
  await redis.set(KEYS.userStats(userId), JSON.stringify({ ...stats, dailyQuests: undefined }));
  return { xpAwarded: xpBonus, newLevel };
}

export async function deleteAccountCompletely(
  account: StoredAccount,
  sessionToken?: string,
): Promise<void> {
  await revokeAllUserSessions(account.id);
  const todayKey = getUtcDateKey();
  const yesterdayKey = getUtcDateKey(Date.now() - 24 * 60 * 60 * 1000);
  const pipeline = redis.pipeline();
  pipeline.del(KEYS.userByName(account.username));
  pipeline.del(KEYS.userProfile(account.id));
  pipeline.del(KEYS.userStats(account.id));
  pipeline.del(KEYS.userHistory(account.id));
  pipeline.del(KEYS.userQuests(account.id, todayKey));
  pipeline.del(KEYS.userQuests(account.id, yesterdayKey));
  pipeline.del(KEYS.userSessions(account.id));
  pipeline.del(KEYS.activeRoom(account.id));
  pipeline.zrem(KEYS.leaderboardWins, account.id);
  if (sessionToken) {
    pipeline.del(KEYS.session(sessionToken));
  }
  await pipeline.exec();
}

export async function loadServerPolicyOverride(): Promise<ServerPolicyOverride> {
  const raw = await redis.get(KEYS.serverPolicy);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as ServerPolicyOverride;
  } catch {
    return {};
  }
}

export async function saveServerPolicyOverride(
  patch: Partial<ServerPolicyOverride>,
): Promise<ServerPolicyOverride> {
  const cur = await loadServerPolicyOverride();
  const next: ServerPolicyOverride = { ...cur, ...patch };
  await redis.set(KEYS.serverPolicy, JSON.stringify(next));
  return next;
}

export async function resetServerPolicyOverride(): Promise<void> {
  await redis.del(KEYS.serverPolicy);
}
