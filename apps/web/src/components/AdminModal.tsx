import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Eraser,
  Globe,
  Lock,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Shield,
  Sliders,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/index.tsx';
import {
  adminApi,
  roomsApi,
  type AdminOverviewResponse,
  type AdminPolicy,
} from '../lib/api.ts';

interface AdminModalProps {
  open: boolean;
  roomsVersion?: number;
  onClose: () => void;
  onPolicyChanged?: () => void;
}

interface AdminPolicyDraft {
  allowAvatarUpload: boolean;
  allowGuestPlay: boolean;
  allowRegistration: boolean;
  maxPublicRooms: string;
  emptyLobbyTtlSeconds: string;
  emptyGameTtlSeconds: string;
  idleRoomTtlSeconds: string;
}

function toPolicyDraft(p: AdminPolicy): AdminPolicyDraft {
  return {
    allowAvatarUpload: p.allowAvatarUpload,
    allowGuestPlay: p.allowGuestPlay,
    allowRegistration: p.allowRegistration,
    maxPublicRooms: String(p.maxPublicRooms),
    emptyLobbyTtlSeconds: String(p.emptyLobbyTtlSeconds),
    emptyGameTtlSeconds: String(p.emptyGameTtlSeconds),
    idleRoomTtlSeconds: String(p.idleRoomTtlSeconds),
  };
}

export function AdminModal({ open, roomsVersion = 0, onClose, onPolicyChanged }: AdminModalProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<'rooms' | 'policy' | 'announce'>('rooms');
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [policyDraft, setPolicyDraft] = useState<AdminPolicyDraft | null>(null);
  const [announceDraft, setAnnounceDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const loadOverview = useCallback(async (syncDrafts = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.overview();
      setData(res);
      if (syncDrafts) {
        setPolicyDraft(toPolicyDraft(res.policy));
        setAnnounceDraft(res.policy.announcement ?? '');
      }
    } catch (err) {
      setError(t((err as Error).message));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (open) {
      void loadOverview(true);
    }
  }, [open, loadOverview]);

  useEffect(() => {
    if (open && roomsVersion > 0) {
      void loadOverview(false);
    }
  }, [open, roomsVersion, loadOverview]);

  if (!open) return null;

  const showNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) {
      clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setNotice(null);
    }, 2800);
  };

  const handleCloseRoom = async (code: string) => {
    setBusy(true);
    setError(null);
    try {
      await roomsApi.adminClose(code);
      await loadOverview();
    } catch (err) {
      setError(t((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const handleCleanEmpty = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await roomsApi.adminCleanup();
      showNotice(t('adminCleanedNotice', { count: res.removedCount }));
      await loadOverview();
    } catch (err) {
      setError(t((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const policyLocked = data?.allowAdminPolicyEdit === false;

  const handleSavePolicy = async () => {
    if (!policyDraft || policyLocked) return;
    setBusy(true);
    setError(null);
    try {
      await adminApi.updatePolicy({
        allowAvatarUpload: policyDraft.allowAvatarUpload,
        allowGuestPlay: policyDraft.allowGuestPlay,
        allowRegistration: policyDraft.allowRegistration,
        maxPublicRooms: Math.max(1, Math.min(500, Number.parseInt(policyDraft.maxPublicRooms, 10) || 50)),
        emptyLobbyTtlSeconds: Math.max(5, Math.min(3600, Number.parseInt(policyDraft.emptyLobbyTtlSeconds, 10) || 30)),
        emptyGameTtlSeconds: Math.max(10, Math.min(7200, Number.parseInt(policyDraft.emptyGameTtlSeconds, 10) || 180)),
        idleRoomTtlSeconds: Math.max(60, Math.min(86400, Number.parseInt(policyDraft.idleRoomTtlSeconds, 10) || 1800)),
      });
      showNotice(t('adminPolicySaved'));
      onPolicyChanged?.();
      await loadOverview(true);
    } catch (err) {
      setError(t((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPolicy = async () => {
    if (policyLocked) return;
    setBusy(true);
    setError(null);
    try {
      await adminApi.resetPolicy();
      showNotice(t('adminPolicySaved'));
      onPolicyChanged?.();
      await loadOverview(true);
    } catch (err) {
      setError(t((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const handleBroadcast = async (msg: string | null) => {
    setBusy(true);
    setError(null);
    try {
      await adminApi.updatePolicy({ announcement: msg });
      setAnnounceDraft(msg ?? '');
      showNotice(t('adminPolicySaved'));
      onPolicyChanged?.();
      await loadOverview(true);
    } catch (err) {
      setError(t((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-[#ffbe3d]/60 bg-[#10131e]/98 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/15 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-[#ffbe3d]" />
            <h2 className="font-display text-lg font-black text-white">{t('adminPanelTitle')}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Mobile-friendly 3-Tab Switcher */}
        <div className="grid grid-cols-3 gap-1.5 border-b border-white/10 bg-black/30 p-2">
          <button
            type="button"
            onClick={() => setTab('rooms')}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-colors ${
              tab === 'rooms' ? 'bg-[#ffbe3d] text-[#0b0d12]' : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t('adminTabRooms')}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('policy')}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-colors ${
              tab === 'policy' ? 'bg-[#28d4f0] text-[#0b0d12]' : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Sliders className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t('adminTabPolicy')}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('announce')}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-colors ${
              tab === 'announce'
                ? 'bg-[#ffbe3d] text-[#0b0d12]'
                : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Megaphone className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t('adminTabAnnounce')}</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {error && (
            <div className="rounded-xl border border-red-400/50 bg-red-500/15 px-3 py-2 text-xs font-bold text-red-200">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200">
              {notice}
            </div>
          )}

          {tab === 'rooms' && data && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center">
                  <div className="text-[10px] font-bold text-slate-400">{t('adminKpiOnline')}</div>
                  <div className="font-display text-xl font-black text-emerald-400 tabular-nums">
                    {data.onlineSockets}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center">
                  <div className="text-[10px] font-bold text-slate-400">{t('adminKpiRooms')}</div>
                  <div className="font-display text-xl font-black text-[#ffbe3d] tabular-nums">
                    {data.totalRooms}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center">
                  <div className="text-[10px] font-bold text-slate-400">{t('adminKpiPrivate')}</div>
                  <div className="font-display text-xl font-black text-[#28d4f0] tabular-nums">
                    {data.privateRooms}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center">
                  <div className="text-[10px] font-bold text-slate-400">{t('adminKpiUptime')}</div>
                  <div className="font-display text-xl font-black text-white tabular-nums">
                    {Math.floor(data.uptimeSec / 60)}m
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-300">
                  {t('adminKpiRooms')}: {data.rooms.length}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCleanEmpty()}
                  className="flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>{t('adminCleanEmptyBtn')}</span>
                </button>
              </div>

              <div className="space-y-2">
                {data.rooms.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-black/30 py-8 text-center text-xs text-slate-400">
                    {t('noPublicRooms')}
                  </div>
                ) : (
                  data.rooms.map((r) => (
                    <div
                      key={r.code}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-display text-sm font-black text-white">
                            {r.name}
                          </span>
                          <span className="tabular-nums text-xs font-bold text-[#ffbe3d]">
                            #{r.code}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              r.isPublic
                                ? 'bg-[#28d4f0]/20 text-[#28d4f0]'
                                : 'bg-purple-500/20 text-purple-200'
                            }`}
                          >
                            {r.isPublic ? (
                              <Globe className="h-2.5 w-2.5" />
                            ) : (
                              <Lock className="h-2.5 w-2.5" />
                            )}
                            {r.isPublic ? t('adminPublicTag') : t('adminPrivateTag')}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                          <span>{r.hostName}</span>
                          <span className="tabular-nums">
                            {r.playerCount}/8
                          </span>
                          <span
                            className={
                              r.onlineCount > 0 ? 'font-bold text-emerald-300' : 'font-bold text-red-300'
                            }
                          >
                            {r.onlineCount > 0
                              ? t('onlineBadge', { count: r.onlineCount })
                              : t('roomOfflineBadge')}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleCloseRoom(r.code)}
                        className="flex h-9 shrink-0 items-center gap-1 rounded-xl border border-red-400/50 bg-red-500/15 px-3 text-xs font-bold text-red-200 hover:bg-red-500/30 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t('adminCloseRoomBtn')}</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'policy' && policyDraft && (
            <div className="space-y-3">
              {policyLocked && (
                <div className="rounded-2xl border border-amber-400/50 bg-amber-500/15 px-4 py-3 text-xs text-amber-100">
                  <div className="flex items-center gap-2 font-display text-sm font-black text-amber-300">
                    <Lock className="h-4 w-4 shrink-0" />
                    <span>{t('adminPolicyLockedTitle')}</span>
                  </div>
                  <p className="mt-1 leading-relaxed text-amber-100/90">
                    {t('adminPolicyLockedDesc')}
                  </p>
                </div>
              )}

              <label
                className={`flex min-h-[48px] items-center justify-between rounded-2xl border border-white/15 bg-white/5 px-4 py-2.5 ${
                  policyLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                }`}
              >
                <span className="text-sm font-bold text-white">{t('adminAllowAvatarUpload')}</span>
                <input
                  type="checkbox"
                  disabled={policyLocked || busy}
                  checked={policyDraft.allowAvatarUpload}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, allowAvatarUpload: e.target.checked })
                  }
                  className="h-5 w-5 accent-[#ffbe3d] disabled:cursor-not-allowed"
                />
              </label>

              <label
                className={`flex min-h-[48px] items-center justify-between rounded-2xl border border-white/15 bg-white/5 px-4 py-2.5 ${
                  policyLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                }`}
              >
                <span className="text-sm font-bold text-white">{t('adminAllowGuestPlay')}</span>
                <input
                  type="checkbox"
                  disabled={policyLocked || busy}
                  checked={policyDraft.allowGuestPlay}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, allowGuestPlay: e.target.checked })
                  }
                  className="h-5 w-5 accent-[#ffbe3d] disabled:cursor-not-allowed"
                />
              </label>

              <label
                className={`flex min-h-[48px] items-center justify-between rounded-2xl border border-white/15 bg-white/5 px-4 py-2.5 ${
                  policyLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                }`}
              >
                <span className="text-sm font-bold text-white">{t('adminAllowRegistration')}</span>
                <input
                  type="checkbox"
                  disabled={policyLocked || busy}
                  checked={policyDraft.allowRegistration}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, allowRegistration: e.target.checked })
                  }
                  className="h-5 w-5 accent-[#ffbe3d] disabled:cursor-not-allowed"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className={`rounded-2xl border border-white/15 bg-white/5 p-3 ${policyLocked ? 'opacity-60' : ''}`}>
                  <label className="block text-[11px] font-bold text-slate-300">
                    {t('adminMaxPublicRooms')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    disabled={policyLocked || busy}
                    value={policyDraft.maxPublicRooms}
                    onChange={(e) =>
                      setPolicyDraft({
                        ...policyDraft,
                        maxPublicRooms: e.target.value,
                      })
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/20 bg-black/45 px-3 py-2 text-base font-bold text-white outline-none focus:border-[#ffbe3d] disabled:cursor-not-allowed sm:text-sm"
                  />
                </div>
                <div className={`rounded-2xl border border-white/15 bg-white/5 p-3 ${policyLocked ? 'opacity-60' : ''}`}>
                  <label className="block text-[11px] font-bold text-slate-300">
                    {t('adminEmptyLobbyTtl')}
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={3600}
                    disabled={policyLocked || busy}
                    value={policyDraft.emptyLobbyTtlSeconds}
                    onChange={(e) =>
                      setPolicyDraft({
                        ...policyDraft,
                        emptyLobbyTtlSeconds: e.target.value,
                      })
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/20 bg-black/45 px-3 py-2 text-base font-bold text-white outline-none focus:border-[#ffbe3d] disabled:cursor-not-allowed sm:text-sm"
                  />
                </div>
                <div className={`rounded-2xl border border-white/15 bg-white/5 p-3 ${policyLocked ? 'opacity-60' : ''}`}>
                  <label className="block text-[11px] font-bold text-slate-300">
                    {t('adminEmptyGameTtl')}
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={7200}
                    disabled={policyLocked || busy}
                    value={policyDraft.emptyGameTtlSeconds}
                    onChange={(e) =>
                      setPolicyDraft({
                        ...policyDraft,
                        emptyGameTtlSeconds: e.target.value,
                      })
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/20 bg-black/45 px-3 py-2 text-base font-bold text-white outline-none focus:border-[#ffbe3d] disabled:cursor-not-allowed sm:text-sm"
                  />
                </div>
                <div className={`rounded-2xl border border-white/15 bg-white/5 p-3 ${policyLocked ? 'opacity-60' : ''}`}>
                  <label className="block text-[11px] font-bold text-slate-300">
                    {t('adminIdleRoomTtl')}
                  </label>
                  <input
                    type="number"
                    min={60}
                    max={86400}
                    disabled={policyLocked || busy}
                    value={policyDraft.idleRoomTtlSeconds}
                    onChange={(e) =>
                      setPolicyDraft({
                        ...policyDraft,
                        idleRoomTtlSeconds: e.target.value,
                      })
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/20 bg-black/45 px-3 py-2 text-base font-bold text-white outline-none focus:border-[#ffbe3d] disabled:cursor-not-allowed sm:text-sm"
                  />
                </div>
              </div>

              {!policyLocked && (
                <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSavePolicy()}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] font-display text-sm font-black text-[#0b0d12] shadow-lg disabled:opacity-50"
                  >
                    <span>{t('adminSavePolicyBtn')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResetPolicy()}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-white/25 bg-white/10 px-4 text-xs font-bold text-white hover:border-[#ffbe3d] disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t('adminResetPolicyBtn')}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'announce' && (
            <div className="space-y-3">
              <textarea
                rows={3}
                maxLength={240}
                value={announceDraft}
                onChange={(e) => setAnnounceDraft(e.target.value)}
                placeholder={t('adminAnnouncePlaceholder')}
                className="w-full rounded-2xl border border-white/20 bg-black/45 p-3.5 text-base font-semibold text-white placeholder:text-slate-400 outline-none focus:border-[#ffbe3d] sm:text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy || !announceDraft.trim()}
                  onClick={() => void handleBroadcast(announceDraft.trim())}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-white bg-gradient-to-r from-[#28d4f0] to-[#0284c7] font-display text-sm font-black text-white disabled:opacity-40"
                >
                  <Megaphone className="h-4 w-4" />
                  <span>{t('adminBroadcastBtn')}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleBroadcast(null)}
                  className="flex min-h-[44px] items-center justify-center rounded-2xl border border-red-400/50 bg-red-500/15 px-4 text-xs font-bold text-red-200 hover:bg-red-500/25 disabled:opacity-40"
                >
                  {t('adminClearAnnounceBtn')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
