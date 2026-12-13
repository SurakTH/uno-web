import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import type { AuthUser, CardBackSkin } from '@uno/shared';
import { config, isAdminUsername } from './config.js';
import {
  deleteSession,
  getUserActiveRoom,
  loadAccountById,
  loadAccountByUsername,
  loadMatchHistory,
  loadRoom,
  loadSession,
  loadUserStats,
  saveAccount,
  saveSession,
  setUserActiveRoom,
} from './redis.js';

const DEFAULT_AVATARS = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐙', '🦄', '🐝'];
const VALID_CARD_BACKS: readonly CardBackSkin[] = ['classic', 'gold', 'cyber', 'sakura', 'galaxy'];
const DATA_IMAGE_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;

function sanitizeCardBack(val: unknown): CardBackSkin {
  if (typeof val === 'string' && (VALID_CARD_BACKS as readonly string[]).includes(val)) {
    return val as CardBackSkin;
  }
  return 'classic';
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hashHex] = stored.split(':');
  if (!salt || !hashHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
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
      if (!config.allowAvatarUpload) {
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
}

export function createAuthRouter(deps: AuthRouterDeps = {}): express.Router {
  const router = express.Router();

  router.post('/guest', async (req: Request, res: Response) => {
    try {
      if (!config.allowGuestPlay) {
        res.status(403).json({ error: 'GUEST_DISABLED' });
        return;
      }
      const displayName = sanitizeDisplayName(
        req.body?.displayName,
        `Guest${Math.floor(100 + Math.random() * 900)}`,
      );
      const avatar = sanitizeAvatar(req.body?.avatar);
      const user: AuthUser = {
        id: `guest_${crypto.randomUUID()}`,
        username: null,
        displayName,
        avatar,
        cardBack: sanitizeCardBack(req.body?.cardBack),
        isGuest: true,
      };
      const token = crypto.randomBytes(32).toString('hex');
      await saveSession(token, user, config.guestSessionTtlSeconds);
      res.json({ token, user, activeRoomCode: null });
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

  router.post('/register', async (req: Request, res: Response) => {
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

      const existing = await loadAccountByUsername(rawUsername);
      if (existing) {
        res.status(409).json({ error: 'USERNAME_TAKEN' });
        return;
      }

      const displayName = sanitizeDisplayName(req.body?.displayName, rawUsername);
      const avatar = sanitizeAvatar(req.body?.avatar, { allowCustomImage: true });
      const cardBack = sanitizeCardBack(req.body?.cardBack);
      const id = `user_${crypto.randomUUID()}`;
      const account = {
        id,
        username: rawUsername,
        passwordHash: hashPassword(password),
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
        cardBack,
        isGuest: false,
        isAdmin: isAdminUsername(rawUsername),
        stats,
      };
      const token = crypto.randomBytes(32).toString('hex');
      await saveSession(token, user, config.accountSessionTtlSeconds);
      res.status(201).json({ token, user, activeRoomCode: null });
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

  router.post('/login', async (req: Request, res: Response) => {
    try {
      const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const account = await loadAccountByUsername(rawUsername);
      if (!account || !verifyPassword(password, account.passwordHash)) {
        res.status(401).json({ error: 'INVALID_CREDENTIALS' });
        return;
      }

      const stats = await loadUserStats(account.id);
      const user: AuthUser = {
        id: account.id,
        username: account.username,
        displayName: account.displayName,
        avatar: account.avatar,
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
      const activeRoomCode = await resolveValidActiveRoom(user.id);
      const stats = !user.isGuest ? await loadUserStats(user.id) : undefined;
      const isAdmin = !user.isGuest && isAdminUsername(user.username);
      res.json({ user: { ...user, isAdmin, stats }, activeRoomCode });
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

      const updated: AuthUser = {
        ...user,
        displayName: sanitizeDisplayName(req.body?.displayName, user.displayName),
        avatar:
          req.body?.avatar !== undefined
            ? sanitizeAvatar(req.body.avatar, {
                allowCustomImage: !user.isGuest,
                currentAvatar: user.avatar,
              })
            : user.avatar,
        cardBack: req.body?.cardBack ? sanitizeCardBack(req.body.cardBack) : (user.cardBack ?? 'classic'),
      };

      const ttl = updated.isGuest ? config.guestSessionTtlSeconds : config.accountSessionTtlSeconds;
      await saveSession(token, updated, ttl);

      if (!updated.isGuest) {
        const account = await loadAccountById(updated.id);
        if (account) {
          account.displayName = updated.displayName;
          account.avatar = updated.avatar;
          account.cardBack = updated.cardBack;
          await saveAccount(account);
        }
      }

      if (deps.onProfileUpdated) {
        await deps.onProfileUpdated(updated);
      }

      res.json({ user: updated });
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
      res.status(500).json({ error: msg });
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
