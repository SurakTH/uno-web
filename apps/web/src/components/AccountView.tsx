import React, { useEffect, useRef, useState } from 'react';
import { Award, Camera, Check, ChevronDown, Eye, History, KeyRound, Lock, LogOut, Palette, ShieldCheck, Sparkles, Trash2, UserCheck } from 'lucide-react';
import {
  AVATAR_FRAME_UNLOCK_LEVEL,
  CARD_BACK_UNLOCK_LEVEL,
  computeLevelInfo,
  isCardBackUnlocked,
  isFrameUnlocked,
} from '@uno/shared';
import type { AuthUser, AvatarFrameId, CardBackSkin, MatchHistoryEntry } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { authApi } from '../lib/api.ts';
import { compressAvatarFile, isCustomAvatar } from '../lib/avatarImage.ts';
import { usePreferences, type ArenaTheme } from '../lib/preferences.tsx';
import { ACHIEVEMENTS_LIST } from './achievementsMeta.ts';
import { AvatarPortrait } from './AvatarPortrait.tsx';
import { UnoCard } from './UnoCard.tsx';

const AVATARS = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐙', '🦄', '👾'];
const CARD_BACK_SKINS: Array<{ id: CardBackSkin; labelKey: string }> = [
  { id: 'classic', labelKey: 'skinClassic' },
  { id: 'gold', labelKey: 'skinGold' },
  { id: 'cyber', labelKey: 'skinCyber' },
  { id: 'sakura', labelKey: 'skinSakura' },
  { id: 'galaxy', labelKey: 'skinGalaxy' },
  { id: 'prism', labelKey: 'back_prism' },
  { id: 'obsidian', labelKey: 'back_obsidian' },
];
const AVATAR_FRAMES: AvatarFrameId[] = ['none', 'emerald', 'gold', 'neon', 'flame', 'cosmic'];
const ARENA_THEMES: Array<{ id: ArenaTheme; labelKey: string }> = [
  { id: 'neon', labelKey: 'themeNeon' },
  { id: 'emerald', labelKey: 'themeEmerald' },
  { id: 'midnight', labelKey: 'themeMidnight' },
];

interface AccountViewProps {
  user: AuthUser | null;
  allowAvatarUpload?: boolean;
  allowGuestPlay?: boolean;
  allowRegistration?: boolean;
  onUpdateProfile: (payload: {
    displayName?: string;
    avatar?: string;
    avatarFrame?: AvatarFrameId;
    cardBack?: CardBackSkin;
  }) => Promise<unknown>;
  onLogin: (username: string, password: string) => Promise<unknown>;
  onRegister: (payload: {
    username: string;
    password: string;
    displayName?: string;
    avatar?: string;
    cardBack?: CardBackSkin;
  }) => Promise<unknown>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onDeleteAccount: (password: string) => Promise<void>;
  onLogout: () => Promise<void>;
}

export function AccountView({
  user,
  allowAvatarUpload = true,
  allowGuestPlay = true,
  allowRegistration = true,
  onUpdateProfile,
  onLogin,
  onRegister,
  onChangePassword,
  onDeleteAccount,
  onLogout,
}: AccountViewProps) {
  const { t } = useI18n();
  const { arenaTheme, setArenaTheme, colorblindMode, setColorblindMode } = usePreferences();

  const [section, setSection] = useState<'customize' | 'achievements' | 'history' | 'security'>('customize');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  useEffect(() => {
    if (!allowRegistration && authMode === 'register') {
      setAuthMode('login');
    }
  }, [allowRegistration, authMode]);

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [avatar, setAvatar] = useState(user?.avatar ?? '🦊');
  const [avatarFrame, setAvatarFrame] = useState<AvatarFrameId>(user?.avatarFrame ?? 'none');
  const [cardBack, setCardBack] = useState<CardBackSkin>(user?.cardBack ?? 'classic');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [history, setHistory] = useState<MatchHistoryEntry[]>([]);
  const [expandedHistId, setExpandedHistId] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSuccess, setPwSuccess] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (section === 'history' && user && !user.isGuest) {
      setLoadingHistory(true);
      void authApi
        .history()
        .then((res) => {
          if (!cancelled) setHistory(res.history);
        })
        .catch(() => undefined)
        .finally(() => {
          if (!cancelled) setLoadingHistory(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [section, user]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await compressAvatarFile(file);
      setAvatar(dataUrl);
    } catch (err) {
      setError(mapError((err as Error).message));
    }
  };

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName);
      setAvatar(user.avatar);
      setAvatarFrame(user.avatarFrame ?? 'none');
      setCardBack(user.cardBack ?? 'classic');
    } else {
      setDisplayName('');
      setAvatar('🦊');
      setAvatarFrame('none');
      setCardBack('classic');
      setHistory([]);
    }
  }, [user]);

  const levelInfo = computeLevelInfo(user?.stats?.xp ?? 0);
  const myLevel = user && !user.isGuest ? levelInfo.level : 1;
  const dailyQuests = user?.stats?.dailyQuests ?? [];

  const mapError = (msg: string) => {
    if (msg === 'USERNAME_INVALID') return t('errUsernameInvalid');
    if (msg === 'PASSWORD_INVALID') return t('errPasswordInvalid');
    if (msg === 'USERNAME_TAKEN') return t('errUsernameTaken');
    if (msg === 'INVALID_CREDENTIALS') return t('errInvalidCreds');
    if (msg === 'ACCOUNT_REQUIRED_FOR_AVATAR') return t('errAccountForAvatar');
    if (msg === 'AVATAR_UPLOAD_DISABLED') return t('avatarUploadDisabledNotice');
    if (msg === 'AVATAR_INVALID' || msg === 'AVATAR_TOO_LARGE') return t('errAvatarInvalid');
    if (msg === 'COSMETIC_LOCKED') return t('COSMETIC_LOCKED');
    if (msg === 'REGISTRATION_DISABLED') return t('REGISTRATION_DISABLED');
    if (msg === 'RATE_LIMITED') return t('rateLimitedMsg');
    return t(msg);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onUpdateProfile({
        displayName: displayName.trim() || user?.displayName,
        avatar,
        avatarFrame,
        cardBack,
      });
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
    } catch (err) {
      setError(mapError((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (authMode === 'login') {
        await onLogin(username, password);
      } else {
        await onRegister({
          username,
          password,
          displayName: displayName.trim() || username,
          avatar,
          cardBack,
        });
      }
      setUsername('');
      setPassword('');
      setSection('customize');
    } catch (err) {
      setError(mapError((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPwSuccess(false);
    if (newPassword !== confirmPassword) {
      setError(t('errPasswordMismatch'));
      return;
    }
    setBusy(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess(true);
      setTimeout(() => setPwSuccess(false), 3000);
    } catch (err) {
      setError(mapError((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onDeleteAccount(deletePassword);
      setDeletePassword('');
      setDeleteOpen(false);
      setSection('customize');
    } catch (err) {
      setError(mapError((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const unlockedSet = new Set(user?.stats?.achievements ?? []);
  const winRate =
    user?.stats && user.stats.gamesPlayed > 0
      ? Math.round((user.stats.gamesWon / user.stats.gamesPlayed) * 100)
      : 0;

  if (!user) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        {!allowGuestPlay && (
          <div className="rounded-2xl border-2 border-[#ffbe3d]/60 bg-[#ffbe3d]/12 p-4 text-center shadow-lg">
            <div className="font-display text-base font-black text-[#ffbe3d]">
              🔒 {t('guestDisabledBannerTitle')}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-200">
              {t('guestDisabledBannerDesc')}
            </p>
          </div>
        )}

        <div className="rounded-3xl border-2 border-white/25 bg-[#10131e]/92 p-5 shadow-2xl backdrop-blur-xl sm:p-6">
          {!allowRegistration && (
            <div className="mb-4 rounded-xl border border-amber-400/40 bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-100">
              <div className="font-bold text-amber-300">🔒 {t('registrationDisabledNotice')}</div>
              <div className="mt-0.5 text-amber-100/85">{t('registrationDisabledSub')}</div>
            </div>
          )}

          {allowRegistration ? (
            <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-white/15 bg-black/45 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setError(null);
                }}
                className={`rounded-lg py-2 ${
                  authMode === 'login' ? 'bg-[#28d4f0] text-[#0b0d12]' : 'text-slate-300'
                }`}
              >
                {t('authTabLogin')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setError(null);
                }}
                className={`rounded-lg py-2 ${
                  authMode === 'register' ? 'bg-[#ffbe3d] text-[#0b0d12]' : 'text-slate-300'
                }`}
              >
                {t('authTabRegister')}
              </button>
            </div>
          ) : (
            <div className="mb-4 font-display text-base font-black text-white">
              {t('authTabLogin')}
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl border border-red-400/50 bg-red-500/20 px-3.5 py-2.5 text-sm font-semibold text-red-200">
              {error}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-300">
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
              <label className="mb-1 block text-sm font-semibold text-slate-300">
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
            {authMode === 'register' && (
              <>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-300">
                    {t('displayNameLabel')}
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-black/45 px-3.5 py-2.5 text-base text-white outline-none focus:border-[#ffbe3d]"
                  />
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {AVATARS.map((av) => (
                    <button
                      key={av}
                      type="button"
                      onClick={() => setAvatar(av)}
                      className={`flex items-center justify-center rounded-xl p-1 ${
                        avatar === av ? 'bg-[#ffbe3d]/20 ring-2 ring-[#ffbe3d]' : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      <AvatarPortrait avatar={av} size="xs" />
                    </button>
                  ))}
                </div>
              </>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-2xl border-2 border-white bg-gradient-to-r from-[#28d4f0] to-[#0284c7] py-3 font-display text-base font-black text-white shadow-lg transition-transform hover:scale-[1.01] disabled:opacity-50"
            >
              {authMode === 'login' ? t('loginBtn') : t('registerBtn')}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left Profile Summary Card */}
      <aside className="flex flex-col justify-between rounded-3xl border-2 border-white/25 bg-[#10131e]/88 p-6 shadow-2xl backdrop-blur-xl lg:col-span-4">
        <div>
          <div className="flex flex-col items-center text-center">
            <AvatarPortrait
              avatar={avatar}
              frame={avatarFrame}
              size="lg"
              className={avatarFrame === 'none' ? 'ring-4 ring-[#ffbe3d]/60' : ''}
            />
            <h2 className="mt-3 font-display text-2xl font-black text-white">
              {user?.displayName ?? '...'}
            </h2>
            {user?.isGuest ? (
              <span className="mt-1 rounded-full border border-white/20 bg-white/10 px-3 py-0.5 text-xs font-bold text-slate-200">
                {t('guestBadge')}
              </span>
            ) : (
              <span className="mt-1 flex items-center gap-1 rounded-full border border-[#28d4f0]/40 bg-[#28d4f0]/15 px-3 py-0.5 text-xs font-bold text-[#28d4f0]">
                <UserCheck className="h-3.5 w-3.5" />@{user?.username}
              </span>
            )}
          </div>

          {/* 4-KPI Stat Grid */}
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center">
              <div className="font-display text-xl font-black text-white tabular-nums">
                {user?.stats?.gamesPlayed ?? 0}
              </div>
              <div className="text-xs text-slate-300">{t('statGames')}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center">
              <div className="font-display text-xl font-black text-[#ffbe3d] tabular-nums">
                {user?.stats?.gamesWon ?? 0}
              </div>
              <div className="text-xs text-slate-300">{t('statWins')}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center">
              <div className="font-display text-xl font-black text-[#28d4f0] tabular-nums">
                {winRate}%
              </div>
              <div className="text-xs text-slate-300">{t('statWinRate')}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center">
              <div className="font-display text-xl font-black text-emerald-300 tabular-nums">
                {user?.stats?.bestStreak ?? 0}
              </div>
              <div className="text-xs text-slate-300">{t('statStreak')}</div>
            </div>
          </div>

          {user && !user.isGuest && (
            <div className="mt-4 rounded-2xl border border-white/10 bg-black/35 p-3">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-[#ffbe3d]">
                  {t('xpLevelLabel', { level: levelInfo.level })} • {t(levelInfo.rankKey)}
                </span>
                <span className="tabular-nums text-slate-300">{levelInfo.totalXp} XP</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#ffbe3d] to-[#28d4f0] transition-all duration-300"
                  style={{ width: `${levelInfo.progressPct}%` }}
                />
              </div>
              {levelInfo.nextLevelXp > 0 && (
                <div className="mt-1 text-right text-[10px] text-slate-400 tabular-nums">
                  {t('xpToNext', { xp: levelInfo.nextLevelXp - levelInfo.currentXp })}
                </div>
              )}

              {dailyQuests.length > 0 && (
                <div className="mt-3 border-t border-white/10 pt-2.5">
                  <div className="mb-1.5 text-[11px] font-black text-[#28d4f0]">
                    {t('dailyQuestsTitle')}
                  </div>
                  <div className="space-y-1.5">
                    {dailyQuests.map((q) => (
                      <div
                        key={q.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold text-white">
                            {t(`quest_${q.id}`)}
                          </div>
                          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className={`h-full ${q.completed ? 'bg-emerald-400' : 'bg-[#ffbe3d]'}`}
                              style={{
                                width: `${Math.min(100, Math.round((q.progress / q.target) * 100))}%`,
                              }}
                            />
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                            q.completed
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-white/10 text-[#ffbe3d]'
                          }`}
                        >
                          {q.completed ? t('questDoneBadge') : `${q.progress}/${q.target}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {user?.isGuest && (
            <div className="mt-4 rounded-2xl border border-[#ffbe3d]/40 bg-[#ffbe3d]/10 p-3 text-center text-xs font-medium text-[#ffbe3d]">
              {t('guestStatsHint')}
              <button
                type="button"
                onClick={() => {
                  setAuthMode(allowRegistration ? 'register' : 'login');
                  setSection('security');
                }}
                className="mt-2 block w-full rounded-xl bg-[#ffbe3d] py-1.5 font-display font-black text-[#0b0d12]"
              >
                {allowRegistration ? t('authTabRegister') : t('authTabLogin')}
              </button>
            </div>
          )}
        </div>

        {user && !user.isGuest && (
          <button
            type="button"
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await onLogout();
              } catch (err) {
                setError(mapError((err as Error).message));
              } finally {
                setBusy(false);
              }
            }}
            disabled={busy}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/5 py-2.5 text-sm font-bold text-slate-200 transition-colors hover:border-red-400 hover:bg-red-500/15 hover:text-red-200"
          >
            <LogOut className="h-4 w-4" />
            <span>{t('logoutBtn')}</span>
          </button>
        )}
      </aside>

      {/* Right Tabbed Workspace */}
      <section className="rounded-3xl border-2 border-white/25 bg-[#10131e]/88 p-5 shadow-2xl backdrop-blur-xl sm:p-6 lg:col-span-8">
        <div className="mb-5 grid grid-cols-4 gap-1 rounded-2xl border border-white/15 bg-black/45 p-1 text-xs font-bold sm:text-sm">
          <button
            type="button"
            onClick={() => {
              setSection('customize');
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 transition-colors ${
              section === 'customize'
                ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="truncate">{t('accTabCustomize')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSection('achievements');
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 transition-colors ${
              section === 'achievements'
                ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Award className="h-3.5 w-3.5" />
            <span className="truncate">
              {t('accTabAchievements')} ({unlockedSet.size}/{ACHIEVEMENTS_LIST.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSection('history');
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 transition-colors ${
              section === 'history'
                ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span className="truncate">{t('accTabHistory')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSection('security');
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 transition-colors ${
              section === 'security'
                ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span className="truncate">{t('accTabSecurity')}</span>
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-400/50 bg-red-500/20 px-3.5 py-2.5 text-sm font-semibold text-red-200">
            {error}
          </div>
        )}

        {section === 'customize' && (
          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-300">
                {t('displayNameLabel')}
              </label>
              <input
                type="text"
                maxLength={20}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-2xl border border-white/20 bg-black/45 px-4 py-2.5 text-base font-semibold text-white outline-none focus:border-[#ffbe3d]"
              />
            </div>

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-semibold text-slate-300">
                  {t('avatarLabel')}
                </label>

                {user && !user.isGuest ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {allowAvatarUpload ? (
                      <>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handlePhotoSelect}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="flex items-center gap-1.5 rounded-xl border border-[#28d4f0]/60 bg-[#28d4f0]/15 px-3 py-1 text-xs font-bold text-[#28d4f0] hover:bg-[#28d4f0]/25"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          <span>{t('uploadPhotoBtn')}</span>
                        </button>
                      </>
                    ) : (
                      <span className="flex items-center gap-1 rounded-xl border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-200">
                        <Lock className="h-3 w-3" />
                        <span>{t('avatarUploadDisabledNotice')}</span>
                      </span>
                    )}
                    {isCustomAvatar(avatar) && (
                      <button
                        type="button"
                        onClick={() => setAvatar('🦊')}
                        className="flex items-center gap-1 rounded-xl border border-red-400/40 bg-red-500/15 px-2.5 py-1 text-xs font-bold text-red-200 hover:bg-red-500/25"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{t('resetAvatarBtn')}</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setSection('security');
                    }}
                    className="flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-bold text-[#ffbe3d] hover:border-[#ffbe3d]"
                  >
                    <Lock className="h-3 w-3" />
                    <span>{t('loginToUploadPhoto')}</span>
                  </button>
                )}
              </div>

              {isCustomAvatar(avatar) && (
                <div className="mb-3 flex items-center gap-3 rounded-2xl border border-[#ffbe3d]/50 bg-[#ffbe3d]/10 p-2.5">
                  <AvatarPortrait avatar={avatar} size="sm" />
                  <span className="text-xs font-bold text-[#ffbe3d]">{t('customPhotoActive')}</span>
                </div>
              )}

              <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-8">
                {AVATARS.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => setAvatar(av)}
                    className={`flex items-center justify-center rounded-2xl p-1.5 transition-transform ${
                      avatar === av
                        ? 'scale-105 bg-[#ffbe3d]/20 ring-2 ring-[#ffbe3d]'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    <AvatarPortrait avatar={av} size="sm" />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-300">
                {t('avatarFrameLabel')}
              </label>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {AVATAR_FRAMES.map((fr) => {
                  const unlocked = isFrameUnlocked(fr, myLevel);
                  const reqLv = AVATAR_FRAME_UNLOCK_LEVEL[fr];
                  return (
                    <button
                      key={fr}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => setAvatarFrame(fr)}
                      className={`flex flex-col items-center gap-1 rounded-2xl p-2 transition-transform ${
                        avatarFrame === fr
                          ? 'scale-105 bg-[#ffbe3d]/20 ring-2 ring-[#ffbe3d]'
                          : unlocked
                            ? 'bg-white/5 opacity-85 hover:opacity-100'
                            : 'cursor-not-allowed bg-black/35 opacity-45'
                      }`}
                    >
                      <AvatarPortrait avatar={avatar} frame={fr} size="sm" />
                      <span className="text-[10px] font-bold text-slate-200">
                        {unlocked ? t(`frame_${fr}`) : `🔒 ${t('unlockAtLv', { lv: reqLv })}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-300">
                {t('cardBackLabel')}
              </label>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                {CARD_BACK_SKINS.map((s) => {
                  const unlocked = isCardBackUnlocked(s.id, myLevel);
                  const reqLv = CARD_BACK_UNLOCK_LEVEL[s.id];
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => setCardBack(s.id)}
                      className={`flex flex-col items-center gap-1 rounded-2xl p-2 transition-transform ${
                        cardBack === s.id
                          ? 'scale-105 bg-[#ffbe3d]/20 ring-2 ring-[#ffbe3d]'
                          : unlocked
                            ? 'bg-white/5 opacity-80 hover:opacity-100'
                            : 'cursor-not-allowed bg-black/35 opacity-45'
                      }`}
                    >
                      <UnoCard faceDown cardBack={s.id} size="xs" />
                      <span className="text-[10px] font-bold text-slate-200">
                        {unlocked ? t(s.labelKey) : `🔒 ${t('unlockAtLv', { lv: reqLv })}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Palette className="h-3.5 w-3.5 text-[#ffbe3d]" />
                  <span>{t('arenaThemeLabel')}</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {ARENA_THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setArenaTheme(th.id)}
                      className={`rounded-xl py-2 text-xs font-bold transition-colors ${
                        arenaTheme === th.id
                          ? 'bg-[#28d4f0] text-[#0b0d12]'
                          : 'bg-white/10 text-slate-200 hover:bg-white/15'
                      }`}
                    >
                      {t(th.labelKey)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-white/15 bg-white/5 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-emerald-400" />
                  <div>
                    <div className="text-xs font-bold text-white">{t('colorblindLabel')}</div>
                    <div className="text-[11px] text-slate-400">{t('colorblindDesc')}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setColorblindMode(!colorblindMode)}
                  className={`rounded-lg px-3 py-1 text-xs font-black ${
                    colorblindMode ? 'bg-emerald-400 text-[#0b0d12]' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {colorblindMode ? t('ruleOn') : t('ruleOff')}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] py-3 font-display text-base font-black text-[#0b0d12] shadow-lg transition-transform hover:scale-[1.01] disabled:opacity-50"
            >
              {savedToast ? (
                <>
                  <Check className="h-5 w-5" />
                  <span>{t('savedBtn')}</span>
                </>
              ) : (
                <span>{user && !user.isGuest ? t('saveProfileBtn') : t('saveGuestBtn')}</span>
              )}
            </button>
          </form>
        )}

        {section === 'achievements' && (
          <div className="grid gap-3 sm:grid-cols-2">
            {ACHIEVEMENTS_LIST.map((ach) => {
              const unlocked = unlockedSet.has(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`flex items-start gap-3 rounded-2xl border p-3.5 transition-colors ${
                    unlocked
                      ? 'border-[#ffbe3d]/60 bg-[#ffbe3d]/12'
                      : 'border-white/10 bg-white/5 opacity-60'
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black/45 text-2xl">
                    {unlocked ? ach.icon : <Lock className="h-5 w-5 text-slate-400" />}
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-sm font-black text-white">
                      {t(ach.titleKey)}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-300">{t(ach.descKey)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {section === 'history' && (
          <div>
            {user?.isGuest ? (
              <div className="rounded-2xl border border-white/10 bg-black/30 py-10 text-center text-sm text-slate-300">
                {t('guestStatsHint')}
              </div>
            ) : loadingHistory ? (
              <div className="py-10 text-center text-sm text-slate-400">...</div>
            ) : history.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-black/30 py-10 text-center text-sm text-slate-400">
                {t('noHistoryYet')}
              </div>
            ) : (
              <div className="space-y-2.5">
                {history.map((h) => {
                  const hasTimeline = Boolean(h.timelineSummary && h.timelineSummary.length > 0);
                  const isExpanded = expandedHistId === h.id;
                  return (
                    <div
                      key={h.id}
                      className={`rounded-2xl border px-4 py-3 ${
                        h.won
                          ? 'border-emerald-400/40 bg-emerald-500/10'
                          : 'border-white/10 bg-white/5'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-md px-2 py-0.5 text-xs font-black ${
                                h.won
                                  ? 'bg-emerald-400 text-[#0b0d12]'
                                  : 'bg-white/15 text-slate-300'
                              }`}
                            >
                              {h.won ? t('historyWin') : t('historyLoss')}
                            </span>
                            <span className="text-xs font-bold text-white">
                              {h.mode === 'team2v2' ? '2v2' : 'FFA'}
                            </span>
                            {h.seriesLabel && (
                              <span className="rounded bg-[#ffbe3d]/20 px-1.5 py-0.5 text-[10px] font-black text-[#ffbe3d]">
                                {h.seriesLabel}
                              </span>
                            )}
                            {h.flipMode && (
                              <span className="rounded bg-pink-500/25 px-1.5 py-0.5 text-[10px] font-black text-pink-200">
                                Flip!
                              </span>
                            )}
                            {h.noMercy && (
                              <span className="rounded bg-red-500/25 px-1.5 py-0.5 text-[10px] font-black text-red-200">
                                No Mercy
                              </span>
                            )}
                            {h.chaos && (
                              <span className="rounded bg-purple-500/25 px-1.5 py-0.5 text-[10px] font-black text-purple-200">
                                Chaos
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-xs text-slate-300">
                            {t('historyWinner', { name: h.winnerName })} •{' '}
                            {new Date(h.timestamp).toLocaleString()}
                            {h.durationSec && h.totalTurns
                              ? ` • ${t('historyDurationTurns', { sec: h.durationSec, turns: h.totalTurns })}`
                              : ''}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {h.won && h.points > 0 && (
                            <span className="rounded-lg bg-[#ffbe3d]/20 px-2.5 py-1 font-display text-xs font-black text-[#ffbe3d] tabular-nums">
                              +{h.points}
                            </span>
                          )}
                          {hasTimeline && (
                            <button
                              type="button"
                              onClick={() => setExpandedHistId(isExpanded ? null : h.id)}
                              className="rounded-lg border border-white/15 bg-black/35 p-1.5 text-slate-300 hover:text-white"
                              aria-label="Toggle timeline"
                            >
                              <ChevronDown className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                            </button>
                          )}
                        </div>
                      </div>
                      {isExpanded && h.timelineSummary && (
                        <div className="mt-2.5 space-y-1 border-t border-white/10 pt-2 text-[11px] text-slate-200">
                          {h.timelineSummary.map((ev) => (
                            <div key={ev.id} className="flex items-start gap-2">
                              <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-black text-[#28d4f0] tabular-nums">
                                #{ev.turn}
                              </span>
                              <span>{t(`log_${ev.key}`, ev.params)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {section === 'security' && (
          <div className="space-y-4">
            {user && !user.isGuest ? (
              <>
                <div className="rounded-2xl border border-[#28d4f0]/40 bg-[#28d4f0]/10 p-4 text-sm text-cyan-100">
                  <div className="font-bold text-white">{t('signedInAs', { name: user.username ?? '' })}</div>
                  <div className="mt-1 text-xs text-slate-200">{t('authHint')}</div>
                </div>

                {/* Change Password */}
                <form onSubmit={handleChangePasswordSubmit} className="space-y-3 rounded-2xl border border-white/15 bg-black/35 p-4">
                  <div className="flex items-center gap-2 font-display text-sm font-black text-white">
                    <KeyRound className="h-4 w-4 text-[#ffbe3d]" />
                    <span>{t('changePasswordTitle')}</span>
                  </div>
                  {pwSuccess && (
                    <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200">
                      {t('passwordChangedMsg')}
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      {t('currentPasswordLabel')}
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full rounded-xl border border-white/20 bg-black/45 px-3.5 py-2.5 text-base text-white outline-none focus:border-[#ffbe3d] sm:text-sm"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        {t('newPasswordLabel')}
                      </label>
                      <input
                        type="password"
                        required
                        minLength={4}
                        maxLength={64}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full rounded-xl border border-white/20 bg-black/45 px-3.5 py-2.5 text-base text-white outline-none focus:border-[#ffbe3d] sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        {t('confirmPasswordLabel')}
                      </label>
                      <input
                        type="password"
                        required
                        minLength={4}
                        maxLength={64}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full rounded-xl border border-white/20 bg-black/45 px-3.5 py-2.5 text-base text-white outline-none focus:border-[#ffbe3d] sm:text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl border border-white/30 bg-gradient-to-r from-[#28d4f0] to-[#0284c7] py-2.5 font-display text-sm font-black text-white shadow transition-opacity hover:opacity-95 disabled:opacity-50"
                  >
                    {t('changePasswordBtn')}
                  </button>
                </form>

                {/* Danger Zone: Delete Account */}
                <div className="rounded-2xl border border-red-500/35 bg-red-950/20 p-4">
                  <div className="font-display text-sm font-black text-red-300">{t('deleteAccountTitle')}</div>
                  <p className="mt-1 text-xs text-slate-300">{t('deleteAccountDesc')}</p>
                  {!deleteOpen ? (
                    <button
                      type="button"
                      onClick={() => setDeleteOpen(true)}
                      className="mt-3 rounded-xl border border-red-400/50 bg-red-500/15 px-4 py-2 text-xs font-black text-red-200 hover:bg-red-500/25"
                    >
                      {t('deleteAccountBtn')}
                    </button>
                  ) : (
                    <form onSubmit={handleDeleteAccountSubmit} className="mt-3 space-y-2.5">
                      <input
                        type="password"
                        required
                        placeholder={t('currentPasswordLabel')}
                        value={deletePassword}
                        onChange={(e) => setDeletePassword(e.target.value)}
                        className="w-full rounded-xl border border-red-400/40 bg-black/50 px-3.5 py-2.5 text-base text-white outline-none focus:border-red-400 sm:text-sm"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={busy}
                          className="flex-1 rounded-xl bg-red-600 py-2.5 text-xs font-black text-white hover:bg-red-500 disabled:opacity-50"
                        >
                          {t('deleteAccountConfirmBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteOpen(false);
                            setDeletePassword('');
                          }}
                          className="rounded-xl border border-white/20 px-4 py-2.5 text-xs font-bold text-slate-200"
                        >
                          {t('cancelBtn')}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </>
            ) : (
              <>
                {!allowRegistration && (
                  <div className="rounded-xl border border-amber-400/40 bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-100">
                    <div className="font-bold text-amber-300">🔒 {t('registrationDisabledNotice')}</div>
                    <div className="mt-0.5 text-amber-100/85">{t('registrationDisabledSub')}</div>
                  </div>
                )}

                {allowRegistration ? (
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/15 bg-black/45 p-1 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('login');
                        setError(null);
                      }}
                      className={`rounded-lg py-2 ${
                        authMode === 'login' ? 'bg-[#28d4f0] text-[#0b0d12]' : 'text-slate-300'
                      }`}
                    >
                      {t('authTabLogin')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('register');
                        setError(null);
                      }}
                      className={`rounded-lg py-2 ${
                        authMode === 'register' ? 'bg-[#28d4f0] text-[#0b0d12]' : 'text-slate-300'
                      }`}
                    >
                      {t('authTabRegister')}
                    </button>
                  </div>
                ) : (
                  <div className="font-display text-sm font-black text-white">
                    {t('authTabLogin')}
                  </div>
                )}

                <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                  <div>
                    <label className="mb-1 block text-sm font-semibold text-slate-300">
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
                    <label className="mb-1 block text-sm font-semibold text-slate-300">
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
                    className="w-full rounded-2xl border-2 border-white bg-gradient-to-r from-[#28d4f0] to-[#0284c7] py-3 font-display text-base font-black text-white shadow-lg transition-transform hover:scale-[1.01] disabled:opacity-50"
                  >
                    {authMode === 'login' ? t('loginBtn') : t('registerBtn')}
                  </button>
                </form>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
