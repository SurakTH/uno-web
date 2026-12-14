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

export const SERVER_BOOT_VERSION = process.env.BUILD_VERSION || Date.now().toString(36);

function parseTrustProxy(raw: string | undefined): number | string | string[] | false {
  const v = raw?.trim();
  if (!v) return 1;
  if (v === 'false' || v === '0') return false;
  if (v === 'true') {
    console.warn('[Config] TRUST_PROXY=true is unsafe (allows X-Forwarded-For spoofing); clamping to 1');
    return 1;
  }
  if (/^\d+$/.test(v)) {
    return Math.max(0, Math.min(5, Number.parseInt(v, 10)));
  }
  if (v === 'loopback' || v === 'linklocal' || v === 'uniquelocal') {
    return v;
  }
  const parts = v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : 1;
}

export const config = {
  port: Number.parseInt(process.env.PORT ?? '3001', 10) || 3001,
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  disconnectGraceMs: Number.parseInt(process.env.DISCONNECT_GRACE_MS ?? '15000', 10) || 15000,
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  maxSocketsPerIp: Math.max(5, Number.parseInt(process.env.MAX_SOCKETS_PER_IP ?? '25', 10) || 25),
  corsOrigins: (process.env.CORS_ORIGIN ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  allowAvatarUpload: (process.env.ALLOW_AVATAR_UPLOAD ?? 'true').toLowerCase() !== 'false',
  allowGuestPlay: (process.env.ALLOW_GUEST_PLAY ?? 'true').toLowerCase() !== 'false',
  allowRegistration: (process.env.ALLOW_REGISTRATION ?? 'true').toLowerCase() !== 'false',
  allowAdminPolicyEdit: (process.env.ALLOW_ADMIN_POLICY_EDIT ?? 'true').toLowerCase() !== 'false',
  maxPublicRooms: Math.max(1, Number.parseInt(process.env.MAX_PUBLIC_ROOMS ?? '50', 10) || 50),
  maxTotalRooms: Math.max(10, Number.parseInt(process.env.MAX_TOTAL_ROOMS ?? '200', 10) || 200),
  emptyLobbyTtlSeconds: Math.max(
    5,
    Number.parseInt(process.env.EMPTY_LOBBY_TTL_SECONDS ?? '30', 10) || 30,
  ),
  emptyGameTtlSeconds: Math.max(
    10,
    Number.parseInt(process.env.EMPTY_GAME_TTL_SECONDS ?? '180', 10) || 180,
  ),
  idleRoomTtlSeconds: Math.max(
    60,
    Number.parseInt(process.env.IDLE_ROOM_TTL_SECONDS ?? '1800', 10) || 1800,
  ),
  adminUsernames: new Set(
    (process.env.ADMIN_USERNAMES ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  ),
  botMinDelayMs: 800,
  botMaxDelayMs: 1400,
  roomTtlSeconds: 60 * 60 * 24,
  guestSessionTtlSeconds: 60 * 60 * 24 * 7,
  accountSessionTtlSeconds: 60 * 60 * 24 * 30,
};

let policyOverrideCache: ServerPolicyOverride = {};

export function setRuntimePolicyCache(next: ServerPolicyOverride): void {
  policyOverrideCache = next ?? {};
}

export function getEffectivePolicy() {
  if (!config.allowAdminPolicyEdit) {
    return {
      allowAvatarUpload: config.allowAvatarUpload,
      allowGuestPlay: config.allowGuestPlay,
      allowRegistration: config.allowRegistration,
      maxPublicRooms: config.maxPublicRooms,
      emptyLobbyTtlSeconds: config.emptyLobbyTtlSeconds,
      emptyGameTtlSeconds: config.emptyGameTtlSeconds,
      idleRoomTtlSeconds: config.idleRoomTtlSeconds,
      announcement: policyOverrideCache.announcement ?? null,
    };
  }
  return {
    allowAvatarUpload: policyOverrideCache.allowAvatarUpload ?? config.allowAvatarUpload,
    allowGuestPlay: policyOverrideCache.allowGuestPlay ?? config.allowGuestPlay,
    allowRegistration: policyOverrideCache.allowRegistration ?? config.allowRegistration,
    maxPublicRooms: Math.max(1, policyOverrideCache.maxPublicRooms ?? config.maxPublicRooms),
    emptyLobbyTtlSeconds: Math.max(
      5,
      policyOverrideCache.emptyLobbyTtlSeconds ?? config.emptyLobbyTtlSeconds,
    ),
    emptyGameTtlSeconds: Math.max(
      10,
      policyOverrideCache.emptyGameTtlSeconds ?? config.emptyGameTtlSeconds,
    ),
    idleRoomTtlSeconds: Math.max(
      60,
      policyOverrideCache.idleRoomTtlSeconds ?? config.idleRoomTtlSeconds,
    ),
    announcement: policyOverrideCache.announcement ?? null,
  };
}

export function isAdminUsername(username: string | null | undefined): boolean {
  if (!username) return false;
  return config.adminUsernames.has(username.trim().toLowerCase());
}
