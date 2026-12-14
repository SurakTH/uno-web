import React, { useEffect, useRef, useState } from 'react';
import { Camera, Lock, Trash2, UserCheck, X } from 'lucide-react';
import {
  AVATAR_FRAME_UNLOCK_LEVEL,
  CARD_BACK_UNLOCK_LEVEL,
  computeLevelInfo,
  isCardBackUnlocked,
  isFrameUnlocked,
} from '@uno/shared';
import type { AuthUser, AvatarFrameId, CardBackSkin } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { compressAvatarFile, isCustomAvatar } from '../lib/avatarImage.ts';
import { ACHIEVEMENTS_LIST } from './achievementsMeta.ts';
import { AvatarPortrait } from './AvatarPortrait.tsx';
import { UnoCard } from './UnoCard.tsx';

const AVATARS = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐙', '🦄', '👾'];
const AVATAR_FRAMES: AvatarFrameId[] = ['none', 'emerald', 'gold', 'neon', 'flame', 'cosmic'];
const CARD_BACK_SKINS: Array<{ id: CardBackSkin; labelKey: string }> = [
  { id: 'classic', labelKey: 'skinClassic' },
  { id: 'gold', labelKey: 'skinGold' },
  { id: 'cyber', labelKey: 'skinCyber' },
  { id: 'sakura', labelKey: 'skinSakura' },
  { id: 'galaxy', labelKey: 'skinGalaxy' },
  { id: 'prism', labelKey: 'back_prism' },
  { id: 'obsidian', labelKey: 'back_obsidian' },
];

interface AuthModalProps {
  open: boolean;
  user: AuthUser | null;
  allowAvatarUpload?: boolean;
  allowRegistration?: boolean;
  onClose: () => void;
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
  onLogout: () => Promise<void>;
}

export function AuthModal({
  open,
  user,
  allowAvatarUpload = true,
  allowRegistration = true,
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
  const [avatarFrame, setAvatarFrame] = useState<AvatarFrameId>(user?.avatarFrame ?? 'none');
  const [cardBack, setCardBack] = useState<CardBackSkin>(user?.cardBack ?? 'classic');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isMember = Boolean(user && !user.isGuest);
  const levelInfo = computeLevelInfo(user?.stats?.xp ?? 0);
  const myLevel = isMember ? levelInfo.level : 1;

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
      if (!user.isGuest) {
        setTab('profile');
      }
    }
  }, [user]);

  useEffect(() => {
    if (!allowRegistration && tab === 'register') {
      setTab('login');
    }
  }, [allowRegistration, tab]);

  if (!open) return null;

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

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onUpdateProfile({
        displayName: displayName.trim() || user?.displayName,
        avatar,
        avatarFrame: isMember ? avatarFrame : undefined,
        cardBack,
      });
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
      await onRegister({
        username,
        password,
        displayName: displayName.trim() || username,
        avatar,
        cardBack,
      });
      onClose();
    } catch (err) {
      setError(mapError((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const winRate =
    user?.stats && user.stats.gamesPlayed > 0
      ? Math.round((user.stats.gamesWon / user.stats.gamesPlayed) * 100)
      : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border-2 border-white/30 bg-[#10131e]/95 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="font-display text-xl font-black text-white">{t('accountBtn')}</h2>
            {isMember && user?.username && (
              <span className="flex items-center gap-1 rounded-full border border-[#28d4f0]/40 bg-[#28d4f0]/15 px-2.5 py-0.5 text-xs font-bold text-[#28d4f0]">
                <UserCheck className="h-3 w-3" />@{user.username}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Persistent Stats Strip for Registered Users */}
        {isMember && user?.stats && (
          <div className="mb-4 space-y-2">
            <div className="rounded-2xl border border-white/15 bg-black/35 px-3 py-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-[#ffbe3d]">
                  {t('xpLevelLabel', { level: levelInfo.level })} • {t(levelInfo.rankKey)}
                </span>
                <span className="tabular-nums text-slate-300">{levelInfo.totalXp} XP</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#ffbe3d] to-[#28d4f0]"
                  style={{ width: `${levelInfo.progressPct}%` }}
                />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-[#ffbe3d]/40 bg-[#ffbe3d]/10 p-2.5 text-center">
              <div>
                <div className="font-display text-base font-black text-white tabular-nums">
                  {user.stats.gamesPlayed}
                </div>
                <div className="text-[10px] text-slate-300">{t('statGames')}</div>
              </div>
              <div>
                <div className="font-display text-base font-black text-[#ffbe3d] tabular-nums">
                  {user.stats.gamesWon}
                </div>
                <div className="text-[10px] text-slate-300">{t('statWins')}</div>
              </div>
              <div>
                <div className="font-display text-base font-black text-[#28d4f0] tabular-nums">
                  {winRate}%
                </div>
                <div className="text-[10px] text-slate-300">{t('statWinRate')}</div>
              </div>
              <div>
                <div className="font-display text-base font-black text-emerald-300 tabular-nums">
                  {user.stats.bestStreak}
                </div>
                <div className="text-[10px] text-slate-300">{t('statStreak')}</div>
              </div>
            </div>

            {user.stats.achievements && user.stats.achievements.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                {ACHIEVEMENTS_LIST.filter((a) => user.stats?.achievements?.includes(a.id)).map(
                  (a) => (
                    <span
                      key={a.id}
                      title={t(a.titleKey)}
                      className="rounded-lg bg-[#ffbe3d]/15 px-2 py-0.5 text-xs font-bold text-[#ffbe3d]"
                    >
                      {a.icon} {t(a.titleKey)}
                    </span>
                  ),
                )}
              </div>
            )}
          </div>
        )}

        {/* Tabs — only shown for Guests so logged-in members never see Guest/Login tabs */}
        {!isMember && (
          <div
            className={`mb-5 grid ${
              allowRegistration ? 'grid-cols-3' : 'grid-cols-2'
            } rounded-xl border border-white/15 bg-black/45 p-1 text-sm font-bold`}
          >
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
            {allowRegistration && (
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
            )}
          </div>
        )}

        {!isMember && !allowRegistration && (
          <div className="mb-4 rounded-xl border border-amber-400/40 bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-100">
            <div className="font-bold text-amber-300">🔒 {t('registrationDisabledNotice')}</div>
            <div className="mt-0.5 text-amber-100/85">{t('registrationDisabledSub')}</div>
          </div>
        )}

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
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-semibold text-slate-300">
                  {t('avatarLabel')}
                </label>
                {user && !user.isGuest ? (
                  <div className="flex flex-wrap items-center gap-1.5">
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
                          className="flex items-center gap-1 rounded-lg border border-[#28d4f0]/60 bg-[#28d4f0]/15 px-2.5 py-1 text-[11px] font-bold text-[#28d4f0]"
                        >
                          <Camera className="h-3 w-3" />
                          <span>{t('uploadPhotoBtn')}</span>
                        </button>
                      </>
                    ) : (
                      <span className="flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                        <Lock className="h-3 w-3" />
                        <span>{t('avatarUploadDisabledNotice')}</span>
                      </span>
                    )}
                    {isCustomAvatar(avatar) && (
                      <button
                        type="button"
                        onClick={() => setAvatar('🦊')}
                        className="flex items-center gap-1 rounded-lg border border-red-400/40 bg-red-500/15 px-2 py-1 text-[11px] font-bold text-red-200"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTab('login')}
                    className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] font-bold text-[#ffbe3d]"
                  >
                    <Lock className="h-3 w-3" />
                    <span>{t('loginToUploadPhoto')}</span>
                  </button>
                )}
              </div>
              {isCustomAvatar(avatar) && (
                <div className="mb-2 flex items-center gap-2 rounded-xl border border-[#ffbe3d]/50 bg-[#ffbe3d]/10 p-2">
                  <AvatarPortrait avatar={avatar} size="xs" />
                  <span className="text-xs font-bold text-[#ffbe3d]">{t('customPhotoActive')}</span>
                </div>
              )}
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

            {isMember && (
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-300">
                  {t('avatarFrameLabel')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {AVATAR_FRAMES.map((fr) => {
                    const unlocked = isFrameUnlocked(fr, myLevel);
                    const reqLv = AVATAR_FRAME_UNLOCK_LEVEL[fr];
                    return (
                      <button
                        key={fr}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => setAvatarFrame(fr)}
                        className={`flex flex-col items-center gap-1 rounded-xl p-1.5 transition-transform ${
                          avatarFrame === fr
                            ? 'scale-105 bg-[#ffbe3d]/20 ring-2 ring-[#ffbe3d]'
                            : unlocked
                              ? 'bg-white/5 opacity-85 hover:opacity-100'
                              : 'cursor-not-allowed bg-black/35 opacity-45'
                        }`}
                      >
                        <AvatarPortrait avatar={avatar} frame={fr} size="xs" />
                        <span className="text-[10px] font-bold text-slate-200">
                          {unlocked ? t(`frame_${fr}`) : `🔒 ${t('unlockAtLv', { lv: reqLv })}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-300">
                {t('cardBackLabel')}
              </label>
              <div className="grid grid-cols-4 gap-2">
                {CARD_BACK_SKINS.map((s) => {
                  const unlocked = isCardBackUnlocked(s.id, myLevel);
                  const reqLv = CARD_BACK_UNLOCK_LEVEL[s.id];
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => setCardBack(s.id)}
                      className={`flex flex-col items-center gap-1 rounded-xl p-1.5 transition-transform ${
                        cardBack === s.id
                          ? 'scale-105 ring-2 ring-[#ffbe3d] bg-[#ffbe3d]/20'
                          : unlocked
                            ? 'opacity-80 hover:opacity-100'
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

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] py-2.5 font-display text-base font-black text-[#0b0d12] transition-opacity hover:opacity-95 disabled:opacity-50"
            >
              {isMember ? t('saveProfileBtn') : t('saveGuestBtn')}
            </button>

            {user && !user.isGuest && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError(null);
                  try {
                    await onLogout();
                    onClose();
                  } catch (err) {
                    setError(mapError((err as Error).message));
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full rounded-xl border border-white/20 py-2 text-sm font-semibold text-slate-300 hover:bg-white/5 hover:text-white disabled:opacity-50"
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
