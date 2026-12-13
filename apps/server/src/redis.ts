import { Redis } from 'ioredis';
import type {
  AchievementId,
  AuthUser,
  CardBackSkin,
  LeaderboardEntry,
  MatchHistoryEntry,
  RoomState,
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
  userHistory: (userId: string) => `uno:user:history:${userId}`,
  leaderboardWins: 'uno:leaderboard:wins',
  session: (token: string) => `uno:session:${token}`,
  activeRoom: (userId: string) => `uno:user:activeRoom:${userId}`,
};

export interface StoredAccount {
  id: string;
  username: string;
  passwordHash: string;
  displayName: string;
  avatar: string;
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
  await redis.set(KEYS.session(token), JSON.stringify(user), 'EX', ttlSeconds);
}

export async function loadSession(token: string): Promise<AuthUser | null> {
  const raw = await redis.get(KEYS.session(token));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export async function deleteSession(token: string): Promise<void> {
  await redis.del(KEYS.session(token));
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
};

export async function loadUserStats(userId: string): Promise<UserStats> {
  const raw = await redis.get(KEYS.userStats(userId));
  if (!raw) return { ...DEFAULT_STATS, achievements: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<UserStats>;
    return {
      ...DEFAULT_STATS,
      ...parsed,
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
    };
  } catch {
    return { ...DEFAULT_STATS, achievements: [] };
  }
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

  await redis.set(KEYS.userStats(userId), JSON.stringify(stats));
  await redis.zadd(KEYS.leaderboardWins, stats.gamesWon, userId);
  return { stats, newlyUnlocked };
}

export async function getLeaderboard(limit = 10): Promise<LeaderboardEntry[]> {
  const userIds = await redis.zrevrange(KEYS.leaderboardWins, 0, limit - 1);
  const entries: LeaderboardEntry[] = [];
  for (const uid of userIds) {
    const [account, stats] = await Promise.all([loadAccountById(uid), loadUserStats(uid)]);
    if (!account || stats.gamesWon <= 0) continue;
    entries.push({
      userId: uid,
      displayName: account.displayName,
      avatar: account.avatar,
      wins: stats.gamesWon,
      gamesPlayed: stats.gamesPlayed,
      bestStreak: stats.bestStreak,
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
