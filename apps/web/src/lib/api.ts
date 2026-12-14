import type {
  AuthUser,
  AvatarFrameId,
  CardBackSkin,
  LeaderboardEntry,
  MatchHistoryEntry,
  PublicRoomSummary,
  RoomStatus,
  ServerPublicConfig,
} from '@uno/shared';

const TOKEN_KEY = 'uno_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (!token) {
    localStorage.removeItem(TOKEN_KEY);
  } else {
    localStorage.setItem(TOKEN_KEY, token);
  }
}

export interface AuthResponse {
  token?: string;
  user: AuthUser;
  activeRoomCode: string | null;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || 'REQUEST_FAILED');
  }
  return data as T;
}

export const authApi = {
  me: () => request<AuthResponse>('/api/auth/me'),
  createGuest: (displayName?: string, avatar?: string) =>
    request<AuthResponse>('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ displayName, avatar }),
    }),
  register: (payload: {
    username: string;
    password: string;
    displayName?: string;
    avatar?: string;
    cardBack?: CardBackSkin;
  }) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { username: string; password: string }) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProfile: (payload: {
    displayName?: string;
    avatar?: string;
    avatarFrame?: AvatarFrameId;
    cardBack?: CardBackSkin;
  }) =>
    request<{ user: AuthUser }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean; token?: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteAccount: (payload: { password: string }) =>
    request<{ ok: boolean }>('/api/auth/account', {
      method: 'DELETE',
      body: JSON.stringify(payload),
    }),
  history: () => request<{ history: MatchHistoryEntry[] }>('/api/auth/history'),
};

export const configApi = {
  get: () => request<ServerPublicConfig>('/api/config'),
  version: () => request<{ version: string }>('/api/version'),
};

export interface AdminRoomSummary {
  code: string;
  name: string;
  isPublic: boolean;
  status: RoomStatus;
  hasPassword: boolean;
  hostName: string;
  playerCount: number;
  onlineCount: number;
  spectatorCount: number;
  updatedAt: number;
}

export interface AdminPolicy {
  allowAvatarUpload: boolean;
  allowGuestPlay: boolean;
  allowRegistration: boolean;
  maxPublicRooms: number;
  emptyLobbyTtlSeconds: number;
  emptyGameTtlSeconds: number;
  idleRoomTtlSeconds: number;
  announcement: string | null;
}

export interface AdminOverviewResponse {
  uptimeSec: number;
  onlineSockets: number;
  totalRooms: number;
  publicRooms: number;
  privateRooms: number;
  redisOk: boolean;
  version: string;
  allowAdminPolicyEdit: boolean;
  policy: AdminPolicy;
  rooms: AdminRoomSummary[];
}

export const adminApi = {
  overview: () => request<AdminOverviewResponse>('/api/admin/overview'),
  updatePolicy: (patch: Partial<AdminPolicy>) =>
    request<{ ok: boolean; policy: AdminPolicy }>('/api/admin/policy', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  resetPolicy: () =>
    request<{ ok: boolean; policy: AdminPolicy }>('/api/admin/policy/reset', {
      method: 'POST',
    }),
};

export const roomsApi = {
  listPublic: () => request<{ rooms: PublicRoomSummary[] }>('/api/rooms'),
  leaderboard: () => request<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard'),
  adminClose: (code: string) =>
    request<{ ok: boolean; closed: boolean }>(`/api/admin/rooms/${encodeURIComponent(code)}`, {
      method: 'DELETE',
    }),
  adminCleanup: () =>
    request<{ ok: boolean; removedCount: number }>('/api/admin/rooms/cleanup', {
      method: 'POST',
    }),
};
