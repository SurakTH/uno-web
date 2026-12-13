import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@uno/shared';
import { createAuthRouter } from './auth.js';
import { config } from './config.js';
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

app.get('/api/rooms', async (_req, res) => {
  try {
    const rooms = await roomManager.listPublicRooms();
    res.json({ rooms });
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
  io.close();
  httpServer.close();
  await redis.quit().catch(() => undefined);
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
