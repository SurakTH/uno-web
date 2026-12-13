export const config = {
  port: Number.parseInt(process.env.PORT ?? '3001', 10),
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  disconnectGraceMs: Number.parseInt(process.env.DISCONNECT_GRACE_MS ?? '15000', 10),
  allowAvatarUpload: (process.env.ALLOW_AVATAR_UPLOAD ?? 'true').toLowerCase() !== 'false',
  allowGuestPlay: (process.env.ALLOW_GUEST_PLAY ?? 'true').toLowerCase() !== 'false',
  maxPublicRooms: Math.max(1, Number.parseInt(process.env.MAX_PUBLIC_ROOMS ?? '50', 10) || 50),
  botMinDelayMs: 800,
  botMaxDelayMs: 1400,
  roomTtlSeconds: 60 * 60 * 24,
  guestSessionTtlSeconds: 60 * 60 * 24 * 7,
  accountSessionTtlSeconds: 60 * 60 * 24 * 30,
};
