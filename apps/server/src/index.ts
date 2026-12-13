import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@uno/shared';
import { createAuthRouter, extractBearerToken } from './auth.js';
import { config, isAdminUsername } from './config.js';
import { getLeaderboard, loadSession, pingRedis, redis } from './redis.js';
import { RoomManager } from './roomManager.js';
import { attachSocketHandlers } from './socketHandlers.js';

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '512kb' }));

const httpServer = http.createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: true,
    credentials: true,
  },
});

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

app.get('/api/config', (_req, res) => {
  res.json({
    allowAvatarUpload: config.allowAvatarUpload,
    allowGuestPlay: config.allowGuestPlay,
    maxPublicRooms: config.maxPublicRooms,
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
    res.status(500).json({ error: (err as Error).message });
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
  return true;
}

app.delete('/api/admin/rooms/:code', async (req, res) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const closed = await roomManager.adminCloseRoom(req.params.code);
    res.json({ ok: true, closed });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/admin/rooms/cleanup', async (req, res) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const removedCount = await roomManager.adminSweepEmptyRooms();
    res.json({ ok: true, removedCount });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/leaderboard', async (_req, res) => {
  try {
    const leaderboard = await getLeaderboard(10);
    res.json({ leaderboard });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.use(
  '/api/auth',
  createAuthRouter({
    onProfileUpdated: (user) => roomManager.syncUserProfileInActiveRoom(user),
  }),
);

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (typeof token !== 'string' || !token) {
      return next(new Error('UNAUTHORIZED'));
    }
    const user = await loadSession(token);
    if (!user) {
      return next(new Error('SESSION_EXPIRED'));
    }
    socket.data.user = user;
    next();
  } catch (err) {
    next(err as Error);
  }
});

io.on('connection', (socket) => {
  const user = socket.data.user;
  roomManager.registerSocket(socket, user);
  attachSocketHandlers(io, roomManager, socket);
});

httpServer.listen(config.port, () => {
  console.log(`[UNO Server] listening on port ${config.port}`);
});

async function shutdown() {
  console.log('[UNO Server] shutting down...');
  roomManager.stopReaper();
  io.close();
  httpServer.close();
  await redis.quit().catch(() => undefined);
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
