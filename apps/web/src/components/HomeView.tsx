import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Compass,
  Crown,
  Eraser,
  Eye,
  Gamepad2,
  Globe,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Trophy,
  User,
  Users,
  Zap,
} from 'lucide-react';
import type { AuthUser, AvatarFrameId, CardBackSkin, LeaderboardEntry, PublicRoomSummary, ServerPublicConfig } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { roomsApi } from '../lib/api.ts';
import { ArenaBackdrop } from './ArenaBackdrop.tsx';
import { AvatarPortrait } from './AvatarPortrait.tsx';
import { UnoCard } from './UnoCard.tsx';

const AccountView = lazy(() =>
  import('./AccountView.tsx').then((m) => ({ default: m.AccountView })),
);

export type HomeTab = 'play' | 'rooms' | 'leaderboard' | 'account';

interface HomeViewProps {
  user: AuthUser | null;
  serverConfig: ServerPublicConfig;
  activeRoomCode: string | null;
  resumingRoom?: boolean;
  pendingPasswordCode?: string | null;
  onClearPendingPasswordCode?: () => void;
  connected: boolean;
  roomsVersion?: number;
  activeTab: HomeTab;
  onChangeTab: (tab: HomeTab) => void;
  onCreateRoom: (isPublic: boolean, name?: string) => Promise<void>;
  onQuickPlay: () => Promise<void>;
  onJoinRoom: (code: string, password?: string) => Promise<void>;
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

export function HomeView({
  user,
  serverConfig,
  activeRoomCode,
  resumingRoom = false,
  pendingPasswordCode = null,
  onClearPendingPasswordCode,
  connected,
  roomsVersion = 0,
  activeTab,
  onChangeTab,
  onCreateRoom,
  onQuickPlay,
  onJoinRoom,
  onUpdateProfile,
  onLogin,
  onRegister,
  onChangePassword,
  onDeleteAccount,
  onLogout,
}: HomeViewProps) {
  const { t } = useI18n();
  const [joinCode, setJoinCode] = useState('');
  const [roomName, setRoomName] = useState('');
  const [playMode, setPlayMode] = useState<'create' | 'join'>('create');
  const [passwordModal, setPasswordModal] = useState<{ code: string; wrong?: boolean } | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [roomFilter, setRoomFilter] = useState<'all' | 'lobby' | 'playing'>('all');
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [adminNotice, setAdminNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const formatRelativeTime = (ts: number) => {
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return t('activeJustNow');
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return t('activeMinsAgo', { mins });
    const hrs = Math.floor(mins / 60);
    return t('activeHoursAgo', { hrs });
  };

  const adminTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (adminTimerRef.current !== null) {
        clearTimeout(adminTimerRef.current);
      }
    };
  }, []);

  const handleAdminClose = async (code: string) => {
    setError(null);
    setBusy(true);
    try {
      await roomsApi.adminClose(code);
      await fetchRoomsAndBoard();
    } catch (err) {
      setError(t((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const handleAdminCleanup = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await roomsApi.adminCleanup();
      setAdminNotice(t('adminCleanedNotice', { count: res.removedCount }));
      if (adminTimerRef.current !== null) clearTimeout(adminTimerRef.current);
      adminTimerRef.current = window.setTimeout(() => {
        adminTimerRef.current = null;
        setAdminNotice(null);
      }, 3000);
      await fetchRoomsAndBoard();
    } catch (err) {
      setError(t((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const fetchRoomsAndBoard = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const [roomsRes, lbRes] = await Promise.all([
        roomsApi.listPublic(),
        roomsApi.leaderboard(),
      ]);
      setPublicRooms(roomsRes.rooms);
      setLeaderboard(lbRes.leaderboard);
    } catch {
      // Ignore transient errors
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    void fetchRoomsAndBoard();
  }, [fetchRoomsAndBoard, roomsVersion, activeTab]);

  // Fallback polling only when Socket.IO is disconnected (e.g. unauthenticated visitor when guest play is disabled)
  useEffect(() => {
    if (connected) return;
    const id = setInterval(() => {
      void fetchRoomsAndBoard();
    }, 20_000);
    return () => clearInterval(id);
  }, [connected, fetchRoomsAndBoard]);

  useEffect(() => {
    if (pendingPasswordCode) {
      setPasswordInput('');
      setPasswordModal({ code: pendingPasswordCode });
      onClearPendingPasswordCode?.();
    }
  }, [pendingPasswordCode, onClearPendingPasswordCode]);

  const requireAccountOrRedirect = () => {
    if (user) return false;
    setError(t('loginRequiredAction'));
    onChangeTab('account');
    return true;
  };

  const handleCreate = async () => {
    if (requireAccountOrRedirect()) return;
    setError(null);
    setBusy(true);
    try {
      await onCreateRoom(isPublic, roomName.trim() || undefined);
    } catch (err) {
      setError(t((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const handleQuickPlay = async () => {
    if (requireAccountOrRedirect()) return;
    setError(null);
    setBusy(true);
    try {
      await onQuickPlay();
    } catch (err) {
      setError(t((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const attemptJoin = async (code: string, pw?: string, hasPw?: boolean) => {
    if (requireAccountOrRedirect()) return;
    if (hasPw && !pw) {
      setPasswordInput('');
      setPasswordModal({ code });
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onJoinRoom(code, pw);
      setPasswordModal(null);
    } catch (err) {
      const msg = (err as Error).message;
      if (msg === 'PASSWORD_REQUIRED' || msg === 'WRONG_PASSWORD') {
        setPasswordInput('');
        setPasswordModal({ code, wrong: msg === 'WRONG_PASSWORD' });
      } else {
        setError(t(msg));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    await attemptJoin(cleaned);
  };

  const filteredRooms = publicRooms.filter((r) =>
    roomFilter === 'all' ? true : r.status === roomFilter,
  );

  const navTabs: Array<{ id: HomeTab; labelKey: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'play', labelKey: 'navPlay', icon: <Gamepad2 className="h-4 w-4" /> },
    {
      id: 'rooms',
      labelKey: 'navRooms',
      icon: <Compass className="h-4 w-4" />,
      badge: publicRooms.length > 0 ? publicRooms.length : undefined,
    },
    { id: 'leaderboard', labelKey: 'navLeaderboard', icon: <Trophy className="h-4 w-4" /> },
    { id: 'account', labelKey: 'navAccount', icon: <User className="h-4 w-4" /> },
  ];

  return (
    <>
      <ArenaBackdrop activeColor="red" />
      <main className="safe-x mx-auto max-w-5xl px-3 pt-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:px-5 sm:pt-7 md:pb-10">
        {/* Desktop Pill Navigation Bar (>= md) */}
        <nav
          aria-label="Home Navigation"
          className="glass-panel mx-auto mb-7 hidden max-w-xl items-center justify-center gap-1.5 rounded-2xl p-1.5 md:flex"
        >
          {navTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setError(null);
                  onChangeTab(tab.id);
                }}
                className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold transition-colors ${
                  active
                    ? 'btn-primary-gold shadow-md'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                {tab.icon}
                <span className="truncate">{t(tab.labelKey)}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                      active ? 'bg-[#0b0d12]/20 text-[#0b0d12]' : 'bg-[#28d4f0]/25 text-[#28d4f0]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Auto-Resume Feedback */}
        {resumingRoom && (
          <div className="mx-auto mb-5 flex max-w-xl items-center justify-center gap-2 rounded-2xl border border-[#28d4f0]/60 bg-[#10131e]/90 px-4 py-3 text-sm font-bold text-[#28d4f0] shadow-lg">
            <RefreshCw className="h-4 w-4 animate-spin" />
            <span>{t('autoResumingRoom')}</span>
          </div>
        )}

        {/* Resume Banner (only if user stayed on home or came back manually) */}
        {activeRoomCode && !resumingRoom && (
          <div className="mx-auto mb-6 flex max-w-3xl flex-col items-start justify-between gap-3 rounded-2xl border-2 border-[#ffbe3d] bg-[#10131e]/90 px-5 py-3.5 shadow-xl backdrop-blur-xl sm:flex-row sm:items-center">
            <div>
              <span className="font-display text-sm font-black text-[#ffbe3d]">
                {t('resumeBannerTitle')}
              </span>
              <span className="ml-2 text-xs text-slate-200">
                {t('resumeBannerDesc', { code: activeRoomCode })}
              </span>
            </div>
            <button
              type="button"
              disabled={!connected || busy}
              onClick={() => void attemptJoin(activeRoomCode)}
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] px-4 py-2 font-display text-xs font-black text-[#0b0d12] shadow transition-transform hover:scale-105 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="tabular-nums">{t('resumeBtn', { code: activeRoomCode })}</span>
            </button>
          </div>
        )}

        {!user && !serverConfig.allowGuestPlay && activeTab !== 'account' && (
          <div className="mx-auto mb-5 flex max-w-3xl flex-col items-start justify-between gap-3 rounded-2xl border-2 border-[#ffbe3d]/70 bg-[#10131e]/92 px-5 py-3.5 shadow-xl sm:flex-row sm:items-center">
            <div>
              <div className="font-display text-sm font-black text-[#ffbe3d]">
                🔒 {t('guestDisabledBannerTitle')}
              </div>
              <div className="mt-0.5 text-xs text-slate-200">
                {t('guestDisabledBannerDesc')}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onChangeTab('account')}
              className="shrink-0 rounded-xl border border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] px-4 py-2 font-display text-xs font-black text-[#0b0d12] shadow transition-transform hover:scale-105"
            >
              {t('signInBtnShort')}
            </button>
          </div>
        )}

        {error && (
          <div className="mx-auto mb-5 max-w-3xl rounded-2xl border-2 border-red-400 bg-[#1f0b0d]/90 px-4 py-3 text-center text-sm font-bold text-red-200 shadow-lg">
            {error}
          </div>
        )}

        {/* TAB 1: PLAY (Fits 1 iPhone Portrait Screen + Sleek 2-Col Landscape/Desktop) */}
        {activeTab === 'play' && (
          <div className="mx-auto max-w-4xl">
            <div className="grid gap-5 sm:grid-cols-12 sm:items-center sm:gap-7">
              {/* Left / Top Hero Stage + Primary Quick Play */}
              <div className="flex flex-col items-center text-center sm:col-span-5">
                <div className="relative mb-3 flex items-center justify-center" aria-hidden="true">
                  <div className="pointer-events-none absolute -inset-4 rounded-full bg-[#ffbe3d]/15 blur-2xl" />
                  <div className="-mr-4 -rotate-12">
                    <UnoCard card={{ id: 'deco1', color: 'red', value: 'reverse' }} size="sm" />
                  </div>
                  <div className="z-10 -translate-y-2">
                    <UnoCard card={{ id: 'deco2', color: 'wild', value: 'wild4' }} size="sm" />
                  </div>
                  <div className="-ml-4 rotate-12">
                    <UnoCard card={{ id: 'deco3', color: 'blue', value: 'draw2' }} size="sm" />
                  </div>
                </div>

                <h1 className="font-display text-2xl font-black tracking-tight text-white drop-shadow sm:text-3xl">
                  {t('homeTitle')}
                </h1>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-white/90 drop-shadow-sm sm:text-sm">
                  {t('homeSubtitle')}
                </p>

                <button
                  type="button"
                  disabled={busy || (!connected && (serverConfig.allowGuestPlay || Boolean(user)))}
                  onClick={handleQuickPlay}
                  className="btn-primary-cyan mt-4 flex w-full max-w-xs items-center justify-center gap-2 rounded-2xl px-5 py-3.5 font-display text-base font-black ring-2 ring-white/35 disabled:opacity-50"
                >
                  <Zap className="h-5 w-5 fill-current" />
                  <span>{t('quickPlayBtn')}</span>
                </button>
                <p className="mt-1.5 text-[11px] font-medium text-white/80 drop-shadow-sm">
                  {t('quickPlayDesc')}
                </p>
              </div>

              {/* Right / Bottom Unified Create-or-Join Glass Card */}
              <section className="glass-panel rounded-3xl p-4 sm:col-span-7 sm:p-6">
                <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-black/45 p-1 text-xs font-bold sm:text-sm">
                  <button
                    type="button"
                    onClick={() => setPlayMode('create')}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 transition-colors ${
                      playMode === 'create'
                        ? 'btn-primary-gold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Plus className="h-4 w-4 shrink-0" />
                    <span className="truncate">{t('tabCreateRoom')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlayMode('join')}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 transition-colors ${
                      playMode === 'join'
                        ? 'btn-primary-cyan'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <ArrowRight className="h-4 w-4 shrink-0" />
                    <span className="truncate">{t('tabJoinCode')}</span>
                  </button>
                </div>

                {playMode === 'create' ? (
                  <div className="space-y-3">
                    <input
                      type="text"
                      name="uno-room-name"
                      autoComplete="off"
                      maxLength={32}
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      placeholder={t('roomNamePlaceholder')}
                      className="w-full rounded-2xl border border-white/15 bg-black/45 px-4 py-3 text-base font-semibold text-white placeholder:text-slate-400 outline-none focus:border-[#ffbe3d] sm:text-sm"
                    />

                    <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-black/45 p-1 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setIsPublic(true)}
                        className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl transition-colors ${
                          isPublic ? 'bg-[#28d4f0] text-[#0b0d12]' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <Globe className="h-3.5 w-3.5" />
                        <span>{t('publicBadge')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPublic(false)}
                        className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl transition-colors ${
                          !isPublic ? 'bg-[#ffbe3d] text-[#0b0d12]' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>{t('privateBadge')}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={busy || (!connected && (serverConfig.allowGuestPlay || Boolean(user)))}
                      onClick={handleCreate}
                      className="btn-primary-gold flex w-full items-center justify-center gap-2 rounded-2xl py-3 font-display text-base font-black disabled:opacity-50"
                    >
                      <Plus className="h-5 w-5" />
                      <span>{t('createRoomBtn')}</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleJoin} className="space-y-3">
                    <p className="text-xs text-slate-300">{t('joinRoomDesc')}</p>
                    <input
                      type="text"
                      maxLength={8}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder={t('roomCodePlaceholder')}
                      className="tabular-nums w-full rounded-2xl border border-white/15 bg-black/50 px-4 py-3 text-center text-lg font-black uppercase tracking-widest text-white placeholder:text-sm placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 outline-none focus:border-[#28d4f0]"
                    />
                    <button
                      type="submit"
                      disabled={busy || !joinCode.trim() || (!connected && (serverConfig.allowGuestPlay || Boolean(user)))}
                      className="btn-primary-cyan flex w-full items-center justify-center gap-2 rounded-2xl py-3 font-display text-base font-black disabled:opacity-40"
                    >
                      <span>{t('joinRoomBtn')}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onChangeTab('rooms')}
                      className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-bold text-slate-200 transition-colors hover:border-[#28d4f0]/50 hover:bg-[#28d4f0]/10 hover:text-white"
                    >
                      <span className="flex items-center gap-2">
                        <Compass className="h-4 w-4 text-[#28d4f0]" />
                        <span>{t('browsePublicCta', { count: publicRooms.length })}</span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#28d4f0]" />
                    </button>
                  </form>
                )}
              </section>
            </div>
          </div>
        )}

        {/* TAB 2: PUBLIC ROOMS */}
        {activeTab === 'rooms' && (
          <section className="glass-panel mx-auto max-w-4xl rounded-3xl p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl font-black text-white">
                  {t('publicRoomsTitle')}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-xl border border-white/15 bg-black/45 p-0.5 text-xs font-bold">
                  {(['all', 'lobby', 'playing'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setRoomFilter(f)}
                      className={`rounded-lg px-2.5 py-1 transition-colors ${
                        roomFilter === f
                          ? 'bg-[#ffbe3d] text-[#0b0d12]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {f === 'all'
                        ? t('filterAll')
                        : f === 'lobby'
                          ? t('statusLobby')
                          : t('statusPlaying')}
                    </button>
                  ))}
                </div>

                {user?.isAdmin && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAdminCleanup()}
                    className="flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    <span>{t('adminCleanEmptyBtn')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void fetchRoomsAndBoard()}
                  className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-black/40 px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-[#ffbe3d]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                  <span>{t('refreshRooms')}</span>
                </button>
              </div>
            </div>

            {adminNotice && (
              <div className="mb-3 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-200">
                {adminNotice}
              </div>
            )}

            {filteredRooms.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-black/30 py-12 text-center text-sm text-slate-400">
                {t('noPublicRooms')}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {filteredRooms.map((r) => {
                  const isLobby = r.status === 'lobby';
                  const ruleTags: string[] = [];
                  if (r.rules.gameMode === 'team2v2') ruleTags.push('2v2');
                  if (r.rules.chaosMode) ruleTags.push('Chaos');
                  if (r.rules.targetScore > 0) ruleTags.push(`${r.rules.targetScore}pts`);
                  if (r.rules.multiPlayNumbers) ruleTags.push('Combo');
                  if (r.rules.jumpIn) ruleTags.push('Jump-In');

                  return (
                    <div
                      key={r.code}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/5 p-3.5 transition-colors hover:border-[#ffbe3d]/60"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <AvatarPortrait avatar={r.hostAvatar} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-display text-sm font-black text-white">
                              {r.name}
                            </span>
                            {r.hasPassword && (
                              <Lock className="h-3.5 w-3.5 shrink-0 text-[#ffbe3d]" />
                            )}
                            <span className="tabular-nums text-xs font-bold text-[#ffbe3d]">
                              #{r.code}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-300">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                                isLobby
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {isLobby ? t('statusLobby') : t('statusPlaying')}
                            </span>
                            <span className="truncate">{r.hostName}</span>
                            <span className="flex items-center gap-0.5 tabular-nums">
                              <Users className="h-3 w-3" />
                              {r.playerCount}/{r.maxPlayers}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                                r.onlineCount > 0
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-red-500/20 text-red-300'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  r.onlineCount > 0 ? 'bg-emerald-400' : 'bg-red-400'
                                }`}
                              />
                              {r.onlineCount > 0
                                ? t('onlineBadge', { count: r.onlineCount })
                                : t('roomOfflineBadge')}
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-400">
                              <Clock className="h-2.5 w-2.5" />
                              {formatRelativeTime(r.updatedAt)}
                            </span>
                          </div>
                          {ruleTags.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {ruleTags.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded bg-black/45 px-1.5 py-0.5 text-[10px] font-bold text-[#28d4f0]"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy || (!connected && (serverConfig.allowGuestPlay || Boolean(user)))}
                          onClick={() => void attemptJoin(r.code, undefined, r.hasPassword)}
                          className={`flex shrink-0 items-center gap-1 rounded-xl px-3.5 py-2 font-display text-xs font-black disabled:opacity-40 ${
                            isLobby ? 'btn-primary-gold' : 'btn-primary-cyan'
                          }`}
                        >
                          {!isLobby && <Eye className="h-3.5 w-3.5" />}
                          <span>{isLobby ? t('joinRoomBtn') : t('watchRoom')}</span>
                        </button>

                        {user?.isAdmin && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAdminClose(r.code)}
                            title={t('adminCloseRoomBtn')}
                            aria-label={t('adminCloseRoomBtn')}
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-red-400/50 bg-red-500/15 text-red-200 transition-colors hover:bg-red-500/30 disabled:opacity-40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: LEADERBOARD */}
        {activeTab === 'leaderboard' && (
          <section className="glass-panel mx-auto max-w-3xl rounded-3xl p-4 sm:p-6">
            <h2 className="mb-5 text-center font-display text-2xl font-black text-white">
              {t('leaderboardTitle')}
            </h2>

            {leaderboard.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-black/30 py-12 text-center text-sm text-slate-400">
                {t('noLeaderboard')}
              </div>
            ) : (
              <>
                {/* Top 3 Podium Cards */}
                <div className="mb-5 grid gap-3 sm:grid-cols-3">
                  {leaderboard.slice(0, 3).map((entry, idx) => (
                    <div
                      key={entry.userId}
                      className={`flex flex-col items-center rounded-2xl border-2 p-4 text-center ${
                        idx === 0
                          ? 'border-[#ffbe3d] bg-[#ffbe3d]/15'
                          : idx === 1
                            ? 'border-slate-300/60 bg-white/10'
                            : 'border-amber-600/60 bg-amber-700/15'
                      }`}
                    >
                      <div className="mb-1 flex items-center gap-1 font-display text-sm font-black text-[#ffbe3d]">
                        {idx === 0 && <Crown className="h-4 w-4" />}
                        <span>#{idx + 1}</span>
                      </div>
                      <AvatarPortrait avatar={entry.avatar} size="md" />
                      <div className="mt-2 max-w-full truncate font-display text-sm font-black text-white">
                        {entry.displayName}
                      </div>
                      <div className="mt-1 rounded-lg bg-black/45 px-2.5 py-0.5 font-display text-xs font-black text-[#ffbe3d] tabular-nums">
                        🏆 {entry.wins}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-300 tabular-nums">
                        {entry.gamesPlayed} {t('statGames')} • 🔥 {entry.bestStreak}
                      </div>
                    </div>
                  ))}
                </div>

                {/* #4 - #10 List */}
                {leaderboard.length > 3 && (
                  <div className="space-y-2">
                    {leaderboard.slice(3).map((entry, idx) => (
                      <div
                        key={entry.userId}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="tabular-nums w-6 text-center font-display text-sm font-black text-slate-400">
                            #{idx + 4}
                          </span>
                          <AvatarPortrait avatar={entry.avatar} size="xs" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-white">
                              {entry.displayName}
                            </div>
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              {entry.gamesPlayed} {t('statGames')}
                            </div>
                          </div>
                        </div>
                        <span className="tabular-nums rounded-lg bg-[#ffbe3d]/20 px-2.5 py-1 font-display text-xs font-black text-[#ffbe3d]">
                          🏆 {entry.wins}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* TAB 4: DEDICATED ACCOUNT PAGE */}
        {activeTab === 'account' && (
          <Suspense
            fallback={
              <div className="rounded-3xl border border-white/15 bg-[#10131e]/80 py-16 text-center text-sm text-slate-300">
                ...
              </div>
            }
          >
            <AccountView
              user={user}
              allowAvatarUpload={serverConfig.allowAvatarUpload}
              allowGuestPlay={serverConfig.allowGuestPlay}
              allowRegistration={serverConfig.allowRegistration}
              onUpdateProfile={onUpdateProfile}
              onLogin={onLogin}
              onRegister={onRegister}
              onChangePassword={onChangePassword}
              onDeleteAccount={onDeleteAccount}
              onLogout={onLogout}
            />
          </Suspense>
        )}
      </main>

      {/* Native iOS-Style Mobile Bottom Tab Bar (< md) */}
      <nav
        aria-label="Mobile Navigation"
        className="landscape-compact-bottomnav fixed right-0 bottom-0 left-0 z-30 border-t border-white/[0.10] bg-[#0c0e17]/92 pt-1.5 pb-[max(0.5rem,calc(env(safe-area-inset-bottom)-8px))] backdrop-blur-2xl md:hidden"
      >
        <div className="safe-x mx-auto grid max-w-md grid-cols-4 gap-1">
          {navTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setError(null);
                  onChangeTab(tab.id);
                }}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-bold transition-colors ${
                  active ? 'text-[#ffbe3d]' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {active && (
                  <span
                    className="absolute top-0 h-0.5 w-6 rounded-full bg-[#ffbe3d]"
                    aria-hidden="true"
                  />
                )}
                <div className="relative">
                  {tab.icon}
                  {tab.badge !== undefined && (
                    <span className="absolute -top-1.5 -right-2.5 rounded-full bg-[#28d4f0] px-1 text-[9px] font-black leading-tight text-[#0b0d12] tabular-nums">
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span className="max-w-[72px] truncate">{t(tab.labelKey)}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Room Password Prompt Modal */}
      {passwordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void attemptJoin(passwordModal.code, passwordInput);
            }}
            className="w-full max-w-sm rounded-3xl border-2 border-[#ffbe3d]/70 bg-[#10131e] p-6 shadow-2xl"
          >
            <div className="mb-3 flex items-center gap-2">
              <Lock className="h-5 w-5 text-[#ffbe3d]" />
              <h3 className="font-display text-lg font-black text-white">
                {t('enterRoomPasswordTitle', { code: passwordModal.code })}
              </h3>
            </div>
            {passwordModal.wrong && (
              <div className="mb-3 rounded-xl border border-red-400/50 bg-red-500/20 px-3 py-2 text-xs font-bold text-red-200">
                {t('WRONG_PASSWORD')}
              </div>
            )}
            <input
              type="text"
              name="uno-room-pin"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-bwignore="true"
              data-form-type="other"
              autoFocus
              required
              maxLength={16}
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder={t('roomPasswordInputPlaceholder')}
              className="w-full rounded-xl border border-white/25 bg-black/50 px-3.5 py-2.5 text-base tracking-wider text-white outline-none focus:border-[#ffbe3d] sm:text-sm"
            />
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setPasswordModal(null)}
                className="flex-1 rounded-xl border border-white/20 bg-white/10 py-2 text-sm font-bold text-white"
              >
                {t('cancelBtn')}
              </button>
              <button
                type="submit"
                disabled={busy || !passwordInput.trim()}
                className="flex-1 rounded-xl bg-gradient-to-r from-[#ffbe3d] to-[#f97316] py-2 font-display text-sm font-black text-[#0b0d12]"
              >
                {t('joinRoomBtn')}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
