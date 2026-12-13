import { useCallback, useEffect, useState } from 'react';
import type { AuthUser } from '@uno/shared';
import { authApi, getStoredToken, setStoredToken } from '../lib/api.ts';
import { disconnectSocket } from '../lib/socket.ts';

export function useAuth() {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    try {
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
    disconnectSocket();
    const res = await authApi.login({ username, password });
    if (res.token) {
      setStoredToken(res.token);
      setToken(res.token);
    }
    setUser(res.user);
    setActiveRoomCode(res.activeRoomCode);
    return res;
  }, []);

  const register = useCallback(
    async (payload: { username: string; password: string; displayName?: string; avatar?: string }) => {
      disconnectSocket();
      const res = await authApi.register(payload);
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

  const updateProfile = useCallback(async (payload: { displayName?: string; avatar?: string }) => {
    const res = await authApi.updateProfile(payload);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => undefined);
    disconnectSocket();
    setStoredToken(null);
    const guest = await authApi.createGuest();
    if (guest.token) {
      setStoredToken(guest.token);
      setToken(guest.token);
    }
    setUser(guest.user);
    setActiveRoomCode(null);
  }, []);

  return {
    token,
    user,
    activeRoomCode,
    setActiveRoomCode,
    loading,
    login,
    register,
    updateProfile,
    logout,
  };
}
