import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Eye, Globe, Lock, Plus, RefreshCw, RotateCcw, Users, Zap } from 'lucide-react';
import type { AuthUser, LeaderboardEntry, PublicRoomSummary } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { roomsApi } from '../lib/api.ts';
import { ArenaBackdrop } from './ArenaBackdrop.tsx';
import { AvatarPortrait } from './AvatarPortrait.tsx';
import { UnoCard } from './UnoCard.tsx';

interface HomeViewProps {
  user: AuthUser | null;
  activeRoomCode: string | null;
  connected: boolean;
  onCreateRoom: (isPublic: boolean, name?: string) => Promise<void>;
  onQuickPlay: () => Promise<void>;
  onJoinRoom: (code: string) => Promise<void>;
  onOpenAuth: () => void;
}

export function HomeView({
  user,
  activeRoomCode,
  connected,
  onCreateRoom,
  onQuickPlay,
  onJoinRoom,
  onOpenAuth,
}: HomeViewProps) {
  const { t } = useI18n();
  const [joinCode, setJoinCode] = useState('');
  const [roomName, setRoomName] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    const id = setInterval(() => {
      void fetchRoomsAndBoard();
    }, 5000);
    return () => clearInterval(id);
  }, [fetchRoomsAndBoard]);

  const handleCreate = async () => {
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

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    setError(null);
    setBusy(true);
    try {
      await onJoinRoom(cleaned);
    } catch (err) {
      setError(t((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ArenaBackdrop activeColor="red" />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
        {/* Decorative Fanned UNO Cards + Title */}
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-3 flex items-center justify-center" aria-hidden="true">
            <div className="-rotate-12 -mr-4">
              <UnoCard card={{ id: 'deco1', color: 'red', value: 'reverse' }} size="sm" />
            </div>
            <div className="z-10 -translate-y-2">
              <UnoCard card={{ id: 'deco2', color: 'wild', value: 'wild4' }} size="sm" />
            </div>
            <div className="rotate-12 -ml-4">
              <UnoCard card={{ id: 'deco3', color: 'blue', value: 'draw2' }} size="sm" />
            </div>
          </div>

          <h1 className="font-display text-3xl font-black tracking-tight text-white drop-shadow-md sm:text-5xl">
            {t('homeTitle')}
          </h1>
          <p className="mx-auto mt-2.5 max-w-xl text-base text-white/90 drop-shadow-sm">
            {t('homeSubtitle')}
          </p>
        </div>

        {/* Resume Active Room Banner */}
        {activeRoomCode && (
          <div className="mb-6 flex flex-col items-start justify-between gap-4 rounded-2xl border-2 border-[#ffbe3d] bg-[#10131e]/90 p-5 shadow-2xl backdrop-blur-xl sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-lg font-black text-[#ffbe3d]">
                {t('resumeBannerTitle')}
              </h2>
              <p className="mt-0.5 text-sm text-slate-200">
                {t('resumeBannerDesc', { code: activeRoomCode })}
              </p>
            </div>
            <button
              type="button"
              disabled={!connected || busy}
              onClick={() => onJoinRoom(activeRoomCode)}
              className="flex shrink-0 items-center gap-2 rounded-xl border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] px-5 py-2.5 font-display text-base font-black text-[#0b0d12] shadow-lg transition-transform hover:scale-105 disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              <span className="tabular-nums">{t('resumeBtn', { code: activeRoomCode })}</span>
            </button>
          </div>
        )}

        {/* Quick Play 1-Click vs Bots Banner */}
        <div className="mb-6 flex flex-col items-start justify-between gap-4 rounded-3xl border-2 border-[#28d4f0]/60 bg-[#10131e]/88 p-5 shadow-2xl backdrop-blur-xl sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-xl font-black text-white">{t('quickPlayTitle')}</h2>
            <p className="mt-0.5 text-sm text-slate-300">{t('quickPlayDesc')}</p>
          </div>
          <button
            type="button"
            disabled={!connected || busy}
            onClick={handleQuickPlay}
            className="flex shrink-0 items-center gap-2 rounded-2xl border-2 border-white bg-gradient-to-r from-[#28d4f0] to-[#0284c7] px-6 py-3 font-display text-base font-black text-white shadow-lg transition-transform hover:scale-105 disabled:opacity-50"
          >
            <Zap className="h-4 w-4 fill-current" />
            <span>{t('quickPlayBtn')}</span>
          </button>
        </div>

        {error && (
          <div className="mb-6 rounded-2xl border-2 border-red-400 bg-[#1f0b0d]/90 px-4 py-3 text-center text-sm font-bold text-red-200 shadow-lg">
            {error}
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          {/* Create Room */}
          <section className="flex flex-col justify-between rounded-3xl border-2 border-white/25 bg-[#10131e]/86 p-6 shadow-2xl backdrop-blur-xl">
            <div>
              <h2 className="font-display text-2xl font-black text-white">{t('createRoomTitle')}</h2>
              <p className="mt-1.5 text-sm text-slate-300">{t('createRoomDesc')}</p>

              <input
                type="text"
                maxLength={32}
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder={t('roomNamePlaceholder')}
                className="mt-4 w-full rounded-2xl border border-white/20 bg-black/45 px-4 py-2.5 text-sm font-semibold text-white placeholder:text-slate-400 outline-none focus:border-[#ffbe3d]"
              />

              <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/15 bg-black/45 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setIsPublic(true)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2 transition-colors ${
                    isPublic
                      ? 'bg-[#28d4f0] text-[#0b0d12]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>{t('publicBadge')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPublic(false)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2 transition-colors ${
                    !isPublic
                      ? 'bg-[#ffbe3d] text-[#0b0d12]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>{t('privateBadge')}</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={!connected || busy}
              onClick={handleCreate}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] py-3.5 font-display text-base font-black text-[#0b0d12] shadow-lg transition-transform duration-150 hover:scale-[1.02] disabled:opacity-50"
            >
              <Plus className="h-5 w-5" />
              <span>{t('createRoomBtn')}</span>
            </button>
          </section>

          {/* Join Room */}
          <section className="flex flex-col justify-between rounded-3xl border-2 border-white/25 bg-[#10131e]/86 p-6 shadow-2xl backdrop-blur-xl">
            <div>
              <h2 className="font-display text-2xl font-black text-white">{t('joinRoomTitle')}</h2>
              <p className="mt-2 text-sm text-slate-300">{t('joinRoomDesc')}</p>
            </div>
            <form onSubmit={handleJoin} className="mt-6 flex gap-2.5">
              <input
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder={t('roomCodePlaceholder')}
                className="tabular-nums w-full rounded-2xl border-2 border-white/20 bg-black/50 px-4 py-3 text-base font-bold uppercase tracking-wider text-white placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 outline-none focus:border-[#28d4f0]"
              />
              <button
                type="submit"
                disabled={!connected || busy || !joinCode.trim()}
                className="flex shrink-0 items-center gap-1.5 rounded-2xl border-2 border-white bg-gradient-to-r from-[#28d4f0] to-[#0284c7] px-5 py-3 font-display text-base font-black text-white shadow-lg transition-transform hover:scale-[1.02] disabled:opacity-40"
              >
                <span>{t('joinRoomBtn')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </section>
        </div>

        {/* Public Rooms + Leaderboard */}
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Public Rooms Browser */}
          <section className="rounded-3xl border-2 border-white/25 bg-[#10131e]/86 p-5 shadow-2xl backdrop-blur-xl lg:col-span-7">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-black text-white">{t('publicRoomsTitle')}</h2>
              <button
                type="button"
                onClick={() => void fetchRoomsAndBoard()}
                className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-black/40 px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-[#ffbe3d]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                <span>{t('refreshRooms')}</span>
              </button>
            </div>

            {publicRooms.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-black/30 py-8 text-center text-sm text-slate-400">
                {t('noPublicRooms')}
              </div>
            ) : (
              <div className="space-y-2.5">
                {publicRooms.map((r) => {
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
                            <span className="tabular-nums text-xs font-bold text-[#ffbe3d]">
                              #{r.code}
                            </span>
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${
                                isLobby
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {isLobby ? t('statusLobby') : t('statusPlaying')}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-300">
                            <span className="truncate font-semibold">{r.hostName}</span>
                            <span className="flex items-center gap-0.5 tabular-nums">
                              <Users className="h-3 w-3" />
                              {r.playerCount}/{r.maxPlayers}
                            </span>
                          </div>
                          {ruleTags.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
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

                      <button
                        type="button"
                        disabled={!connected || busy}
                        onClick={() => void onJoinRoom(r.code)}
                        className={`flex shrink-0 items-center gap-1 rounded-xl border border-white/80 px-3.5 py-2 font-display text-xs font-black shadow transition-transform hover:scale-105 disabled:opacity-40 ${
                          isLobby
                            ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
                            : 'bg-gradient-to-r from-[#28d4f0] to-[#0284c7] text-white'
                        }`}
                      >
                        {!isLobby && <Eye className="h-3.5 w-3.5" />}
                        <span>{isLobby ? t('joinRoomBtn') : t('watchRoom')}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Top 10 Leaderboard */}
          <section className="rounded-3xl border-2 border-white/25 bg-[#10131e]/86 p-5 shadow-2xl backdrop-blur-xl lg:col-span-5">
            <h2 className="mb-4 font-display text-xl font-black text-white">{t('leaderboardTitle')}</h2>
            {leaderboard.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-black/30 py-8 text-center text-sm text-slate-400">
                {t('noLeaderboard')}
              </div>
            ) : (
              <div className="space-y-2">
                {leaderboard.map((entry, idx) => (
                  <div
                    key={entry.userId}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/5 px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`tabular-nums w-5 text-center font-display text-sm font-black ${
                          idx === 0
                            ? 'text-[#ffbe3d]'
                            : idx === 1
                              ? 'text-slate-200'
                              : idx === 2
                                ? 'text-amber-600'
                                : 'text-slate-400'
                        }`}
                      >
                        {idx + 1}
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
          </section>
        </div>

        {/* Player Identity Strip */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/25 bg-[#10131e]/85 px-5 py-3.5 shadow-xl backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <AvatarPortrait avatar={user?.avatar ?? '🦊'} size="sm" />
            <div>
              <div className="text-sm text-slate-300">
                {t('playingAs')}{' '}
                <span className="font-bold text-white">{user?.displayName ?? '...'}</span>
              </div>
              {user?.isGuest && (
                <div className="text-sm font-medium text-[#ffbe3d]">{t('loginToSwitch')}</div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="rounded-xl border border-white/25 bg-white/10 px-4 py-1.5 text-sm font-bold text-white transition-colors hover:border-[#ffbe3d] hover:bg-white/15"
          >
            {t('editProfile')}
          </button>
        </div>
      </main>
    </>
  );
}
