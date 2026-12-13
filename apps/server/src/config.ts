export const config = {
  port: Number.parseInt(process.env.PORT ?? '3001', 10),
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  disconnectGraceMs: Number.parseInt(process.env.DISCONNECT_GRACE_MS ?? '15000', 10),
  botMinDelayMs: 800,
  botMaxDelayMs: 1400,
  roomTtlSeconds: 60 * 60 * 24,
  guestSessionTtlSeconds: 60 * 60 * 24 * 7,
  accountSessionTtlSeconds: 60 * 60 * 24 * 30,
};
