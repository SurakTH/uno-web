import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@uno/shared';
import { createAuthRouter, extractBearerToken } from './auth.js';
import {
  config,
  getEffectivePolicy,
  isAdminUsername,
  SERVER_BOOT_VERSION,
  setRuntimePolicyCache,
} from './config.js';
import {
  getLeaderboard,
  loadAccountById,
  loadServerPolicyOverride,
  loadSession,
  pingRedis,
  redis,
  resetServerPolicyOverride,
  saveServerPolicyOverride,
  type ServerPolicyOverride,
} from './redis.js';
import { RoomManager } from './roomManager.js';
import { createRateLimiter } from './rateLimit.js';
import { attachSocketHandlers } from './socketHandlers.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
const corsOrigin = config.corsOrigins.length > 0 ? config.corsOrigins : true;
app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(express.json({ limit: '512kb' }));

const generalApiLimiter = createRateLimiter({
  prefix: 'api_general',
  windowSeconds: 60,
  maxRequests: 120,
});
app.use('/api', (req, res, next) => {
  if (req.path === '/health' || req.path === '/version') {
    next();
    return;
  }
  void generalApiLimiter(req, res, next);
});

const httpServer = http.createServer(app);
httpServer.headersTimeout = 15_000;
httpServer.requestTimeout = 30_000;
httpServer.keepAliveTimeout = 35_000;
httpServer.maxRequestsPerSocket = 1000;
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: corsOrigin,
    credentials: true,
  },
  maxHttpBufferSize: 64 * 1024,
  pingInterval: 15_000,
  pingTimeout: 10_000,
  allowRequest: (req, callback) => {
    if (config.corsOrigins.length > 0) {
      const origin = req.headers.origin;
      if (origin && !config.corsOrigins.includes(origin)) {
        callback('ORIGIN_NOT_ALLOWED', false);
        return;
      }
    }
    callback(null, true);
  },
});

const socketsPerIp = new Map<string, number>();

function extractSocketIp(socket: { handshake: { headers: Record<string, unknown>; address: string } }): string {
  const xff = socket.handshake.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    const parts = xff
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const hops = typeof config.trustProxy === 'number' ? config.trustProxy : 1;
    if (hops > 0 && parts.length > 0) {
      return parts[Math.max(0, parts.length - hops)] ?? socket.handshake.address;
    }
  }
  return socket.handshake.address || 'unknown';
}

const roomManager = new RoomManager(io);
roomManager.startReaper();

app.get('/api/health', async (_req, res) => {
  const redisOk = await pingRedis();
  if (!redisOk) {
    res.status(503).json({ status: 'degraded', redis: 'down' });
    return;
  }
  res.json({ status: 'ok', redis: 'ok' });
});

app.get('/api/version', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ version: SERVER_BOOT_VERSION });
});

app.get('/api/config', (_req, res) => {
  const pol = getEffectivePolicy();
  res.json({
    allowAvatarUpload: pol.allowAvatarUpload,
    allowGuestPlay: pol.allowGuestPlay,
    allowRegistration: pol.allowRegistration,
    maxPublicRooms: pol.maxPublicRooms,
    announcement: pol.announcement,
  });
});

app.get('/api/rooms', async (req, res) => {
  try {
    const token = extractBearerToken(req);
    const user = token ? await loadSession(token) : null;
    const isAdmin = Boolean(user && !user.isGuest && isAdminUsername(user.username));
    const rooms = await roomManager.listPublicRooms(isAdmin);
    res.json({ rooms });
  } catch (err) {
    console.error('[Server] GET /api/rooms error:', err);
    res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
  }
});

async function requireAdmin(req: express.Request, res: express.Response): Promise<boolean> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return false;
  }
  const user = await loadSession(token);
  if (!user) {
    res.status(401).json({ error: 'SESSION_EXPIRED' });
    return false;
  }
  if (user.isGuest || !isAdminUsername(user.username)) {
    res.status(403).json({ error: 'ADMIN_REQUIRED' });
    return false;
  }
  const account = await loadAccountById(user.id);
  if (!account) {
    res.status(401).json({ error: 'SESSION_EXPIRED' });
    return false;
  }
  return true;
}

app.delete('/api/admin/rooms/:code', async (req, res) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const closed = await roomManager.adminCloseRoom(req.params.code);
    res.json({ ok: true, closed });
  } catch (err) {
    console.error('[Server] DELETE /api/admin/rooms error:', err);
    res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
  }
});

app.post('/api/admin/rooms/cleanup', async (req, res) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const removedCount = await roomManager.adminSweepEmptyRooms();
    res.json({ ok: true, removedCount });
  } catch (err) {
    console.error('[Server] POST /api/admin/rooms/cleanup error:', err);
    res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
  }
});

app.get('/api/admin/overview', async (req, res) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const [overview, redisOk] = await Promise.all([roomManager.getAdminOverview(), pingRedis()]);
    res.json({
      ...overview,
      redisOk,
      version: SERVER_BOOT_VERSION,
      allowAdminPolicyEdit: config.allowAdminPolicyEdit,
      policy: getEffectivePolicy(),
      envDefaults: {
        allowAvatarUpload: config.allowAvatarUpload,
        allowGuestPlay: config.allowGuestPlay,
        allowRegistration: config.allowRegistration,
        maxPublicRooms: config.maxPublicRooms,
        emptyLobbyTtlSeconds: config.emptyLobbyTtlSeconds,
        emptyGameTtlSeconds: config.emptyGameTtlSeconds,
        idleRoomTtlSeconds: config.idleRoomTtlSeconds,
      },
    });
  } catch (err) {
    console.error('[Server] GET /api/admin/overview error:', err);
    res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
  }
});

const POLICY_EDIT_KEYS = [
  'allowAvatarUpload',
  'allowGuestPlay',
  'allowRegistration',
  'maxPublicRooms',
  'emptyLobbyTtlSeconds',
  'emptyGameTtlSeconds',
  'idleRoomTtlSeconds',
] as const;

app.patch('/api/admin/policy', async (req, res) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const wantsPolicyEdit = POLICY_EDIT_KEYS.some(
      (k) => Object.prototype.hasOwnProperty.call(body, k) && body[k] !== undefined,
    );
    if (wantsPolicyEdit && !config.allowAdminPolicyEdit) {
      res.status(403).json({ error: 'ADMIN_POLICY_LOCKED' });
      return;
    }
    const patch: Partial<ServerPolicyOverride> = {};
    if (typeof body.allowAvatarUpload === 'boolean') {
      patch.allowAvatarUpload = body.allowAvatarUpload;
    }
    if (typeof body.allowGuestPlay === 'boolean') {
      patch.allowGuestPlay = body.allowGuestPlay;
    }
    if (typeof body.allowRegistration === 'boolean') {
      patch.allowRegistration = body.allowRegistration;
    }
    if (typeof body.maxPublicRooms === 'number' && Number.isFinite(body.maxPublicRooms)) {
      patch.maxPublicRooms = Math.max(1, Math.min(500, Math.round(body.maxPublicRooms)));
    }
    if (typeof body.emptyLobbyTtlSeconds === 'number' && Number.isFinite(body.emptyLobbyTtlSeconds)) {
      patch.emptyLobbyTtlSeconds = Math.max(5, Math.min(3600, Math.round(body.emptyLobbyTtlSeconds)));
    }
    if (typeof body.emptyGameTtlSeconds === 'number' && Number.isFinite(body.emptyGameTtlSeconds)) {
      patch.emptyGameTtlSeconds = Math.max(10, Math.min(7200, Math.round(body.emptyGameTtlSeconds)));
    }
    if (typeof body.idleRoomTtlSeconds === 'number' && Number.isFinite(body.idleRoomTtlSeconds)) {
      patch.idleRoomTtlSeconds = Math.max(60, Math.min(86400, Math.round(body.idleRoomTtlSeconds)));
    }
    if (body.announcement === null || typeof body.announcement === 'string') {
      const cleaned = typeof body.announcement === 'string' ? body.announcement.trim().slice(0, 240) : null;
      patch.announcement = cleaned || null;
    }
    const next = await saveServerPolicyOverride(patch);
    setRuntimePolicyCache(next);
    const policy = getEffectivePolicy();
    if ('announcement' in patch) {
      io.emit('server:announcement', { message: policy.announcement ?? null });
    }
    io.emit('server:config', {
      allowAvatarUpload: policy.allowAvatarUpload,
      allowGuestPlay: policy.allowGuestPlay,
      allowRegistration: policy.allowRegistration,
      maxPublicRooms: policy.maxPublicRooms,
      announcement: policy.announcement,
    });
    res.json({ ok: true, policy });
  } catch (err) {
    console.error('[Server] PATCH /api/admin/policy error:', err);
    res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
  }
});

app.post('/api/admin/policy/reset', async (req, res) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    if (!config.allowAdminPolicyEdit) {
      res.status(403).json({ error: 'ADMIN_POLICY_LOCKED' });
      return;
    }
    await resetServerPolicyOverride();
    setRuntimePolicyCache({});
    const policy = getEffectivePolicy();
    io.emit('server:announcement', { message: null });
    io.emit('server:config', {
      allowAvatarUpload: policy.allowAvatarUpload,
      allowGuestPlay: policy.allowGuestPlay,
      allowRegistration: policy.allowRegistration,
      maxPublicRooms: policy.maxPublicRooms,
      announcement: policy.announcement,
    });
    res.json({ ok: true, policy });
  } catch (err) {
    res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
  }
});

app.get('/api/leaderboard', async (_req, res) => {
  try {
    const leaderboard = await getLeaderboard(10);
    res.json({ leaderboard });
  } catch (err) {
    console.error('[Server] GET /api/leaderboard error:', err);
    res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
  }
});

app.use(
  '/api/auth',
  createAuthRouter({
    onProfileUpdated: (user) => roomManager.syncUserProfileInActiveRoom(user),
    onAccountDeleted: (userId) => roomManager.handleAccountDeleted(userId),
    onPasswordChanged: (userId, newToken) => roomManager.disconnectOldUserSockets(userId, newToken),
  }),
);

io.use(async (socket, next) => {
  try {
    const ip = extractSocketIp(socket);
    if ((socketsPerIp.get(ip) ?? 0) >= config.maxSocketsPerIp) {
      return next(new Error('RATE_LIMITED'));
    }

    const token = socket.handshake.auth?.token;
    if (typeof token !== 'string' || !token) {
      return next(new Error('UNAUTHORIZED'));
    }
    const user = await loadSession(token);
    if (!user) {
      return next(new Error('SESSION_EXPIRED'));
    }
    if (!user.isGuest) {
      const account = await loadAccountById(user.id);
      if (!account) {
        return next(new Error('SESSION_EXPIRED'));
      }
    }
    socket.data.user = user;
    socket.data.sessionToken = token;
    socket.data.clientIp = ip;
    next();
  } catch (err) {
    console.error('[Socket Auth] error:', err);
    next(new Error('INTERNAL_SERVER_ERROR'));
  }
});

io.on('connection', (socket) => {
  const ip = (socket.data.clientIp as string | undefined) ?? 'unknown';
  socketsPerIp.set(ip, (socketsPerIp.get(ip) ?? 0) + 1);
  socket.once('disconnect', () => {
    const nextCount = (socketsPerIp.get(ip) ?? 1) - 1;
    if (nextCount <= 0) {
      socketsPerIp.delete(ip);
    } else {
      socketsPerIp.set(ip, nextCount);
    }
  });

  const user = socket.data.user;
  roomManager.registerSocket(socket, user);
  attachSocketHandlers(io, roomManager, socket);
});

setRuntimePolicyCache(await loadServerPolicyOverride().catch(() => ({})));

httpServer.listen(config.port, () => {
  console.log(`[UNO Server] listening on port ${config.port}`);
  if (process.env.NODE_ENV === 'production' && config.corsOrigins.length === 0) {
    console.warn('[Security] CORS_ORIGIN is empty in production — set CORS_ORIGIN=https://your-domain to restrict cross-origin requests.');
  }
});

async function shutdown() {
  console.log('[UNO Server] shutting down...');
  const forceExit = setTimeout(() => process.exit(0), 5000);
  forceExit.unref();
  roomManager.stopReaper();
  await new Promise<void>((resolve) => io.close(() => resolve()));
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  await redis.quit().catch(() => undefined);
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
