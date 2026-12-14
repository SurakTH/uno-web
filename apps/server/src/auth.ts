import crypto from 'node:crypto';
import { promisify } from 'node:util';
import express, { type Request, type Response } from 'express';
import { isCardBackUnlocked, isFrameUnlocked } from '@uno/shared';
import type { AuthUser, AvatarFrameId, CardBackSkin } from '@uno/shared';
import { config, getEffectivePolicy, isAdminUsername } from './config.js';
import { createRateLimiter } from './rateLimit.js';
import {
  claimUsername,
  deleteAccountCompletely,
  deleteSession,
  getUserActiveRoom,
  loadAccountById,
  loadAccountByUsername,
  loadMatchHistory,
  loadRoom,
  loadSession,
  loadUserStats,
  releaseUsername,
  revokeAllUserSessions,
  saveAccount,
  saveSession,
  setUserActiveRoom,
} from './redis.js';

const scryptAsync = promisify(crypto.scrypt);
const DUMMY_PASSWORD_HASH =
  '00000000000000000000000000000000:' + '0'.repeat(128);

const DEFAULT_AVATARS = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐙', '🦄', '🐝'];
const VALID_CARD_BACKS: readonly CardBackSkin[] = [
  'classic',
  'gold',
  'cyber',
  'sakura',
  'galaxy',
  'prism',
  'obsidian',
];
const VALID_FRAMES: readonly AvatarFrameId[] = [
  'none',
  'emerald',
  'gold',
  'neon',
  'flame',
  'cosmic',
];
const DATA_IMAGE_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;

function sanitizeCardBack(val: unknown): CardBackSkin {
  if (typeof val === 'string' && (VALID_CARD_BACKS as readonly string[]).includes(val)) {
    return val as CardBackSkin;
  }
  return 'classic';
}

function sanitizeAvatarFrame(val: unknown): AvatarFrameId {
  if (typeof val === 'string' && (VALID_FRAMES as readonly string[]).includes(val)) {
    return val as AvatarFrameId;
  }
  return 'none';
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hashHex] = stored.split(':');
  if (!salt || !hashHex) return false;
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  const storedBuf = Buffer.from(hashHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function sanitizeAvatar(
  avatar: unknown,
  opts: { allowCustomImage?: boolean; currentAvatar?: string } = {},
): string {
  if (typeof avatar === 'string') {
    const trimmed = avatar.trim();
    if (trimmed.startsWith('data:image/')) {
      // Always preserve existing custom photo when editing other profile fields
      if (opts.currentAvatar && trimmed === opts.currentAvatar) {
        return trimmed;
      }
      if (!opts.allowCustomImage) {
        throw new Error('ACCOUNT_REQUIRED_FOR_AVATAR');
      }
      if (!getEffectivePolicy().allowAvatarUpload) {
        throw new Error('AVATAR_UPLOAD_DISABLED');
      }
      if (!DATA_IMAGE_RE.test(trimmed) || trimmed.length > 140_000) {
        throw new Error('AVATAR_INVALID');
      }
      return trimmed;
    }
    if (trimmed.length > 0 && trimmed.length <= 8) {
      return trimmed;
    }
  }
  return DEFAULT_AVATARS[Math.floor(Math.random() * DEFAULT_AVATARS.length)];
}

function sanitizeDisplayName(name: unknown, fallback: string): string {
  if (typeof name === 'string') {
    const trimmed = name.trim().slice(0, 20);
    if (trimmed.length >= 1) return trimmed;
  }
  return fallback;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

async function resolveValidActiveRoom(userId: string): Promise<string | null> {
  const code = await getUserActiveRoom(userId);
  if (!code) return null;
  const room = await loadRoom(code);
  if (!room) {
    await setUserActiveRoom(userId, null);
    return null;
  }
  const inRoom =
    room.players.some((p) => p.id === userId) || room.spectators.some((s) => s.id === userId);
  if (!inRoom) {
    await setUserActiveRoom(userId, null);
    return null;
  }
  return code;
}

export interface AuthRouterDeps {
  onProfileUpdated?: (user: AuthUser) => Promise<void>;
  onAccountDeleted?: (userId: string) => Promise<void>;
}

const authStrictLimiter = createRateLimiter({
  prefix: 'auth_strict',
  windowSeconds: 60,
  maxRequests: 15,
});

const guestLimiter = createRateLimiter({
  prefix: 'auth_guest',
  windowSeconds: 60,
  maxRequests: 30,
});

export function createAuthRouter(deps: AuthRouterDeps = {}): express.Router {
  const router = express.Router();

  router.post('/guest', guestLimiter, async (req: Request, res: Response) => {
    try {
      if (!getEffectivePolicy().allowGuestPlay) {
        res.status(403).json({ error: 'GUEST_DISABLED' });
        return;
      }
      const displayName = sanitizeDisplayName(
        req.body?.displayName,
        `Guest${Math.floor(100 + Math.random() * 900)}`,
      );
      const avatar = sanitizeAvatar(req.body?.avatar);
      const rawCardBack = sanitizeCardBack(req.body?.cardBack);
      const cardBack = isCardBackUnlocked(rawCardBack, 1) ? rawCardBack : 'classic';
      const user: AuthUser = {
        id: `guest_${crypto.randomUUID()}`,
        username: null,
        displayName,
        avatar,
        cardBack,
        isGuest: true,
      };
      const token = crypto.randomBytes(32).toString('hex');
      await saveSession(token, user, config.guestSessionTtlSeconds);
      res.json({ token, user, activeRoomCode: null });
    } catch (err) {
      const msg = (err as Error).message;
      if (msg === 'AVATAR_UPLOAD_DISABLED' || msg === 'ACCOUNT_REQUIRED_FOR_AVATAR') {
        res.status(403).json({ error: msg });
        return;
      }
      if (msg === 'AVATAR_INVALID') {
        res.status(400).json({ error: msg });
        return;
      }
      console.error('[Auth] guest error:', err);
      res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
    }
  });

  router.post('/register', authStrictLimiter, async (req: Request, res: Response) => {
    try {
      const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!/^[a-zA-Z0-9_]{3,20}$/.test(rawUsername)) {
        res.status(400).json({ error: 'USERNAME_INVALID' });
        return;
      }
      if (password.length < 4 || password.length > 64) {
        res.status(400).json({ error: 'PASSWORD_INVALID' });
        return;
      }

      const id = `user_${crypto.randomUUID()}`;
      const claimed = await claimUsername(rawUsername, id);
      if (!claimed) {
        res.status(409).json({ error: 'USERNAME_TAKEN' });
        return;
      }

      try {
        const displayName = sanitizeDisplayName(req.body?.displayName, rawUsername);
        const avatar = sanitizeAvatar(req.body?.avatar, { allowCustomImage: true });
        const rawCardBack = sanitizeCardBack(req.body?.cardBack);
        const cardBack = isCardBackUnlocked(rawCardBack, 1) ? rawCardBack : 'classic';
        const passwordHash = await hashPassword(password);
        const account = {
          id,
          username: rawUsername,
          passwordHash,
          displayName,
          avatar,
          cardBack,
          createdAt: Date.now(),
        };
        await saveAccount(account);

        const stats = await loadUserStats(id);
        const user: AuthUser = {
          id,
          username: rawUsername,
          displayName,
          avatar,
          avatarFrame: 'none',
          cardBack,
          isGuest: false,
          isAdmin: isAdminUsername(rawUsername),
          stats,
        };
        const token = crypto.randomBytes(32).toString('hex');
        await saveSession(token, user, config.accountSessionTtlSeconds);
        res.status(201).json({ token, user, activeRoomCode: null });
      } catch (innerErr) {
        await releaseUsername(rawUsername).catch(() => undefined);
        throw innerErr;
      }
    } catch (err) {
      const msg = (err as Error).message;
      if (msg === 'AVATAR_UPLOAD_DISABLED' || msg === 'ACCOUNT_REQUIRED_FOR_AVATAR') {
        res.status(403).json({ error: msg });
        return;
      }
      if (msg === 'AVATAR_INVALID') {
        res.status(400).json({ error: msg });
        return;
      }
      console.error('[Auth] register error:', err);
      res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
    }
  });

  router.post('/login', authStrictLimiter, async (req: Request, res: Response) => {
    try {
      const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const account = await loadAccountByUsername(rawUsername);
      const hashToCheck = account ? account.passwordHash : DUMMY_PASSWORD_HASH;
      const passwordOk = await verifyPassword(password, hashToCheck);
      if (!account || !passwordOk) {
        res.status(401).json({ error: 'INVALID_CREDENTIALS' });
        return;
      }

      const stats = await loadUserStats(account.id);
      const user: AuthUser = {
        id: account.id,
        username: account.username,
        displayName: account.displayName,
        avatar: account.avatar,
        avatarFrame: account.avatarFrame ?? 'none',
        cardBack: account.cardBack ?? 'classic',
        isGuest: false,
        isAdmin: isAdminUsername(account.username),
        stats,
      };
      const token = crypto.randomBytes(32).toString('hex');
      await saveSession(token, user, config.accountSessionTtlSeconds);
      const activeRoomCode = await resolveValidActiveRoom(user.id);
      res.json({ token, user, activeRoomCode });
    } catch (err) {
      const msg = (err as Error).message;
      if (msg === 'AVATAR_UPLOAD_DISABLED') {
        res.status(403).json({ error: msg });
        return;
      }
      if (msg === 'AVATAR_INVALID') {
        res.status(400).json({ error: msg });
        return;
      }
      res.status(500).json({ error: msg });
    }
  });

  router.get('/me', async (req: Request, res: Response) => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        res.status(401).json({ error: 'UNAUTHORIZED' });
        return;
      }
      const user = await loadSession(token);
      if (!user) {
        res.status(401).json({ error: 'SESSION_EXPIRED' });
        return;
      }
      if (!user.isGuest) {
        const account = await loadAccountById(user.id);
        if (!account) {
          await deleteSession(token);
          res.status(401).json({ error: 'SESSION_EXPIRED' });
          return;
        }
        user.displayName = account.displayName;
        user.avatar = account.avatar;
        user.avatarFrame = account.avatarFrame ?? 'none';
        user.cardBack = account.cardBack ?? 'classic';
      }
      const activeRoomCode = await resolveValidActiveRoom(user.id);
      const stats = !user.isGuest ? await loadUserStats(user.id) : undefined;
      const isAdmin = !user.isGuest && isAdminUsername(user.username);
      res.json({ user: { ...user, isAdmin, stats }, activeRoomCode });
    } catch (err) {
      console.error('[Auth] me error:', err);
      res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
    }
  });

  router.patch('/profile', async (req: Request, res: Response) => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        res.status(401).json({ error: 'UNAUTHORIZED' });
        return;
      }
      const user = await loadSession(token);
      if (!user) {
        res.status(401).json({ error: 'SESSION_EXPIRED' });
        return;
      }

      let nextCardBack = user.cardBack ?? 'classic';
      let nextFrame = user.avatarFrame ?? 'none';

      let stats = !user.isGuest ? await loadUserStats(user.id) : undefined;
      const level = stats?.level ?? 1;

      if (req.body?.cardBack !== undefined) {
        const cand = sanitizeCardBack(req.body.cardBack);
        if (!isCardBackUnlocked(cand, level)) {
          res.status(403).json({ error: 'COSMETIC_LOCKED' });
          return;
        }
        nextCardBack = cand;
      }

      if (!user.isGuest && req.body?.avatarFrame !== undefined) {
        const candFrame = sanitizeAvatarFrame(req.body.avatarFrame);
        if (!isFrameUnlocked(candFrame, level)) {
          res.status(403).json({ error: 'COSMETIC_LOCKED' });
          return;
        }
        nextFrame = candFrame;
      }

      const isAdmin = !user.isGuest && isAdminUsername(user.username);
      const sessionUser: AuthUser = {
        ...user,
        stats: stats ? { ...stats, dailyQuests: undefined } : undefined,
        displayName: sanitizeDisplayName(req.body?.displayName, user.displayName),
        avatar:
          req.body?.avatar !== undefined
            ? sanitizeAvatar(req.body.avatar, {
                allowCustomImage: !user.isGuest,
                currentAvatar: user.avatar,
              })
            : user.avatar,
        avatarFrame: nextFrame,
        cardBack: nextCardBack,
        isAdmin,
      };

      const ttl = sessionUser.isGuest ? config.guestSessionTtlSeconds : config.accountSessionTtlSeconds;
      await saveSession(token, sessionUser, ttl);

      if (!sessionUser.isGuest) {
        const account = await loadAccountById(sessionUser.id);
        if (account) {
          account.displayName = sessionUser.displayName;
          account.avatar = sessionUser.avatar;
          account.avatarFrame = sessionUser.avatarFrame;
          account.cardBack = sessionUser.cardBack;
          await saveAccount(account);
        }
      }

      if (deps.onProfileUpdated) {
        await deps.onProfileUpdated(sessionUser);
      }

      res.json({ user: { ...sessionUser, isAdmin, stats } });
    } catch (err) {
      const msg = (err as Error).message;
      if (msg === 'ACCOUNT_REQUIRED_FOR_AVATAR' || msg === 'AVATAR_UPLOAD_DISABLED') {
        res.status(403).json({ error: msg });
        return;
      }
      if (msg === 'AVATAR_INVALID') {
        res.status(400).json({ error: msg });
        return;
      }
      console.error('[Auth] profile error:', err);
      res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
    }
  });

  router.get('/history', async (req: Request, res: Response) => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        res.status(401).json({ error: 'UNAUTHORIZED' });
        return;
      }
      const user = await loadSession(token);
      if (!user) {
        res.status(401).json({ error: 'SESSION_EXPIRED' });
        return;
      }
      const history = user.isGuest ? [] : await loadMatchHistory(user.id);
      res.json({ history });
    } catch (err) {
      const msg = (err as Error).message;
      if (msg === 'AVATAR_UPLOAD_DISABLED') {
        res.status(403).json({ error: msg });
        return;
      }
      if (msg === 'AVATAR_INVALID') {
        res.status(400).json({ error: msg });
        return;
      }
      res.status(500).json({ error: msg });
    }
  });

  router.post('/change-password', authStrictLimiter, async (req: Request, res: Response) => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        res.status(401).json({ error: 'UNAUTHORIZED' });
        return;
      }
      const user = await loadSession(token);
      if (!user) {
        res.status(401).json({ error: 'SESSION_EXPIRED' });
        return;
      }
      if (user.isGuest) {
        res.status(403).json({ error: 'ACCOUNT_REQUIRED' });
        return;
      }

      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      if (newPassword.length < 4 || newPassword.length > 64) {
        res.status(400).json({ error: 'PASSWORD_INVALID' });
        return;
      }

      const account = await loadAccountById(user.id);
      if (!account || !(await verifyPassword(currentPassword, account.passwordHash))) {
        res.status(401).json({ error: 'INVALID_CREDENTIALS' });
        return;
      }

      account.passwordHash = await hashPassword(newPassword);
      await saveAccount(account);
      const newToken = crypto.randomBytes(32).toString('hex');
      await saveSession(newToken, user, config.accountSessionTtlSeconds);
      await revokeAllUserSessions(user.id, newToken);
      await deleteSession(token);
      res.json({ ok: true, token: newToken });
    } catch (err) {
      console.error('[Auth] change-password error:', err);
      res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
    }
  });

  router.delete('/account', authStrictLimiter, async (req: Request, res: Response) => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        res.status(401).json({ error: 'UNAUTHORIZED' });
        return;
      }
      const user = await loadSession(token);
      if (!user) {
        res.status(401).json({ error: 'SESSION_EXPIRED' });
        return;
      }
      if (user.isGuest) {
        res.status(403).json({ error: 'ACCOUNT_REQUIRED' });
        return;
      }

      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const account = await loadAccountById(user.id);
      if (!account || !(await verifyPassword(password, account.passwordHash))) {
        res.status(401).json({ error: 'INVALID_CREDENTIALS' });
        return;
      }

      if (deps.onAccountDeleted) {
        await deps.onAccountDeleted(user.id).catch(() => undefined);
      }
      await deleteAccountCompletely(account, token);
      res.json({ ok: true });
    } catch (err) {
      console.error('[Auth] delete-account error:', err);
      res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
    }
  });

  router.post('/logout', async (req: Request, res: Response) => {
    try {
      const token = extractBearerToken(req);
      if (token) {
        await deleteSession(token);
      }
      res.json({ ok: true });
    } catch (err) {
      const msg = (err as Error).message;
      if (msg === 'AVATAR_UPLOAD_DISABLED') {
        res.status(403).json({ error: msg });
        return;
      }
      if (msg === 'AVATAR_INVALID') {
        res.status(400).json({ error: msg });
        return;
      }
      res.status(500).json({ error: msg });
    }
  });

  return router;
}
