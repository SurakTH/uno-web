import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { AuthUser } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { AvatarPortrait } from './AvatarPortrait.tsx';

const AVATARS = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐙', '🦄', '👾'];

interface AuthModalProps {
  open: boolean;
  user: AuthUser | null;
  onClose: () => void;
  onUpdateProfile: (payload: { displayName?: string; avatar?: string }) => Promise<unknown>;
  onLogin: (username: string, password: string) => Promise<unknown>;
  onRegister: (payload: {
    username: string;
    password: string;
    displayName?: string;
    avatar?: string;
  }) => Promise<unknown>;
  onLogout: () => Promise<void>;
}

export function AuthModal({
  open,
  user,
  onClose,
  onUpdateProfile,
  onLogin,
  onRegister,
  onLogout,
}: AuthModalProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<'profile' | 'login' | 'register'>('profile');
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [avatar, setAvatar] = useState(user?.avatar ?? '🦊');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const mapError = (msg: string) => {
    if (msg === 'USERNAME_INVALID') return t('errUsernameInvalid');
    if (msg === 'PASSWORD_INVALID') return t('errPasswordInvalid');
    if (msg === 'USERNAME_TAKEN') return t('errUsernameTaken');
    if (msg === 'INVALID_CREDENTIALS') return t('errInvalidCreds');
    return msg;
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onUpdateProfile({ displayName: displayName.trim() || user?.displayName, avatar });
      onClose();
    } catch (err) {
      setError(mapError((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onLogin(username, password);
      onClose();
    } catch (err) {
      setError(mapError((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onRegister({ username, password, displayName: displayName.trim() || username, avatar });
      onClose();
    } catch (err) {
      setError(mapError((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border-2 border-white/30 bg-[#10131e]/95 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-black text-white">{t('accountBtn')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="mb-5 grid grid-cols-3 rounded-xl border border-white/15 bg-black/45 p-1 text-sm font-bold">
          <button
            type="button"
            onClick={() => {
              setTab('profile');
              setError(null);
            }}
            className={`rounded-lg py-1.5 transition-colors ${
              tab === 'profile' ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]' : 'text-slate-300'
            }`}
          >
            {t('authTabGuest')}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`rounded-lg py-1.5 transition-colors ${
              tab === 'login' ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]' : 'text-slate-300'
            }`}
          >
            {t('authTabLogin')}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`rounded-lg py-1.5 transition-colors ${
              tab === 'register' ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]' : 'text-slate-300'
            }`}
          >
            {t('authTabRegister')}
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-400/50 bg-red-500/20 px-3.5 py-2.5 text-sm font-semibold text-red-200">
            {error}
          </div>
        )}

        {tab === 'profile' && (
          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-300">
                {t('displayNameLabel')}
              </label>
              <input
                type="text"
                maxLength={20}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={user?.displayName}
                className="w-full rounded-xl border border-white/20 bg-black/45 px-3.5 py-2.5 text-base text-white outline-none focus:border-[#ffbe3d]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-300">
                {t('avatarLabel')}
              </label>
              <div className="grid grid-cols-4 gap-2.5">
                {AVATARS.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => setAvatar(av)}
                    className={`flex items-center justify-center rounded-xl p-1 transition-transform ${
                      avatar === av
                        ? 'scale-105 ring-2 ring-[#ffbe3d] bg-[#ffbe3d]/20'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    <AvatarPortrait avatar={av} size="sm" />
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] py-2.5 font-display text-base font-black text-[#0b0d12] transition-opacity hover:opacity-95 disabled:opacity-50"
            >
              {t('saveGuestBtn')}
            </button>

            {user && !user.isGuest && (
              <button
                type="button"
                onClick={async () => {
                  setBusy(true);
                  await onLogout();
                  setBusy(false);
                  onClose();
                }}
                className="w-full rounded-xl border border-white/20 py-2 text-sm font-semibold text-slate-300 hover:bg-white/5 hover:text-white"
              >
                {t('logoutBtn')}
              </button>
            )}
          </form>
        )}

        {tab === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <p className="rounded-xl border border-[#28d4f0]/40 bg-[#28d4f0]/10 px-3.5 py-2.5 text-sm text-cyan-100">
              {t('authHint')}
            </p>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-300">
                {t('usernameLabel')}
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-black/45 px-3.5 py-2.5 text-base text-white outline-none focus:border-[#ffbe3d]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-300">
                {t('passwordLabel')}
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-black/45 px-3.5 py-2.5 text-base text-white outline-none focus:border-[#ffbe3d]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] py-2.5 font-display text-base font-black text-[#0b0d12] transition-opacity hover:opacity-95 disabled:opacity-50"
            >
              {t('loginBtn')}
            </button>
          </form>
        )}

        {tab === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-300">
                {t('usernameLabel')}
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-black/45 px-3.5 py-2 text-base text-white outline-none focus:border-[#ffbe3d]"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-300">
                {t('passwordLabel')}
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-black/45 px-3.5 py-2 text-base text-white outline-none focus:border-[#ffbe3d]"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-300">
                {t('displayNameLabel')}
              </label>
              <input
                type="text"
                maxLength={20}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-black/45 px-3.5 py-2 text-base text-white outline-none focus:border-[#ffbe3d]"
              />
            </div>
            <div className="grid grid-cols-4 gap-2">
              {AVATARS.map((av) => (
                <button
                  key={av}
                  type="button"
                  onClick={() => setAvatar(av)}
                  className={`flex items-center justify-center rounded-xl p-1 ${
                    avatar === av ? 'ring-2 ring-[#ffbe3d] bg-[#ffbe3d]/20' : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  <AvatarPortrait avatar={av} size="xs" />
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] py-2.5 font-display text-base font-black text-[#0b0d12] transition-opacity hover:opacity-95 disabled:opacity-50"
            >
              {t('registerBtn')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
