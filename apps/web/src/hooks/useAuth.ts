import { useCallback, useEffect, useState } from 'react';
import type { AuthUser, AvatarFrameId, CardBackSkin, ServerPublicConfig } from '@uno/shared';
import { authApi, configApi, getStoredToken, setStoredToken } from '../lib/api.ts';
import { disconnectSocket } from '../lib/socket.ts';

const DEFAULT_CONFIG: ServerPublicConfig = {
  allowAvatarUpload: true,
  allowGuestPlay: true,
  allowRegistration: true,
  maxPublicRooms: 50,
};

export function useAuth() {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [serverConfig, setServerConfig] = useState<ServerPublicConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const cfg = await configApi.get().catch(() => DEFAULT_CONFIG);
      setServerConfig(cfg);

      const existing = getStoredToken();
      if (existing) {
        try {
          const res = await authApi.me();
          setUser(res.user);
          setActiveRoomCode(res.activeRoomCode);
          setToken(existing);
          return;
        } catch {
          setStoredToken(null);
        }
      }
      if (!cfg.allowGuestPlay) {
        setUser(null);
        setToken(null);
        setActiveRoomCode(null);
        return;
      }
      const guest = await authApi.createGuest();
      if (guest.token) {
        setStoredToken(guest.token);
        setToken(guest.token);
      }
      setUser(guest.user);
      setActiveRoomCode(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const login = useCallback(async (username: string, password: string) => {
    const res = await authApi.login({ username, password });
    disconnectSocket();
    if (res.token) {
      setStoredToken(res.token);
      setToken(res.token);
    }
    setUser(res.user);
    setActiveRoomCode(res.activeRoomCode);
    return res;
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const [cfg, res] = await Promise.all([
        configApi.get().catch(() => null),
        authApi.me().catch(() => null),
      ]);
      if (cfg) setServerConfig(cfg);
      if (res) {
        setUser(res.user);
        setActiveRoomCode(res.activeRoomCode);
      }
    } catch {
      // Ignore transient refresh errors
    }
  }, []);

  const applyServerConfig = useCallback((cfg: ServerPublicConfig) => {
    setServerConfig(cfg);
  }, []);

  const register = useCallback(
    async (payload: {
      username: string;
      password: string;
      displayName?: string;
      avatar?: string;
      cardBack?: CardBackSkin;
    }) => {
      const res = await authApi.register(payload);
      disconnectSocket();
      if (res.token) {
        setStoredToken(res.token);
        setToken(res.token);
      }
      setUser(res.user);
      setActiveRoomCode(null);
      return res;
    },
    [],
  );

  const updateProfile = useCallback(
    async (payload: {
      displayName?: string;
      avatar?: string;
      avatarFrame?: AvatarFrameId;
      cardBack?: CardBackSkin;
    }) => {
      const res = await authApi.updateProfile(payload);
      setUser(res.user);
      return res.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => undefined);
    disconnectSocket();
    setStoredToken(null);
    if (!serverConfig.allowGuestPlay) {
      setUser(null);
      setToken(null);
      setActiveRoomCode(null);
      return;
    }
    const guest = await authApi.createGuest();
    if (guest.token) {
      setStoredToken(guest.token);
      setToken(guest.token);
    }
    setUser(guest.user);
    setActiveRoomCode(null);
  }, [serverConfig.allowGuestPlay]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const res = await authApi.changePassword({ currentPassword, newPassword });
      if (res.token) {
        disconnectSocket();
        setStoredToken(res.token);
        setToken(res.token);
      }
    },
    [],
  );

  const deleteAccount = useCallback(
    async (password: string) => {
      await authApi.deleteAccount({ password });
      disconnectSocket();
      setStoredToken(null);
      if (!serverConfig.allowGuestPlay) {
        setUser(null);
        setToken(null);
        setActiveRoomCode(null);
        return;
      }
      const guest = await authApi.createGuest();
      if (guest.token) {
        setStoredToken(guest.token);
        setToken(guest.token);
      }
      setUser(guest.user);
      setActiveRoomCode(null);
    },
    [serverConfig.allowGuestPlay],
  );

  return {
    token,
    user,
    activeRoomCode,
    setActiveRoomCode,
    serverConfig,
    loading,
    refreshMe,
    applyServerConfig,
    login,
    register,
    updateProfile,
    changePassword,
    deleteAccount,
    logout,
  };
}
