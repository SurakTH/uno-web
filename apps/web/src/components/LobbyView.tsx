import { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Globe,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  MessageSquare,
  Play,
  QrCode,
  Share2,
  Shuffle,
  Sliders,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
  XOctagon,
} from 'lucide-react';
import type { BotDifficulty, HouseRules, NudgeBurst, SanitizedRoomState } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { canNativeShare, shareRoomInvite } from '../lib/share.ts';
import { ArenaBackdrop } from './ArenaBackdrop.tsx';
import { AvatarPortrait } from './AvatarPortrait.tsx';
import { ChatAndEmotes } from './ChatAndEmotes.tsx';
import { QrModal } from './QrModal.tsx';

interface LobbyViewProps {
  room: SanitizedRoomState;
  onUpdateRules: (rules: Partial<HouseRules>) => Promise<void>;
  onUpdateVisibility: (isPublic: boolean) => Promise<void>;
  onUpdatePassword: (password: string) => Promise<void>;
  onUpdateName: (name: string) => Promise<void>;
  onShuffleSeats: () => Promise<void>;
  onTransferHost: (targetId: string) => Promise<void>;
  onAddBot: (difficulty: BotDifficulty) => Promise<void>;
  onUpdateBotDifficulty: (targetId: string, difficulty: BotDifficulty) => Promise<void>;
  onRemovePlayer: (targetId: string) => Promise<void>;
  onToggleReady: () => Promise<void>;
  onStartGame: (force?: boolean) => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  onCloseRoom: () => Promise<void>;
  onSendChat: (text: string) => Promise<void>;
  nudge: NudgeBurst | null;
  onNudgePlayer: (targetId: string) => Promise<void>;
}

export function LobbyView({
  room,
  onUpdateRules,
  onUpdateVisibility,
  onUpdatePassword,
  onUpdateName,
  onShuffleSeats,
  onTransferHost,
  onAddBot,
  onUpdateBotDifficulty,
  onRemovePlayer,
  onToggleReady,
  onStartGame,
  onLeaveRoom,
  onCloseRoom,
  onSendChat,
  nudge,
  onNudgePlayer,
}: LobbyViewProps) {
  const { lang, t } = useI18n();
  const [copiedMode, setCopiedMode] = useState<'code' | 'link' | null>(null);
  const [botDiff, setBotDiff] = useState<BotDifficulty>('medium');
  const [qrOpen, setQrOpen] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<'mode' | 'rules' | 'chat'>('mode');
  const [mobileTab, setMobileTab] = useState<'players' | 'rules' | 'chat'>('players');
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [editingName, setEditingName] = useState(room.name);
  const [forceClicks, setForceClicks] = useState(0);
  const [nudgedIds, setNudgedIds] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setEditingName(room.name);
  }, [room.name]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Local draft strings for smooth numeric typing before blur/enter commit
  const [handDraft, setHandDraft] = useState(String(room.rules.startingHandSize));
  const [botSecDraft, setBotSecDraft] = useState(String(room.rules.botDelaySeconds ?? 3));
  const [timerDraft, setTimerDraft] = useState(String(room.rules.turnTimerSeconds));
  const [targetDraft, setTargetDraft] = useState(String(room.rules.targetScore));

  useEffect(() => {
    setHandDraft(String(room.rules.startingHandSize));
  }, [room.rules.startingHandSize]);
  useEffect(() => {
    setBotSecDraft(String(room.rules.botDelaySeconds ?? 3));
  }, [room.rules.botDelaySeconds]);
  useEffect(() => {
    setTimerDraft(String(room.rules.turnTimerSeconds));
  }, [room.rules.turnTimerSeconds]);
  useEffect(() => {
    setTargetDraft(String(room.rules.targetScore));
  }, [room.rules.targetScore]);

  useEffect(() => {
    if (forceClicks === 0) return;
    const id = setTimeout(() => setForceClicks(0), 4000);
    return () => clearTimeout(id);
  }, [forceClicks]);

  const me = room.players.find((p) => p.id === room.myPlayerId);
  const isHost = Boolean(me?.isHost);

  const nonHostHumans = room.players.filter((p) => !p.isBot && !p.isHost);
  const unreadyCount = nonHostHumans.filter((p) => !p.ready).length;

  useEffect(() => {
    if (unreadyCount === 0 && forceClicks > 0) {
      setForceClicks(0);
    }
  }, [unreadyCount, forceClicks]);

  const copyText = async (text: string, mode: 'code' | 'link') => {
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopiedMode(mode);
    if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedMode(null);
    }, 1800);
  };

  const runLobbyAction = (p: Promise<unknown>) => {
    setError(null);
    void p.catch((err: unknown) => {
      setError(t((err as Error)?.message || 'REQUEST_FAILED'));
    });
  };

  const inviteUrl = `${window.location.origin}/room/${room.code}${
    room.inviteToken ? `?k=${encodeURIComponent(room.inviteToken)}` : ''
  }`;

  const toggleRule = (
    key: keyof Pick<
      HouseRules,
      | 'noMercyMode'
      | 'flipMode'
      | 'flipShowOppositeSide'
      | 'wildTarget4'
      | 'botBanter'
      | 'chaosMode'
      | 'multiPlayNumbers'
      | 'jumpIn'
      | 'stackDraw2'
      | 'stackDraw4'
      | 'drawUntilPlayable'
      | 'sevenZeroSwap'
      | 'allowAutoPlay'
    >,
  ) => {
    if (!isHost) return;
    if (key === 'flipMode' && !room.rules.flipMode) {
      runLobbyAction(onUpdateRules({ flipMode: true, noMercyMode: false }));
      return;
    }
    if (key === 'noMercyMode' && !room.rules.noMercyMode) {
      runLobbyAction(onUpdateRules({ noMercyMode: true, flipMode: false }));
      return;
    }
    const curVal = key === 'botBanter' || key === 'flipShowOppositeSide'
      ? room.rules[key] !== false
      : Boolean(room.rules[key]);
    runLobbyAction(onUpdateRules({ [key]: !curVal }));
  };

  const applyPreset = (preset: 'classic' | 'flip' | 'nomercy' | 'chaos' | 'blitz' | 'bo3') => {
    if (!isHost) return;
    if (preset === 'classic') {
      runLobbyAction(onUpdateRules({
        flipMode: false,
        noMercyMode: false,
        stackDraw2: true,
        stackDraw4: false,
        drawUntilPlayable: false,
        sevenZeroSwap: false,
        multiPlayNumbers: false,
        jumpIn: false,
        chaosMode: false,
        startingHandSize: 7,
        botSpeed: 'normal',
        botDelaySeconds: 3,
        turnTimerSeconds: 30,
      }));
    } else if (preset === 'flip') {
      runLobbyAction(onUpdateRules({
        flipMode: true,
        noMercyMode: false,
        stackDraw2: true,
        stackDraw4: true,
        drawUntilPlayable: false,
        sevenZeroSwap: false,
        multiPlayNumbers: false,
        jumpIn: false,
        chaosMode: false,
        startingHandSize: 7,
        botSpeed: 'normal',
        botDelaySeconds: 3,
        turnTimerSeconds: 30,
      }));
    } else if (preset === 'nomercy') {
      runLobbyAction(onUpdateRules({
        flipMode: false,
        noMercyMode: true,
        stackDraw2: true,
        stackDraw4: true,
        drawUntilPlayable: false,
        sevenZeroSwap: true,
        multiPlayNumbers: true,
        jumpIn: false,
        chaosMode: false,
        startingHandSize: 7,
        botSpeed: 'normal',
        botDelaySeconds: 3,
        turnTimerSeconds: 30,
      }));
    } else if (preset === 'chaos') {
      runLobbyAction(onUpdateRules({
        flipMode: false,
        noMercyMode: false,
        stackDraw2: true,
        stackDraw4: true,
        drawUntilPlayable: false,
        sevenZeroSwap: true,
        multiPlayNumbers: true,
        jumpIn: true,
        chaosMode: true,
        startingHandSize: 7,
        botSpeed: 'normal',
        botDelaySeconds: 3,
        turnTimerSeconds: 30,
      }));
    } else if (preset === 'bo3') {
      runLobbyAction(onUpdateRules({
        flipMode: false,
        noMercyMode: false,
        seriesTargetWins: 2,
        targetScore: 0,
        stackDraw2: true,
        stackDraw4: true,
        wildTarget4: true,
        multiPlayNumbers: true,
        jumpIn: false,
        chaosMode: false,
        startingHandSize: 7,
        botSpeed: 'normal',
        botDelaySeconds: 2.5,
        turnTimerSeconds: 30,
      }));
    } else {
      runLobbyAction(onUpdateRules({
        flipMode: false,
        noMercyMode: false,
        stackDraw2: true,
        stackDraw4: true,
        multiPlayNumbers: true,
        jumpIn: true,
        chaosMode: false,
        startingHandSize: 5,
        botSpeed: 'fast',
        botDelaySeconds: 1.5,
        turnTimerSeconds: 15,
      }));
    }
  };

  const commitHand = () => {
    if (!isHost) return;
    const n = Number.parseInt(handDraft, 10);
    const val = Number.isFinite(n) ? Math.max(2, Math.min(12, n)) : 7;
    setHandDraft(String(val));
    if (val !== room.rules.startingHandSize) runLobbyAction(onUpdateRules({ startingHandSize: val }));
  };

  const commitBotSec = () => {
    if (!isHost) return;
    const n = Number.parseFloat(botSecDraft);
    const val = Number.isFinite(n) ? Math.max(0.5, Math.min(10, Math.round(n * 10) / 10)) : 3;
    setBotSecDraft(String(val));
    if (val !== (room.rules.botDelaySeconds ?? 3)) runLobbyAction(onUpdateRules({ botDelaySeconds: val }));
  };

  const commitTimer = () => {
    if (!isHost) return;
    const n = Number.parseInt(timerDraft, 10);
    const val = !Number.isFinite(n) || n <= 0 ? 0 : Math.max(5, Math.min(180, n));
    setTimerDraft(String(val));
    if (val !== room.rules.turnTimerSeconds) runLobbyAction(onUpdateRules({ turnTimerSeconds: val }));
  };

  const commitTarget = () => {
    if (!isHost) return;
    const n = Number.parseInt(targetDraft, 10);
    const val = !Number.isFinite(n) || n <= 0 ? 0 : Math.max(50, Math.min(2000, n));
    setTargetDraft(String(val));
    if (val !== room.rules.targetScore) runLobbyAction(onUpdateRules({ targetScore: val }));
  };

  const handleHostStartClick = async () => {
    setError(null);
    if (unreadyCount > 0 && forceClicks < 2) {
      setForceClicks((c) => c + 1);
      return;
    }
    const force = unreadyCount > 0;
    setForceClicks(0);
    try {
      await onStartGame(force);
    } catch (err) {
      setError(t((err as Error).message));
    }
  };

  const handleNudge = async (targetId: string) => {
    setError(null);
    try {
      await onNudgePlayer(targetId);
      setNudgedIds((prev) => ({ ...prev, [targetId]: true }));
      setTimeout(() => {
        setNudgedIds((prev) => {
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
      }, 10_000);
    } catch (err) {
      setError(t((err as Error).message));
    }
  };

  const ruleToggleItems = [
    ['flipMode', 'ruleFlipMode', 'ruleFlipModeDesc'],
    ...(room.rules.flipMode
      ? ([['flipShowOppositeSide', 'ruleFlipShowOpposite', 'ruleFlipShowOppositeDesc']] as const)
      : []),
    ['noMercyMode', 'ruleNoMercy', 'ruleNoMercyDesc'],
    ['wildTarget4', 'ruleWildTarget4', 'ruleWildTarget4Desc'],
    ['chaosMode', 'ruleChaosMode', 'ruleChaosModeDesc'],
    ['multiPlayNumbers', 'ruleMultiPlay', 'ruleMultiPlayDesc'],
    ['jumpIn', 'ruleJumpIn', 'ruleJumpInDesc'],
    ['stackDraw2', 'ruleStack2', 'ruleStack2Desc'],
    ['stackDraw4', 'ruleStack4', 'ruleStack4Desc'],
    ['drawUntilPlayable', 'ruleDrawUntil', 'ruleDrawUntilDesc'],
    ['sevenZeroSwap', 'ruleSevenZero', 'ruleSevenZeroDesc'],
    ['botBanter', 'ruleBotBanter', 'ruleBotBanterDesc'],
    ['allowAutoPlay', 'ruleAllowAutoPlay', 'ruleAllowAutoPlayDesc'],
  ] as const;

  const isRuleEnabled = (k: (typeof ruleToggleItems)[number][0]) =>
    k === 'botBanter' || k === 'flipShowOppositeSide'
      ? room.rules[k] !== false
      : Boolean(room.rules[k]);

  const activeRuleCount = ruleToggleItems.filter(([k]) => isRuleEnabled(k)).length;
  const team2v2Blocked = room.rules.gameMode === 'team2v2' && room.players.length !== 4;

  const activeBadges: string[] = [];
  if (room.rules.gameMode === 'team2v2') activeBadges.push('2v2');
  if (room.rules.seriesTargetWins === 2) activeBadges.push('Bo3 🏆');
  if (room.rules.seriesTargetWins === 3) activeBadges.push('Bo5 🏆');
  if (room.rules.flipMode) activeBadges.push('Flip 🌓');
  if (room.rules.noMercyMode) activeBadges.push('No Mercy');
  if (room.rules.wildTarget4) activeBadges.push('Target +4 🎯');
  if (room.rules.chaosMode) activeBadges.push('Chaos');
  if (room.rules.multiPlayNumbers) activeBadges.push('Combo');
  if (room.rules.jumpIn) activeBadges.push('Jump-In');
  activeBadges.push(t('cardsUnitBadge', { count: room.rules.startingHandSize }));
  activeBadges.push(t('botUnitBadge', { sec: room.rules.botDelaySeconds ?? 3 }));
  if (room.hasPassword) activeBadges.push('🔒 PIN');

  const botDelayVal = room.rules.botDelaySeconds ?? 3;

  return (
    <>
      <ArenaBackdrop activeColor="red" variant="lounge" />
      <main className="safe-x mx-auto max-w-6xl px-3 pt-4 pb-[calc(5.75rem+env(safe-area-inset-bottom))] sm:px-4 sm:pt-5 lg:pb-[max(2rem,env(safe-area-inset-bottom))]">
        {/* Nudge Toast for Unready Players */}
        {nudge && nudge.targetPlayerId === room.myPlayerId && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border-2 border-[#ffbe3d] bg-[#ffbe3d]/20 px-4 py-3 text-sm font-black text-[#ffe55c] shadow-xl">
            <span>{t('nudgedToast', { name: nudge.fromName })}</span>
            {!me?.ready && !isHost && (
              <button
                type="button"
                onClick={() => runLobbyAction(onToggleReady())}
                className="shrink-0 rounded-xl bg-[#ffbe3d] px-3 py-1.5 font-display text-xs font-black text-[#0b0d12]"
              >
                {t('readyUpBtn')}
              </button>
            )}
          </div>
        )}

        {/* Compact Room Header */}
        <div className="glass-panel mb-3.5 rounded-3xl px-4 py-3.5 sm:mb-5 sm:px-5 sm:py-4">
          {/* Row 1: Room Name + Status + Compact Manage/Leave */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {isHost ? (
                <input
                  type="text"
                  maxLength={32}
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  onBlur={() => {
                    if (editingName.trim() && editingName.trim() !== room.name) {
                      runLobbyAction(onUpdateName(editingName.trim()));
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                  className="min-w-0 flex-1 max-w-[210px] rounded-xl border border-white/15 bg-black/45 px-3 py-1 font-display text-sm font-black text-white outline-none focus:border-[#ffbe3d] sm:max-w-[260px] sm:text-base"
                />
              ) : (
                <span className="truncate font-display text-base font-black text-white sm:text-lg">
                  {room.name}
                </span>
              )}

              <span
                title={room.isPublic ? t('publicBadge') : t('privateBadge')}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                  room.isPublic
                    ? 'bg-[#28d4f0]/18 text-[#28d4f0]'
                    : 'bg-[#ffbe3d]/18 text-[#ffbe3d]'
                }`}
              >
                {room.isPublic ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                <span className="hidden sm:inline">
                  {room.isPublic ? t('publicBadge') : t('privateBadge')}
                </span>
              </span>

              {room.hasPassword && (
                <span
                  title={t('passwordLockedBadge')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-bold text-amber-200"
                >
                  <KeyRound className="h-3 w-3" />
                  <span className="hidden sm:inline">{t('passwordLockedBadge')}</span>
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {isHost && (
                <button
                  type="button"
                  onClick={() => setRoomMenuOpen(true)}
                  className="flex h-9 items-center gap-1.5 rounded-xl border border-[#ffbe3d]/40 bg-[#ffbe3d]/12 px-2.5 text-xs font-bold text-[#ffbe3d] whitespace-nowrap transition-colors hover:bg-[#ffbe3d]/20"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span>{t('lobbyManageRoom')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onLeaveRoom}
                title={t('leaveRoom')}
                aria-label={t('leaveRoom')}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-2.5 text-xs font-bold text-slate-200 whitespace-nowrap transition-colors hover:border-red-400/60 hover:text-red-200"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">{t('leaveRoom')}</span>
              </button>
            </div>
          </div>

          {/* Row 2: Single-Row Compact Invite Strip */}
          <div className={`mt-2.5 grid gap-1.5 sm:flex sm:flex-wrap sm:items-center ${canNativeShare() ? 'grid-cols-4' : 'grid-cols-3'}`}>
            <button
              type="button"
              onClick={() => copyText(room.code, 'code')}
              className="flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-[#ffbe3d]/35 bg-[#ffbe3d]/12 px-2.5 py-1 text-xs font-black text-[#ffbe3d] tabular-nums whitespace-nowrap hover:bg-[#ffbe3d]/20"
            >
              {copiedMode === 'code' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedMode === 'code' ? t('copied') : `#${room.code}`}</span>
            </button>
            <button
              type="button"
              onClick={() => copyText(inviteUrl, 'link')}
              className="flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-white/15 bg-black/40 px-2.5 py-1 text-xs font-bold text-white whitespace-nowrap hover:border-[#ffbe3d]"
            >
              {copiedMode === 'link' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Link2 className="h-3.5 w-3.5" />}
              <span className="truncate">{copiedMode === 'link' ? t('copied') : t('copyLink')}</span>
            </button>
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-white/15 bg-black/40 px-2.5 py-1 text-xs font-bold text-white whitespace-nowrap hover:border-[#28d4f0]"
            >
              <QrCode className="h-3.5 w-3.5 text-[#28d4f0]" />
              <span>{t('qrBtn')}</span>
            </button>
            {canNativeShare() && (
              <button
                type="button"
                onClick={() =>
                  void shareRoomInvite({
                    roomName: room.name,
                    roomCode: room.code,
                    inviteUrl,
                    lang,
                  })
                }
                className="flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-[#28d4f0]/35 bg-[#28d4f0]/15 px-2.5 py-1 text-xs font-bold text-[#28d4f0] whitespace-nowrap hover:bg-[#28d4f0]/25"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>{t('shareBtn')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile 3-Tab Switcher (< lg) */}
        <div className="glass-panel mb-3.5 grid grid-cols-3 gap-1 rounded-2xl p-1 text-xs font-bold lg:hidden">
          <button
            type="button"
            onClick={() => setMobileTab('players')}
            className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 transition-colors ${
              mobileTab === 'players' ? 'btn-primary-gold' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {t('lobbyMobileTabPlayers')} ({room.players.length}/8)
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileTab('rules');
              if (rightTab === 'chat') setRightTab('mode');
            }}
            className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 transition-colors ${
              mobileTab === 'rules' ? 'btn-primary-gold' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sliders className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {t('lobbyMobileTabRules')} ({activeRuleCount})
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileTab('chat');
              setRightTab('chat');
            }}
            className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 transition-colors ${
              mobileTab === 'chat' ? 'btn-primary-gold' : 'text-slate-300 hover:text-white'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t('chatTab')}</span>
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-400/50 bg-[#1f0b0d]/90 px-4 py-2.5 text-sm font-bold text-red-200">
            {error}
          </div>
        )}

        {/* Balanced 2-Column Lobby Workspace (Tabbed on Mobile < lg) */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Players & Desktop Start/Ready CTA */}
          <section
            className={`glass-panel flex-col justify-between space-y-4 rounded-3xl p-4 sm:p-5 lg:col-span-6 ${
              mobileTab === 'players' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-lg font-black text-white tabular-nums">
                    {t('playersTitle', { count: room.players.length })}
                  </h2>
                  {isHost && room.players.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => runLobbyAction(onShuffleSeats())}
                      className="flex items-center gap-1 rounded-xl border border-white/20 bg-black/45 px-2.5 py-1 text-xs font-bold text-slate-200 whitespace-nowrap hover:border-[#ffbe3d]"
                    >
                      <Shuffle className="h-3 w-3" />
                      <span>{t('shuffleSeats')}</span>
                    </button>
                  )}
                </div>

                {isHost && room.players.length < 8 && (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={botDiff}
                      onChange={(e) => setBotDiff(e.target.value as BotDifficulty)}
                      className="rounded-xl border border-white/20 bg-black/50 px-2 py-1.5 text-xs font-semibold text-white outline-none focus:border-[#ffbe3d]"
                    >
                      <option value="easy">{t('diffEasy')}</option>
                      <option value="medium">{t('diffMedium')}</option>
                      <option value="hard">{t('diffHard')}</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => runLobbyAction(onAddBot(botDiff))}
                      className="flex items-center gap-1 rounded-xl border border-white bg-gradient-to-r from-[#28d4f0] to-[#0284c7] px-3 py-1.5 font-display text-xs font-black text-white whitespace-nowrap shadow transition-transform hover:scale-105"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      <span>{t('addBotBtn')}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Players Grid */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                {room.players.map((player, idx) => {
                  const teamLabel =
                    room.rules.gameMode === 'team2v2' ? (idx % 2 === 0 ? 'A' : 'B') : null;
                  return (
                    <div
                      key={player.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/5 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <AvatarPortrait avatar={player.avatar} frame={player.avatarFrame} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-sm font-bold text-white">
                              {player.displayName}
                            </span>
                            {player.id === room.myPlayerId && (
                              <span className="shrink-0 text-[11px] font-bold text-[#ffbe3d]">
                                ({t('youTag')})
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#28d4f0]">
                            <span>
                              {player.isHost ? t('hostTag') : player.isBot ? t('botTag') : ''}
                            </span>
                            {!player.isHost && !player.isBot && (
                              <span
                                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[10px] font-black ${
                                  player.ready
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {player.ready ? (
                                  <>
                                    <CheckCircle2 className="h-2.5 w-2.5" />
                                    {t('readyYes')}
                                  </>
                                ) : (
                                  <>
                                    <Clock className="h-2.5 w-2.5" />
                                    {t('readyWait')}
                                  </>
                                )}
                              </span>
                            )}
                            {teamLabel && (
                              <span
                                className={`rounded px-1 text-[10px] font-black ${
                                  teamLabel === 'A'
                                    ? 'bg-[#28d4f0]/25 text-[#28d4f0]'
                                    : 'bg-[#f97316]/25 text-[#ffbe3d]'
                                }`}
                              >
                                {teamLabel === 'A' ? t('teamA') : t('teamB')}
                              </span>
                            )}
                            {player.wins > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[#ffbe3d] tabular-nums">
                                <Trophy className="h-3 w-3" />
                                {player.wins}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {player.isBot && isHost && (
                          <select
                            value={player.botDifficulty ?? 'medium'}
                            onChange={(e) =>
                              runLobbyAction(onUpdateBotDifficulty(player.id, e.target.value as BotDifficulty))
                            }
                            className="rounded-lg border border-white/20 bg-black/50 px-1 py-0.5 text-[11px] font-semibold text-white"
                          >
                            <option value="easy">{t('diffEasy')}</option>
                            <option value="medium">{t('diffMedium')}</option>
                            <option value="hard">{t('diffHard')}</option>
                          </select>
                        )}
                        {isHost && !player.isBot && !player.isHost && !player.ready && (
                          <button
                            type="button"
                            disabled={Boolean(nudgedIds[player.id])}
                            onClick={() => void handleNudge(player.id)}
                            title={nudgedIds[player.id] ? t('nudgeSent') : t('nudgeBtn')}
                            className={`rounded-lg p-1 transition-colors ${
                              nudgedIds[player.id]
                                ? 'text-emerald-300 opacity-75'
                                : 'text-amber-300 hover:bg-amber-500/20'
                            }`}
                          >
                            <BellRing className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {isHost && !player.isBot && player.id !== room.myPlayerId && (
                          <button
                            type="button"
                            onClick={() => runLobbyAction(onTransferHost(player.id))}
                            title={t('transferHost')}
                            className="rounded-lg p-1 text-slate-300 hover:bg-[#ffbe3d]/20 hover:text-[#ffbe3d]"
                          >
                            <Crown className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {isHost && player.id !== room.myPlayerId && (
                          <button
                            type="button"
                            onClick={() => runLobbyAction(onRemovePlayer(player.id))}
                            title={t('kickBtn')}
                            className="rounded-lg p-1 text-slate-300 hover:bg-red-500/25 hover:text-red-200"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 pt-2">
              {/* Active Rules Summary Strip */}
              <div className="flex flex-wrap gap-1.5">
                {activeBadges.map((b) => (
                  <span
                    key={b}
                    className="rounded-lg border border-white/15 bg-black/40 px-2 py-0.5 text-[11px] font-bold text-[#ffbe3d] whitespace-nowrap"
                  >
                    {b}
                  </span>
                ))}
              </div>

              {/* Desktop Start / Ready CTA (Mobile uses sticky bottom bar) */}
              <div className="hidden lg:block">
                {isHost ? (
                  <button
                    type="button"
                    disabled={room.players.length < 2 || team2v2Blocked}
                    onClick={() => void handleHostStartClick()}
                    className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 font-display text-sm font-black disabled:cursor-not-allowed disabled:opacity-40 sm:text-base ${
                      forceClicks === 2 ? 'btn-primary-crimson animate-pulse' : 'btn-primary-gold'
                    }`}
                  >
                    <Play className="h-5 w-5 shrink-0 fill-current" />
                    <span className="truncate px-2">
                      {team2v2Blocked
                        ? t('TEAM_2V2_REQUIRES_4')
                        : room.players.length < 2
                          ? t('needTwoPlayers')
                          : unreadyCount > 0
                            ? forceClicks === 0
                              ? t('startWaitReady', { count: unreadyCount })
                              : forceClicks === 1
                                ? t('forceStartTap2')
                                : t('forceStartTap1')
                            : t('startGameBtn')}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => runLobbyAction(onToggleReady())}
                    className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3 font-display text-base font-black ${
                      me?.ready
                        ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                        : 'btn-primary-cyan'
                    }`}
                  >
                    <CheckCircle2 className="h-5 w-5" />
                    <span>{me?.ready ? t('cancelReadyBtn') : t('readyUpBtn')}</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Right: Clean Settings & Chat */}
          <section
            className={`glass-panel rounded-3xl p-4 sm:p-5 lg:col-span-6 ${
              mobileTab === 'players' ? 'hidden lg:block' : 'block'
            }`}
          >
            <div
              className={`mb-4 grid gap-1 rounded-2xl border border-white/12 bg-black/45 p-1 text-xs font-bold ${
                mobileTab === 'chat' ? 'hidden lg:grid lg:grid-cols-3' : 'grid-cols-2 lg:grid-cols-3'
              }`}
            >
              <button
                type="button"
                onClick={() => setRightTab('mode')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 whitespace-nowrap transition-colors ${
                  rightTab === 'mode' ? 'btn-primary-gold' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>{t('lobbyTabMode')}</span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab('rules')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 whitespace-nowrap transition-colors ${
                  rightTab === 'rules' ? 'btn-primary-gold' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sliders className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {t('lobbyTabRules')} ({activeRuleCount})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab('chat')}
                className={`hidden items-center justify-center gap-1.5 rounded-xl py-2 whitespace-nowrap transition-colors lg:flex ${
                  rightTab === 'chat' ? 'btn-primary-gold' : 'text-slate-300 hover:text-white'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                <span>{t('chatTab')}</span>
              </button>
            </div>

            {rightTab === 'mode' && (
              <div className="space-y-2.5">
                {/* 4 Quick Presets */}
                {isHost && (
                  <div className="rounded-2xl border border-white/15 bg-black/35 p-3">
                    <div className="mb-2 text-xs font-bold text-slate-300">{t('presetsLabel')}</div>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                      <button
                        type="button"
                        onClick={() => applyPreset('classic')}
                        className="rounded-xl bg-white/10 py-1.5 text-xs font-bold text-white whitespace-nowrap hover:bg-[#ffbe3d] hover:text-[#0b0d12]"
                      >
                        {t('presetClassic')}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('flip')}
                        className="rounded-xl bg-pink-500/25 py-1.5 text-xs font-bold text-pink-200 whitespace-nowrap hover:bg-pink-500 hover:text-white"
                      >
                        {t('presetFlip')}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('nomercy')}
                        className="rounded-xl bg-red-500/25 py-1.5 text-xs font-bold text-red-200 whitespace-nowrap hover:bg-red-500 hover:text-white"
                      >
                        {t('presetNoMercy')}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('chaos')}
                        className="rounded-xl bg-purple-500/25 py-1.5 text-xs font-bold text-purple-200 whitespace-nowrap hover:bg-purple-500 hover:text-white"
                      >
                        {t('presetChaos')}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('blitz')}
                        className="rounded-xl bg-[#28d4f0]/20 py-1.5 text-xs font-bold text-[#28d4f0] whitespace-nowrap hover:bg-[#28d4f0] hover:text-[#0b0d12]"
                      >
                        {t('presetBlitz')}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('bo3')}
                        className="rounded-xl bg-[#ffbe3d]/20 py-1.5 text-xs font-bold text-[#ffbe3d] whitespace-nowrap hover:bg-[#ffbe3d] hover:text-[#0b0d12]"
                      >
                        {t('presetBo3')}
                      </button>
                    </div>
                  </div>
                )}

                {/* Full-Width Game Mode Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2.5">
                  <span className="text-xs font-bold text-white">{t('gameModeLabel')}</span>
                  <div className="flex gap-1.5">
                    {(
                      [
                        ['ffa', 'modeFfa'],
                        ['team2v2', 'modeTeam2v2'],
                      ] as const
                    ).map(([mode, labelKey]) => (
                      <button
                        key={mode}
                        type="button"
                        disabled={!isHost}
                        onClick={() => runLobbyAction(onUpdateRules({ gameMode: mode }))}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                          room.rules.gameMode === mode
                            ? 'bg-[#28d4f0] text-[#0b0d12]'
                            : 'bg-black/45 text-slate-300 hover:text-white'
                        }`}
                      >
                        {t(labelKey)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Starting Hand Size (Presets + Custom Number 2..12) */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2.5">
                  <span className="text-xs font-bold text-white">{t('startingHandLabel')}</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {([5, 7, 10] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        disabled={!isHost}
                        onClick={() => runLobbyAction(onUpdateRules({ startingHandSize: cnt }))}
                        className={`tabular-nums rounded-xl px-2.5 py-1 text-xs font-bold transition-colors ${
                          room.rules.startingHandSize === cnt
                            ? 'bg-[#ffbe3d] text-[#0b0d12]'
                            : 'bg-black/45 text-slate-300 hover:text-white'
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                    <div className="flex items-center gap-1 rounded-xl border border-white/20 bg-black/50 px-2 py-1">
                      <input
                        type="number"
                        min={2}
                        max={12}
                        disabled={!isHost}
                        value={handDraft}
                        onChange={(e) => setHandDraft(e.target.value)}
                        onBlur={commitHand}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitHand();
                        }}
                        aria-label={t('startingHandLabel')}
                        className="tabular-nums w-11 bg-transparent text-center text-xs font-black text-[#ffbe3d] outline-none disabled:opacity-60"
                      />
                      <span className="text-[11px] font-semibold text-slate-400">
                        {t('unitCards')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bot Speed (Presets + Custom Number 0.5..10s) */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2.5">
                  <span className="text-xs font-bold text-white">{t('ruleBotSpeed')}</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ['slow', 4.5, 'speedSlow'],
                        ['normal', 3, 'speedNormal'],
                        ['fast', 1.5, 'speedFast'],
                      ] as const
                    ).map(([speed, sec, labelKey]) => (
                      <button
                        key={speed}
                        type="button"
                        disabled={!isHost}
                        onClick={() =>
                          runLobbyAction(onUpdateRules({ botSpeed: speed, botDelaySeconds: sec }))
                        }
                        className={`rounded-xl px-2.5 py-1 text-xs font-bold whitespace-nowrap transition-colors ${
                          Math.abs(botDelayVal - sec) < 0.05
                            ? 'bg-[#28d4f0] text-[#0b0d12]'
                            : 'bg-black/45 text-slate-300 hover:text-white'
                        }`}
                      >
                        {t(labelKey)}
                      </button>
                    ))}
                    <div className="flex items-center gap-1 rounded-xl border border-white/20 bg-black/50 px-2 py-1">
                      <input
                        type="number"
                        min={0.5}
                        max={10}
                        step={0.5}
                        disabled={!isHost}
                        value={botSecDraft}
                        onChange={(e) => setBotSecDraft(e.target.value)}
                        onBlur={commitBotSec}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitBotSec();
                        }}
                        aria-label={t('ruleBotSpeed')}
                        className="tabular-nums w-11 bg-transparent text-center text-xs font-black text-[#28d4f0] outline-none disabled:opacity-60"
                      />
                      <span className="text-[11px] font-semibold text-slate-400">
                        {t('unitSec')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Turn Timer (Presets + Custom Number 0 or 5..180s) */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2.5">
                  <span className="text-xs font-bold text-white">{t('ruleTimer')}</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {([0, 15, 30, 60] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={!isHost}
                        onClick={() => runLobbyAction(onUpdateRules({ turnTimerSeconds: sec }))}
                        className={`tabular-nums rounded-xl px-2.5 py-1 text-xs font-bold whitespace-nowrap transition-colors ${
                          room.rules.turnTimerSeconds === sec
                            ? 'bg-[#ffbe3d] text-[#0b0d12]'
                            : 'bg-black/45 text-slate-300 hover:text-white'
                        }`}
                      >
                        {sec === 0 ? t('timerOff') : `${sec}`}
                      </button>
                    ))}
                    <div className="flex items-center gap-1 rounded-xl border border-white/20 bg-black/50 px-2 py-1">
                      <input
                        type="number"
                        min={0}
                        max={180}
                        disabled={!isHost}
                        value={timerDraft}
                        onChange={(e) => setTimerDraft(e.target.value)}
                        onBlur={commitTimer}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitTimer();
                        }}
                        aria-label={t('ruleTimer')}
                        className="tabular-nums w-11 bg-transparent text-center text-xs font-black text-[#ffbe3d] outline-none disabled:opacity-60"
                      />
                      <span className="text-[11px] font-semibold text-slate-400">
                        {t('unitSec')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Unified Match Format (Single / Bo3 / Bo5 / Points) */}
                <div className="space-y-2 rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{t('matchFormatLabel')}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'single', label: t('formatSingle'), active: !room.rules.seriesTargetWins && room.rules.targetScore === 0 },
                          { id: 'bo3', label: t('formatBo3'), active: room.rules.seriesTargetWins === 2 },
                          { id: 'bo5', label: t('formatBo5'), active: room.rules.seriesTargetWins === 3 },
                          { id: 'pts', label: t('formatPoints'), active: room.rules.targetScore > 0 },
                        ] as const
                      ).map((fmt) => (
                        <button
                          key={fmt.id}
                          type="button"
                          disabled={!isHost}
                          onClick={() => {
                            if (fmt.id === 'single') {
                              runLobbyAction(onUpdateRules({ seriesTargetWins: 0, targetScore: 0 }));
                            } else if (fmt.id === 'bo3') {
                              runLobbyAction(onUpdateRules({ seriesTargetWins: 2, targetScore: 0 }));
                            } else if (fmt.id === 'bo5') {
                              runLobbyAction(onUpdateRules({ seriesTargetWins: 3, targetScore: 0 }));
                            } else {
                              runLobbyAction(onUpdateRules({
                                seriesTargetWins: 0,
                                targetScore: room.rules.targetScore > 0 ? room.rules.targetScore : 200,
                              }));
                            }
                          }}
                          className={`rounded-xl px-2.5 py-1 text-xs font-bold whitespace-nowrap transition-colors ${
                            fmt.active
                              ? 'bg-[#ffbe3d] text-[#0b0d12]'
                              : 'bg-black/45 text-slate-300 hover:text-white'
                          }`}
                        >
                          {fmt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {room.rules.targetScore > 0 && (
                    <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-white/10 pt-2">
                      {([200, 500, 1000] as const).map((pts) => (
                        <button
                          key={pts}
                          type="button"
                          disabled={!isHost}
                          onClick={() => runLobbyAction(onUpdateRules({ targetScore: pts, seriesTargetWins: 0 }))}
                          className={`tabular-nums rounded-xl px-2.5 py-1 text-xs font-bold whitespace-nowrap transition-colors ${
                            room.rules.targetScore === pts
                              ? 'bg-[#28d4f0] text-[#0b0d12]'
                              : 'bg-black/45 text-slate-300 hover:text-white'
                          }`}
                        >
                          {pts}
                        </button>
                      ))}
                      <div className="flex items-center gap-1 rounded-xl border border-white/20 bg-black/50 px-2 py-1">
                        <input
                          type="number"
                          min={50}
                          max={2000}
                          step={50}
                          disabled={!isHost}
                          value={targetDraft}
                          onChange={(e) => setTargetDraft(e.target.value)}
                          onBlur={commitTarget}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitTarget();
                          }}
                          aria-label={t('targetScoreLabel')}
                          className="tabular-nums w-14 bg-transparent text-center text-xs font-black text-[#ffbe3d] outline-none disabled:opacity-60"
                        />
                        <span className="text-[11px] font-semibold text-slate-400">
                          {t('unitPts')}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {rightTab === 'rules' && (
              <div className="grid max-h-[420px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {ruleToggleItems.map(([key, labelKey, descKey]) => (
                  <label
                    key={key}
                    className={`flex items-start justify-between gap-2 rounded-2xl border p-3 transition-colors ${
                      isRuleEnabled(key)
                        ? 'border-[#ffbe3d]/60 bg-[#ffbe3d]/10'
                        : 'border-white/10 bg-white/5'
                    } ${isHost ? 'cursor-pointer hover:border-[#ffbe3d]' : 'opacity-80'}`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">{t(labelKey)}</div>
                      <div className="mt-0.5 text-[11px] leading-snug text-slate-300">
                        {t(descKey)}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!isHost}
                      checked={isRuleEnabled(key)}
                      onChange={() => toggleRule(key)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#ffbe3d]"
                    />
                  </label>
                ))}
              </div>
            )}

            {(rightTab === 'chat' || mobileTab === 'chat') && (
              <ChatAndEmotes
                chat={room.chat}
                eventLog={room.eventLog}
                onSendChat={onSendChat}
                inlineLobby
              />
            )}
          </section>
        </div>
      </main>

      {/* Mobile Sticky Bottom Start / Ready Bar (< lg) */}
      <div className="safe-x fixed right-0 bottom-0 left-0 z-30 border-t border-white/[0.10] bg-[#0c0e17]/92 pt-2.5 pb-[max(0.65rem,calc(env(safe-area-inset-bottom)-6px))] backdrop-blur-2xl lg:hidden">
        {isHost ? (
          <button
            type="button"
            disabled={room.players.length < 2 || team2v2Blocked}
            onClick={() => void handleHostStartClick()}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 font-display text-sm font-black disabled:cursor-not-allowed disabled:opacity-40 ${
              forceClicks === 2 ? 'btn-primary-crimson animate-pulse' : 'btn-primary-gold'
            }`}
          >
            <Play className="h-5 w-5 shrink-0 fill-current" />
            <span className="truncate px-2">
              {team2v2Blocked
                ? t('TEAM_2V2_REQUIRES_4')
                : room.players.length < 2
                  ? t('needTwoPlayers')
                  : unreadyCount > 0
                    ? forceClicks === 0
                      ? t('startWaitReady', { count: unreadyCount })
                      : forceClicks === 1
                        ? t('forceStartTap2')
                        : t('forceStartTap1')
                    : t('startGameBtn')}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => runLobbyAction(onToggleReady())}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 font-display text-base font-black ${
              me?.ready
                ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                : 'btn-primary-cyan'
            }`}
          >
            <CheckCircle2 className="h-5 w-5" />
            <span>{me?.ready ? t('cancelReadyBtn') : t('readyUpBtn')}</span>
          </button>
        )}
      </div>

      {/* Host Room Management Bottom Sheet / Modal */}
      {roomMenuOpen && isHost && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setRoomMenuOpen(false)}
        >
          <div
            className="w-full touch-pan-y overscroll-contain rounded-t-3xl border-t-2 border-x-2 border-white/20 bg-[#10131e]/96 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-sm sm:rounded-3xl sm:border-2 sm:pb-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-[#ffbe3d]" />
                <h3 className="font-display text-base font-black text-white">
                  {t('lobbyManageRoom')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRoomMenuOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setRoomMenuOpen(false);
                  runLobbyAction(onUpdateVisibility(!room.isPublic));
                }}
                className="flex min-h-[46px] w-full items-center justify-between rounded-2xl border border-white/15 bg-white/[0.05] px-4 text-sm font-bold text-white hover:border-[#28d4f0]"
              >
                <span className="flex items-center gap-2.5">
                  {room.isPublic ? (
                    <Globe className="h-4 w-4 text-[#28d4f0]" />
                  ) : (
                    <Lock className="h-4 w-4 text-[#ffbe3d]" />
                  )}
                  <span>{room.isPublic ? t('publicRoom') : t('privateRoom')}</span>
                </span>
                <span className="text-xs text-slate-400">
                  {room.isPublic ? t('publicBadge') : t('privateBadge')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRoomMenuOpen(false);
                  setPasswordDraft('');
                  setPasswordError(null);
                  setPasswordModalOpen(true);
                }}
                className="flex min-h-[46px] w-full items-center justify-between rounded-2xl border border-white/15 bg-white/[0.05] px-4 text-sm font-bold text-white hover:border-[#ffbe3d]"
              >
                <span className="flex items-center gap-2.5">
                  <KeyRound className="h-4 w-4 text-[#ffbe3d]" />
                  <span>{t('setPasswordBtn')}</span>
                </span>
                {room.hasPassword && (
                  <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[11px] text-amber-200">
                    {t('passwordLockedBadge')}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setRoomMenuOpen(false);
                  setConfirmCloseOpen(true);
                }}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-red-400/40 bg-red-500/15 text-sm font-bold text-red-200 hover:bg-red-500/25"
              >
                <XOctagon className="h-4 w-4" />
                <span>{t('closeRoomBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <QrModal
        open={qrOpen}
        roomCode={room.code}
        inviteToken={room.inviteToken}
        hasPassword={room.hasPassword}
        onClose={() => setQrOpen(false)}
      />

      {/* Host Room Password Modal */}
      {passwordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPasswordError(null);
              void onUpdatePassword(passwordDraft)
                .then(() => setPasswordModalOpen(false))
                .catch((err: unknown) => setPasswordError(t((err as Error)?.message || 'REQUEST_FAILED')));
            }}
            className="w-full max-w-sm rounded-3xl border-2 border-[#ffbe3d]/60 bg-[#10131e] p-6 shadow-2xl"
          >
            <h3 className="font-display text-lg font-black text-white">{t('setPasswordTitle')}</h3>
            <p className="mt-1 text-xs text-slate-300">{t('setPasswordDesc')}</p>
            {passwordError && (
              <div className="mt-2 rounded-xl border border-red-400/50 bg-red-500/15 px-3 py-1.5 text-xs font-bold text-red-200">
                {passwordError}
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
              maxLength={16}
              value={passwordDraft}
              onChange={(e) => setPasswordDraft(e.target.value)}
              placeholder={t('roomPasswordInputPlaceholder')}
              className="mt-4 w-full rounded-xl border border-white/25 bg-black/50 px-3.5 py-2.5 text-base tracking-wider text-white outline-none focus:border-[#ffbe3d] sm:text-sm"
            />
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setPasswordModalOpen(false)}
                className="flex-1 rounded-xl border border-white/20 bg-white/10 py-2 text-xs font-bold text-white"
              >
                {t('cancelBtn')}
              </button>
              {room.hasPassword && (
                <button
                  type="button"
                  onClick={() => {
                    setPasswordError(null);
                    void onUpdatePassword('')
                      .then(() => setPasswordModalOpen(false))
                      .catch((err: unknown) => setPasswordError(t((err as Error)?.message || 'REQUEST_FAILED')));
                  }}
                  className="flex-1 rounded-xl bg-red-600/80 py-2 text-xs font-bold text-white hover:bg-red-500"
                >
                  {t('clearPasswordBtn')}
                </button>
              )}
              <button
                type="submit"
                className="flex-1 rounded-xl bg-gradient-to-r from-[#ffbe3d] to-[#f97316] py-2 font-display text-xs font-black text-[#0b0d12]"
              >
                {t('saveBtn')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Close Room Modal */}
      {confirmCloseOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border-2 border-red-400/60 bg-[#10131e] p-6 text-center shadow-2xl">
            <h3 className="font-display text-xl font-black text-white">{t('confirmCloseRoomTitle')}</h3>
            <p className="mt-2 text-sm text-slate-300">{t('confirmCloseRoomDesc')}</p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmCloseOpen(false)}
                className="flex-1 rounded-xl border border-white/25 bg-white/10 py-2.5 text-sm font-bold text-white"
              >
                {t('cancelBtn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmCloseOpen(false);
                  runLobbyAction(onCloseRoom());
                }}
                className="flex-1 rounded-xl bg-red-600 py-2.5 font-display text-sm font-black text-white hover:bg-red-500"
              >
                {t('closeRoomBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
