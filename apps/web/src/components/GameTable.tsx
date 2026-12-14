import { useEffect, useRef, useState } from 'react';
import { Bot, Check, Crown, Eye, Flag, Info, Link2, Lock, Pause, Play, UserX, Volume2, X, XOctagon, Zap } from 'lucide-react';
import type { Card, CardColor, EmoteBurst, SanitizedRoomState, SoundboardBurst, SoundboardKey, TauntBurst } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { useMobileDisplay } from '../hooks/useMobileDisplay.ts';
import { usePreferences } from '../lib/preferences.tsx';
import { triggerHaptic } from '../lib/haptics.ts';
import { soundEngine } from '../lib/sound.ts';
import { ArenaBackdrop } from './ArenaBackdrop.tsx';
import { ArenaCenter, type SeatDirection } from './ArenaCenter.tsx';
import { SwapTargetModal, Target4Modal, Wild4Prompt, WildColorModal } from './ActionOverlays.tsx';
import { ChaosEventSpotlight } from './ChaosEventSpotlight.tsx';
import { ChatAndEmotes } from './ChatAndEmotes.tsx';
import { OpponentSeat } from './OpponentSeat.tsx';
import { PlayerHand } from './PlayerHand.tsx';
import { QrModal } from './QrModal.tsx';
import { RulesModal } from './RulesModal.tsx';
import { SettingsButton, SettingsModal } from './SettingsModal.tsx';
import { SpectatorBanner } from './SpectatorBanner.tsx';
import { UnoCard } from './UnoCard.tsx';
import { WinnerModal } from './WinnerModal.tsx';

interface GameTableProps {
  room: SanitizedRoomState;
  hasTopBanner?: boolean;
  emotes: EmoteBurst[];
  taunts: TauntBurst[];
  soundboard: SoundboardBurst | null;
  muted: boolean;
  onToggleMute: () => void;
  onTogglePause: () => Promise<void>;
  onEndGame: () => Promise<void>;
  onCloseRoom: () => Promise<void>;
  onKickMidGame: (targetId: string) => Promise<void>;
  onPlayCard: (cardId: string, chosenColor?: CardColor) => Promise<void>;
  onPlayCards: (cardIds: string[], chosenColor?: CardColor) => Promise<void>;
  onJumpIn: (cardId: string) => Promise<void>;
  onToggleAutoPlay: (enabled: boolean) => Promise<void>;
  onDrawCard: () => Promise<void>;
  onPassTurn: () => Promise<void>;
  onChooseColor: (color: CardColor) => Promise<void>;
  onChooseSwap: (targetId: string) => Promise<void>;
  onChooseTarget4: (color: CardColor, targetId: string) => Promise<void>;
  onRespondWild4: (action: 'accept' | 'challenge') => Promise<void>;
  onCallUno: () => Promise<void>;
  onCatchUno: (targetId: string) => Promise<void>;
  onToggleSpectatorQueue: (wants: boolean) => Promise<void>;
  onCheerPlayer: (targetPlayerId: string | null) => Promise<void>;
  onPredictWinner: (targetPlayerId: string) => Promise<void>;
  onRematch: () => Promise<void>;
  onReturnLobby: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  onSendChat: (text: string) => Promise<void>;
  onSendEmote: (emoji: string) => Promise<void>;
  onSendTaunt: (phraseKey: string) => Promise<void>;
  onSendSoundboard: (sound: SoundboardKey) => Promise<void>;
}

const COLOR_DOT: Record<CardColor, string> = {
  red: 'bg-[#e52521]',
  blue: 'bg-[#0074e4]',
  green: 'bg-[#2fb327]',
  yellow: 'bg-[#f7b900]',
};

const DARK_COLOR_DOT: Record<CardColor, string> = {
  red: 'bg-[#db2777]',
  blue: 'bg-[#14b8a6]',
  green: 'bg-[#9333ea]',
  yellow: 'bg-[#f97316]',
};

export function GameTable({
  room,
  hasTopBanner = false,
  emotes,
  taunts,
  soundboard,
  muted,
  onToggleMute,
  onTogglePause,
  onEndGame,
  onCloseRoom,
  onKickMidGame,
  onPlayCard,
  onPlayCards,
  onJumpIn,
  onToggleAutoPlay,
  onDrawCard,
  onPassTurn,
  onChooseColor,
  onChooseSwap,
  onChooseTarget4,
  onRespondWild4,
  onCallUno,
  onCatchUno,
  onToggleSpectatorQueue,
  onCheerPlayer,
  onPredictWinner,
  onRematch,
  onReturnLobby,
  onLeaveRoom,
  onSendChat,
  onSendEmote,
  onSendTaunt,
  onSendSoundboard,
}: GameTableProps) {
  const { t } = useI18n();
  const {
    wakeLockEnabled,
    setWakeLockEnabled,
    turnNotifications,
  } = usePreferences();
  const {
    canFullscreen,
    isFullscreen,
    toggleFullscreen,
    wakeLockSupported,
  } = useMobileDisplay({ active: true, wakeLockEnabled });

  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [showTurnFlash, setShowTurnFlash] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [hostMenuOpen, setHostMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [chaosInfoOpen, setChaosInfoOpen] = useState(false);
  const [flipBanner, setFlipBanner] = useState<'dark' | 'light' | null>(null);
  const [confirmAction, setConfirmAction] = useState<'end' | 'close' | null>(null);
  const [showPartnerPeek, setShowPartnerPeek] = useState(false);
  const [inspectedOppId, setInspectedOppId] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [lastPlayOrigin, setLastPlayOrigin] = useState<SeatDirection>('top');
  const [drawFly, setDrawFly] = useState<{ key: number; target: SeatDirection } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const actionErrorTimerRef = useRef<number | null>(null);
  const copyInviteTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (actionErrorTimerRef.current !== null) clearTimeout(actionErrorTimerRef.current);
      if (copyInviteTimerRef.current !== null) clearTimeout(copyInviteTimerRef.current);
    };
  }, []);

  const runAction = (p: Promise<unknown>) => {
    void p.catch((err: unknown) => {
      const msg = (err as Error)?.message || 'REQUEST_FAILED';
      setActionError(t(msg));
      if (actionErrorTimerRef.current !== null) clearTimeout(actionErrorTimerRef.current);
      actionErrorTimerRef.current = window.setTimeout(() => {
        actionErrorTimerRef.current = null;
        setActionError(null);
      }, 3000);
    });
  };

  const game = room.game;
  const prevTurnOwnerRef = useRef<string | null>(null);
  const prevTopCardIdRef = useRef<string | null>(null);
  const prevFlipSeqRef = useRef<number>(game?.flipSeq ?? 0);
  const prevCountsRef = useRef<Record<string, number>>({});
  const wasMyTurnRef = useRef(false);
  const lastTickSecRef = useRef<number | null>(null);

  const currentPlayer = game ? room.players[game.currentPlayerIndex] : undefined;
  const isMyTurn = Boolean(game && !room.isSpectator && currentPlayer?.id === room.myPlayerId);

  const opponents = room.players.filter((p) => p.id !== room.myPlayerId);
  const leftOpponents =
    opponents.length === 2
      ? [opponents[0]]
      : opponents.length >= 3
        ? [opponents[0]]
        : [];
  const rightOpponents =
    opponents.length === 2
      ? [opponents[1]]
      : opponents.length >= 3
        ? [opponents[opponents.length - 1]]
        : [];

  const getSeatDirection = (playerId: string | null): SeatDirection => {
    if (!playerId) return 'top';
    if (playerId === room.myPlayerId) return 'bottom';
    if (leftOpponents.some((p) => p.id === playerId)) return 'left';
    if (rightOpponents.some((p) => p.id === playerId)) return 'right';
    return 'top';
  };

  // Turn countdown timer + final 5s tick sound (freezes when paused)
  useEffect(() => {
    if (game?.paused) {
      setSecondsLeft(
        game.pausedRemainingMs !== null ? Math.max(0, Math.ceil(game.pausedRemainingMs / 1000)) : null,
      );
      return;
    }
    if (!game?.turnDeadlineMs) {
      setSecondsLeft(null);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((game.turnDeadlineMs! - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (isMyTurn && rem > 0 && rem <= 5 && lastTickSecRef.current !== rem) {
        lastTickSecRef.current = rem;
        soundEngine.play('timerTick');
      }
    };
    lastTickSecRef.current = null;
    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [game?.paused, game?.pausedRemainingMs, game?.turnDeadlineMs, game?.turnSeq, isMyTurn]);

  // "YOUR TURN!" flash banner + chime + mobile haptic + browser notification
  useEffect(() => {
    if (isMyTurn && !wasMyTurnRef.current && game?.phase === 'playing') {
      setShowTurnFlash(true);
      soundEngine.play('yourTurn');
      navigator.vibrate?.([35, 30, 35]);

      let activeNotif: Notification | null = null;
      if (
        typeof document !== 'undefined' &&
        document.hidden &&
        turnNotifications &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          activeNotif = new Notification(t('notifYourTurnTitle'), {
            body: t('notifYourTurnBody', { code: room.code }),
            tag: 'uno-your-turn',
          });
          activeNotif.onclick = () => {
            window.focus();
            activeNotif?.close();
          };
        } catch {
          // Ignore notification errors in restricted contexts
        }
      }

      const onVis = () => {
        if (!document.hidden) activeNotif?.close();
      };
      document.addEventListener('visibilitychange', onVis);

      const timer = setTimeout(() => setShowTurnFlash(false), 1200);
      wasMyTurnRef.current = true;
      return () => {
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', onVis);
        activeNotif?.close();
      };
    }
    setShowTurnFlash(false);
    wasMyTurnRef.current = isMyTurn;
  }, [isMyTurn, game?.phase, turnNotifications, room.code, t]);

  useEffect(() => {
    const defaultTitle = 'UNO Tabletop';
    if (!isMyTurn || game?.phase === 'finished') {
      document.title = defaultTitle;
      return;
    }
    let flip = false;
    const id = setInterval(() => {
      if (document.hidden) {
        flip = !flip;
        document.title = flip ? t('tabTitleYourTurn') : defaultTitle;
      } else {
        document.title = defaultTitle;
      }
    }, 900);
    return () => {
      clearInterval(id);
      document.title = defaultTitle;
    };
  }, [isMyTurn, game?.phase, t]);

  // UNO Flip! Side Switch Banner
  useEffect(() => {
    const seq = game?.flipSeq ?? 0;
    if (seq > prevFlipSeqRef.current) {
      prevFlipSeqRef.current = seq;
      setFlipBanner(game?.flipSide === 'dark' ? 'dark' : 'light');
      const id = setTimeout(() => setFlipBanner(null), 2200);
      return () => clearTimeout(id);
    }
    prevFlipSeqRef.current = seq;
  }, [game?.flipSeq, game?.flipSide]);

  // Reset card-count diff tracker on new round / rematch
  useEffect(() => {
    prevCountsRef.current = {};
    prevTopCardIdRef.current = null;
  }, [room.roundNumber, room.status]);

  // Directional throw & draw fly tracking
  useEffect(() => {
    if (!game) return;
    if (game.topCard.id !== prevTopCardIdRef.current) {
      setLastPlayOrigin(getSeatDirection(prevTurnOwnerRef.current));
      prevTopCardIdRef.current = game.topCard.id;
    }
    prevTurnOwnerRef.current = currentPlayer?.id ?? null;

    for (const p of room.players) {
      const prevCnt = prevCountsRef.current[p.id];
      if (prevCnt !== undefined && p.cardCount > prevCnt) {
        setDrawFly({ key: Date.now() + Math.random(), target: getSeatDirection(p.id) });
        break;
      }
    }
    const nextCounts: Record<string, number> = {};
    for (const p of room.players) {
      nextCounts[p.id] = p.cardCount;
    }
    prevCountsRef.current = nextCounts;
  }, [game?.turnSeq, game?.topCard?.id]);

  const me = room.players.find((p) => p.id === room.myPlayerId);
  const partner = room.partnerId ? room.players.find((p) => p.id === room.partnerId) : undefined;
  const mySpectator = room.spectators.find((s) => s.id === room.myPlayerId);
  const winner = game ? room.players.find((p) => p.id === game.winnerId) : undefined;

  const canPass = Boolean(
    game &&
      isMyTurn &&
      game.phase === 'playing' &&
      game.hasDrawnThisTurn &&
      !room.rules.drawUntilPlayable,
  );
  const canCallUno = Boolean(
    game &&
      !room.isSpectator &&
      me &&
      !me.calledUno &&
      game.phase !== 'finished' &&
      ((isMyTurn &&
        room.myHand.length === 2 &&
        (game.phase === 'playing' ||
          (game.phase === 'awaiting_wild4_response' && room.playableCardIds.length > 0))) ||
        room.myHand.length === 1),
  );

  const canDraw = Boolean(
    game &&
      isMyTurn &&
      game.phase === 'playing' &&
      (!game.hasDrawnThisTurn || room.rules.drawUntilPlayable || game.pendingDraw > 0),
  );

  // Desktop Keyboard Shortcuts (Space=Draw, U=UNO, P=Pass, Esc=Close Overlays)
  useEffect(() => {
    const anyOverlayOpen =
      rulesOpen ||
      qrOpen ||
      hostMenuOpen ||
      settingsOpen ||
      chaosInfoOpen ||
      Boolean(inspectedOppId) ||
      Boolean(confirmAction);

    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        setRulesOpen(false);
        setQrOpen(false);
        setHostMenuOpen(false);
        setSettingsOpen(false);
        setChaosInfoOpen(false);
        setInspectedOppId(null);
        setConfirmAction(null);
        return;
      }
      if (!game || game.phase !== 'playing' || game.paused || anyOverlayOpen) return;
      if (e.code === 'Space' && canDraw) {
        e.preventDefault();
        runAction(onDrawCard());
      } else if ((e.key === 'u' || e.key === 'U') && canCallUno) {
        runAction(onCallUno());
      } else if ((e.key === 'p' || e.key === 'P') && canPass) {
        runAction(onPassTurn());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    game,
    canDraw,
    canCallUno,
    canPass,
    rulesOpen,
    qrOpen,
    hostMenuOpen,
    settingsOpen,
    chaosInfoOpen,
    inspectedOppId,
    confirmAction,
    onDrawCard,
    onCallUno,
    onPassTurn,
  ]);

  if (!game) return null;

  const drawPromptActive = canDraw && (room.playableCardIds.length === 0 || game.pendingDraw > 0);
  const bannedColor =
    game.activeDisruption?.type === 'ban_color' ? game.activeDisruption.bannedColor : undefined;

  const topOpponents =
    opponents.length === 1
      ? opponents
      : opponents.length === 2
        ? []
        : opponents.slice(1, opponents.length - 1);

  const timerPct =
    secondsLeft !== null && room.rules.turnTimerSeconds > 0
      ? Math.max(0, Math.min(100, (secondsLeft / room.rules.turnTimerSeconds) * 100))
      : 0;

  const handleCardClick = (card: Card) => {
    runAction(onPlayCard(card.id));
  };

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}/room/${room.code}${
      room.inviteToken ? `?k=${encodeURIComponent(room.inviteToken)}` : ''
    }`;
    await navigator.clipboard.writeText(url).catch(() => undefined);
    setCopiedInvite(true);
    if (copyInviteTimerRef.current !== null) clearTimeout(copyInviteTimerRef.current);
    copyInviteTimerRef.current = window.setTimeout(() => {
      copyInviteTimerRef.current = null;
      setCopiedInvite(false);
    }, 1800);
  };

  const darkSide = game.flipSide === 'dark';
  const bannedColorLabel = bannedColor
    ? t(
        darkSide
          ? `color${
              bannedColor === 'red'
                ? 'Pink'
                : bannedColor === 'blue'
                  ? 'Teal'
                  : bannedColor === 'yellow'
                    ? 'Orange'
                    : 'Purple'
            }`
          : `color${bannedColor.charAt(0).toUpperCase()}${bannedColor.slice(1)}`,
      )
    : '';
  const colorDotCls = (darkSide ? DARK_COLOR_DOT : COLOR_DOT)[game.activeColor];

  return (
    <div className="relative flex h-full min-h-0 flex-1 w-full touch-none overscroll-none flex-col justify-between overflow-hidden select-none">
      <ArenaBackdrop activeColor={game.activeColor} darkSide={darkSide} />
      <ChaosEventSpotlight event={game.lastDisruptionEvent} darkSide={darkSide} />

      {flipBanner && (
        <div className="animate-turn-flash pointer-events-none fixed top-[calc(8.5rem+env(safe-area-inset-top))] left-1/2 z-40 -translate-x-1/2">
          <div
            className={`rounded-full border-2 border-white px-5 py-1.5 font-display text-sm font-black shadow-2xl sm:text-lg ${
              flipBanner === 'dark'
                ? 'bg-gradient-to-r from-[#db2777] via-[#9333ea] to-[#14b8a6] text-white'
                : 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
            }`}
          >
            {flipBanner === 'dark' ? t('flipDarkBanner') : t('flipLightBanner')}
          </div>
        </div>
      )}

      {/* 4-Edge Unmistakable Golden / Urgent Turn Frame */}
      {isMyTurn && game.phase !== 'finished' && (
        <div
          className={`pointer-events-none absolute inset-0 z-30 ${
            secondsLeft !== null && secondsLeft <= 5 ? 'turn-frame-urgent' : 'turn-frame-gold'
          }`}
          aria-hidden="true"
        />
      )}

      {/* Top HUD Row */}
      <div
        className={`landscape-compact-hud relative z-30 flex items-start justify-between gap-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:pl-[max(1.25rem,env(safe-area-inset-left))] sm:pr-[max(1.25rem,env(safe-area-inset-right))] ${
          hasTopBanner
            ? 'pt-2 sm:pt-3'
            : 'pt-[max(0.625rem,env(safe-area-inset-top))] sm:pt-[max(0.85rem,env(safe-area-inset-top))]'
        }`}
      >
        {/* Top-Left Dark Glass HUD Pill + Chaos Disruption Pill */}
        <div className="flex flex-col gap-1">
          <div className="relative overflow-hidden rounded-2xl border border-white/20 bg-[#0d101a]/88 px-3 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md sm:px-3.5">
            <div className="flex items-center gap-2">
              <span
                className={`h-3 w-3 shrink-0 rounded-full border border-white sm:h-3.5 sm:w-3.5 ${colorDotCls}`}
              />
              <span className="max-w-[135px] truncate text-xs font-bold text-white sm:max-w-none sm:text-sm">
                {isMyTurn ? (
                  <span className="text-[#ffbe3d]">{t('yourTurn')}</span>
                ) : (
                  <span>{t('turnOf', { name: currentPlayer?.displayName ?? '' })}</span>
                )}
              </span>
              {secondsLeft !== null && game.phase !== 'finished' && (
                <span
                  className={`tabular-nums rounded-full px-1.5 py-0.5 text-[11px] font-black sm:px-2 sm:text-xs ${
                    secondsLeft <= 5 ? 'bg-red-500 text-white' : 'bg-white/15 text-[#ffbe3d]'
                  }`}
                >
                  {secondsLeft}s
                </span>
              )}
            </div>

            {secondsLeft !== null && game.phase !== 'finished' && (
              <div className="absolute right-0 bottom-0 left-0 h-1 bg-white/10">
                <div
                  className={`h-full transition-[width] duration-250 ease-linear ${
                    secondsLeft <= 5
                      ? 'bg-red-500'
                      : secondsLeft <= 10
                        ? 'bg-[#ffbe3d]'
                        : 'bg-emerald-400'
                  }`}
                  style={{ width: `${timerPct}%` }}
                />
              </div>
            )}
          </div>

          {/* Chaos Disruption Status Pill (Tappable for Clear Details!) */}
          {room.rules.chaosMode && (
            <div className="relative flex flex-col gap-0.5 pl-0.5">
              {game.activeDisruption ? (
                <button
                  type="button"
                  onClick={() => setChaosInfoOpen((v) => !v)}
                  className="inline-flex w-fit items-center gap-1.5 rounded-full border-2 border-white/75 bg-[#10131e]/92 px-3 py-1 text-[11px] font-black text-[#ffbe3d] shadow-lg transition-transform hover:scale-[1.02] sm:text-xs"
                >
                  {game.activeDisruption.type === 'ban_color' ? (
                    <>
                      <Lock className="h-3.5 w-3.5 shrink-0 text-red-400" />
                      <span>
                        {t('disruptionBanColor', {
                          color: bannedColorLabel,
                          turns: game.activeDisruption.turnsRemaining,
                        })}
                      </span>
                    </>
                  ) : (
                    <>
                      <Zap className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>
                        {t('disruptionDoubleDraw', {
                          turns: game.activeDisruption.turnsRemaining,
                        })}
                      </span>
                    </>
                  )}
                  <Info className="h-3 w-3 opacity-70" />
                </button>
              ) : (
                <div
                  className={`inline-flex w-fit items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    game.turnsUntilDisruption === 1
                      ? 'animate-pulse border-amber-400 bg-amber-500/25 text-amber-200'
                      : 'border-white/25 bg-black/55 text-[#ffbe3d]'
                  }`}
                >
                  {game.turnsUntilDisruption === 1
                    ? t('chaosWarnNextTurn')
                    : t('nextDisruptionTurns', { turns: game.turnsUntilDisruption })}
                </div>
              )}

              {chaosInfoOpen && game.activeDisruption && (
                <div
                  onClick={() => setChaosInfoOpen(false)}
                  className="absolute top-8 left-0 z-40 w-64 rounded-2xl border-2 border-[#ffbe3d]/60 bg-[#10131e]/98 p-3 text-xs shadow-2xl"
                >
                  <div className="font-display font-black text-[#ffbe3d]">
                    {t(`chaosTitle_${game.activeDisruption.type}`)}
                  </div>
                  <div className="mt-1 text-slate-200">
                    {t(`chaosDesc_${game.activeDisruption.type}`, {
                      color: bannedColorLabel,
                      turns: game.activeDisruption.turnsRemaining,
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5 pl-1 text-[11px] font-semibold text-white/90 drop-shadow sm:text-xs">
            <span className="tabular-nums rounded-md border border-white/20 bg-black/55 px-2 py-0.5">
              {room.code}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              title={t('copyLink')}
              className="flex items-center gap-1 rounded-md border border-white/20 bg-black/55 px-2 py-0.5 text-white hover:border-[#ffbe3d]"
            >
              {copiedInvite ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Link2 className="h-3 w-3" />
              )}
              <span className="hidden sm:inline">
                {copiedInvite ? t('copied') : t('copyLink')}
              </span>
            </button>
            {Boolean(room.rules.seriesTargetWins && room.rules.seriesTargetWins > 0) && (
              <div className="flex items-center gap-1 rounded-xl border border-[#ffbe3d]/45 bg-[#ffbe3d]/15 px-2.5 py-1 text-[11px] font-black text-[#ffbe3d] shadow-md backdrop-blur-md">
                <span className="tabular-nums">
                  {t('seriesScorePill', {
                    bestOf: room.rules.seriesTargetWins === 3 ? 5 : 3,
                    round: room.roundNumber,
                    wins:
                      room.rules.gameMode === 'team2v2' && room.teamSeriesWins
                        ? Math.max(room.teamSeriesWins.A, room.teamSeriesWins.B)
                        : Math.max(0, ...room.players.map((p) => p.seriesWins ?? 0)),
                    target: room.rules.seriesTargetWins ?? 0,
                  })}
                </span>
              </div>
            )}
            {partner && (
              <button
                type="button"
                onClick={() => setShowPartnerPeek((v) => !v)}
                className={`flex items-center gap-1 rounded-md border px-2 py-0.5 font-bold ${
                  showPartnerPeek
                    ? 'border-[#28d4f0] bg-[#28d4f0] text-[#0b0d12]'
                    : 'border-white/20 bg-black/55 text-[#28d4f0]'
                }`}
              >
                <Eye className="h-3 w-3" />
                <span>{t('partnerCards', { name: partner.displayName })}</span>
              </button>
            )}
          </div>
        </div>

        {/* Top-Right Floating Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ChatAndEmotes
            chat={room.chat}
            eventLog={room.eventLog}
            onSendChat={onSendChat}
            onSendEmote={onSendEmote}
            onSendTaunt={onSendTaunt}
            onSendSoundboard={onSendSoundboard}
          />

          {/* Quick Host & Auto-Play shortcuts on Landscape / Desktop (>= sm) */}
          <div className="hidden items-center gap-1.5 sm:flex sm:gap-2">
            {me?.isHost && game.phase !== 'finished' && (
              <>
                <button
                  type="button"
                  onClick={() => runAction(onTogglePause())}
                  title={game.paused ? t('resumeGameBtn') : t('pauseGameBtn')}
                  aria-label={game.paused ? t('resumeGameBtn') : t('pauseGameBtn')}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border shadow-lg backdrop-blur-md transition-colors ${
                    game.paused
                      ? 'border-[#ffbe3d] bg-[#ffbe3d] text-[#0b0d12]'
                      : 'border-white/30 bg-[#10131e]/80 text-white hover:border-[#ffbe3d]'
                  }`}
                >
                  {game.paused ? <Play className="h-4 w-4 fill-current" /> : <Pause className="h-4 w-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => setHostMenuOpen(true)}
                  title={t('hostMenuTitle')}
                  aria-label={t('hostMenuTitle')}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#ffbe3d]/60 bg-[#10131e]/80 text-[#ffbe3d] shadow-lg backdrop-blur-md hover:bg-[#ffbe3d]/20"
                >
                  <Crown className="h-4 w-4" />
                </button>
              </>
            )}

            {room.rules.allowAutoPlay && !room.isSpectator && (
              <button
                type="button"
                onClick={() => runAction(onToggleAutoPlay(!me?.botControlled))}
                title={t('autoPlayBtn')}
                aria-label={t('autoPlayBtn')}
                className={`flex h-9 w-9 items-center justify-center rounded-xl border shadow-lg backdrop-blur-md transition-colors ${
                  me?.botControlled
                    ? 'border-[#ffbe3d] bg-[#ffbe3d] text-[#0b0d12]'
                    : 'border-white/30 bg-[#10131e]/80 text-white hover:border-[#ffbe3d]'
                }`}
              >
                <Bot className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Unified Settings Hub (replaces Audio, Language, Rules, Fullscreen, Leave & Mobile Drawer) */}
          <SettingsButton muted={muted} onClick={() => setSettingsOpen(true)} />
        </div>
      </div>

      {/* 2v2 Partner Hand Peek Strip */}
      {showPartnerPeek && partner && (
        <div className="relative z-30 mx-auto mt-1 flex max-w-md items-center gap-1.5 overflow-x-auto rounded-2xl border-2 border-[#28d4f0]/60 bg-[#10131e]/92 px-3 py-2 shadow-xl">
          <span className="shrink-0 text-xs font-bold text-[#28d4f0]">{partner.displayName}:</span>
          {room.partnerHand.map((c) => (
            <div key={c.id} className="shrink-0">
              <UnoCard card={c} size="xs" />
            </div>
          ))}
        </div>
      )}

      {/* "YOUR TURN!" Flash Banner */}
      {showTurnFlash && (
        <div className="animate-turn-flash pointer-events-none fixed top-[calc(4rem+env(safe-area-inset-top))] left-1/2 z-40 -translate-x-1/2">
          <div className="rounded-full border-2 border-white bg-gradient-to-r from-[#ffbe3d] via-[#f97316] to-[#ffbe3d] px-6 py-1.5 font-display text-base font-black tracking-wider text-[#0b0d12] shadow-[0_0_30px_rgba(255,190,61,0.8)] sm:text-xl">
            ⚡ {t('yourTurn')}
          </div>
        </div>
      )}

      {/* Soundboard Active Banner */}
      {soundboard && (
        <div className="animate-burst-pop pointer-events-none fixed top-[calc(6.5rem+env(safe-area-inset-top))] left-1/2 z-40 -translate-x-1/2">
          <div className="flex items-center gap-2 rounded-full border-2 border-white bg-[#10131e]/95 px-4 py-1.5 font-display text-xs font-black text-[#28d4f0] shadow-xl sm:text-sm">
            <Volume2 className="h-4 w-4 text-[#ffbe3d]" />
            <span>
              {soundboard.senderName}: {t(`sb_${soundboard.sound}`)}
            </span>
          </div>
        </div>
      )}

      {/* Self Eliminated Banner (No Mercy 25+ KO) */}
      {me?.eliminated && game.phase !== 'finished' && (
        <div className="relative z-30 mx-auto mt-1 rounded-2xl border-2 border-red-400 bg-red-950/90 px-4 py-1.5 text-center text-xs font-black text-red-100 shadow-xl">
          💀 {t('youEliminatedBanner')}
        </div>
      )}

      {/* Auto-Play Active Banner */}
      {me?.botControlled && !room.isSpectator && (
        <div className="relative z-30 mx-auto mt-1 flex items-center gap-3 rounded-2xl border-2 border-[#ffbe3d] bg-[#10131e]/92 px-4 py-1.5 text-xs font-bold text-white shadow-xl">
          <span>{t('autoPlayBanner')}</span>
          <button
            type="button"
            onClick={() => runAction(onToggleAutoPlay(false))}
            className="rounded-lg bg-[#ffbe3d] px-2.5 py-1 font-display font-black text-[#0b0d12]"
          >
            {t('resumeManualBtn')}
          </button>
        </div>
      )}

      {room.isSpectator && (
        <div className="relative z-20 px-3 pt-1">
          <SpectatorBanner
            wantsToJoinNext={Boolean(mySpectator?.wantsToJoinNext)}
            players={room.players}
            cheeredPlayerId={mySpectator?.cheeredPlayerId ?? null}
            myPredictedWinnerId={room.myPredictedWinnerId ?? null}
            predictionsLocked={Boolean(game.predictionsLocked)}
            onToggleQueue={(wants) => runAction(onToggleSpectatorQueue(wants))}
            onCheerPlayer={(targetId) => runAction(onCheerPlayer(targetId))}
            onPredictWinner={(targetId) => runAction(onPredictWinner(targetId))}
          />
        </div>
      )}

      {/* Mobile Single-Row Scrollable Opponent Strip (< lg) */}
      <div className="landscape-compact-opponents safe-x no-scrollbar relative z-20 flex flex-nowrap touch-pan-x overscroll-x-contain items-center justify-start gap-2 overflow-x-auto px-3 pt-4 pb-1.5 sm:justify-center sm:pt-3 lg:hidden">
        {opponents.map((opp) => (
          <OpponentSeat
            key={opp.id}
            player={opp}
            compact
            gameMode={room.rules.gameMode}
            flipMode={Boolean(room.rules.flipMode)}
            flipSide={game.flipSide ?? 'light'}
            onInspectOpposite={(pl) => setInspectedOppId(pl.id)}
            isTurn={currentPlayer?.id === opp.id && game.phase !== 'finished'}
            isVulnerable={
              game.unoVulnerablePlayerId === opp.id && opp.cardCount === 1 && !opp.calledUno
            }
            isSpectator={room.isSpectator}
            emotes={emotes.filter((e) => e.senderId === opp.id)}
            taunts={taunts.filter((ta) => ta.senderId === opp.id)}
            cheerCount={room.cheerCounts[opp.id] ?? 0}
            onCatchUno={(id) => runAction(onCatchUno(id))}
          />
        ))}
      </div>

      {/* Desktop Top Opponents Row (>= lg) */}
      <div className="relative z-20 hidden items-start justify-center gap-8 px-6 lg:flex">
        {topOpponents.map((opp) => (
          <OpponentSeat
            key={opp.id}
            player={opp}
            gameMode={room.rules.gameMode}
            flipMode={Boolean(room.rules.flipMode)}
            flipSide={game.flipSide ?? 'light'}
            onInspectOpposite={(pl) => setInspectedOppId(pl.id)}
            isTurn={currentPlayer?.id === opp.id && game.phase !== 'finished'}
            isVulnerable={
              game.unoVulnerablePlayerId === opp.id && opp.cardCount === 1 && !opp.calledUno
            }
            isSpectator={room.isSpectator}
            emotes={emotes.filter((e) => e.senderId === opp.id)}
            taunts={taunts.filter((ta) => ta.senderId === opp.id)}
            cheerCount={room.cheerCounts[opp.id] ?? 0}
            fanSide="top"
            onCatchUno={(id) => runAction(onCatchUno(id))}
          />
        ))}
      </div>

      {/* Middle Arena Row */}
      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-7xl flex-1 items-center justify-center px-2 lg:justify-between lg:px-8">
        <div className="hidden flex-col gap-4 lg:flex">
          {leftOpponents.map((opp) => (
            <OpponentSeat
              key={opp.id}
              player={opp}
              gameMode={room.rules.gameMode}
              flipMode={Boolean(room.rules.flipMode)}
              flipSide={game.flipSide ?? 'light'}
              onInspectOpposite={(pl) => setInspectedOppId(pl.id)}
              isTurn={currentPlayer?.id === opp.id && game.phase !== 'finished'}
              isVulnerable={
                game.unoVulnerablePlayerId === opp.id && opp.cardCount === 1 && !opp.calledUno
              }
              isSpectator={room.isSpectator}
              emotes={emotes.filter((e) => e.senderId === opp.id)}
              taunts={taunts.filter((ta) => ta.senderId === opp.id)}
              cheerCount={room.cheerCounts[opp.id] ?? 0}
              fanSide="left"
              onCatchUno={(id) => runAction(onCatchUno(id))}
            />
          ))}
        </div>

        <div className="relative flex flex-1 flex-col items-center justify-center">
          <ArenaCenter
            game={game}
            roundNumber={room.roundNumber}
            darkSide={darkSide}
            canDraw={canDraw && !game.paused}
            drawPromptActive={drawPromptActive && !game.paused}
            lastPlayOrigin={lastPlayOrigin}
            drawFly={drawFly}
            onDrawCard={() => runAction(onDrawCard())}
          />
        </div>

        <div className="hidden flex-col gap-4 lg:flex">
          {rightOpponents.map((opp) => (
            <OpponentSeat
              key={opp.id}
              player={opp}
              gameMode={room.rules.gameMode}
              flipMode={Boolean(room.rules.flipMode)}
              flipSide={game.flipSide ?? 'light'}
              onInspectOpposite={(pl) => setInspectedOppId(pl.id)}
              isTurn={currentPlayer?.id === opp.id && game.phase !== 'finished'}
              isVulnerable={
                game.unoVulnerablePlayerId === opp.id && opp.cardCount === 1 && !opp.calledUno
              }
              isSpectator={room.isSpectator}
              emotes={emotes.filter((e) => e.senderId === opp.id)}
              taunts={taunts.filter((ta) => ta.senderId === opp.id)}
              cheerCount={room.cheerCounts[opp.id] ?? 0}
              fanSide="right"
              onCatchUno={(id) => runAction(onCatchUno(id))}
            />
          ))}
        </div>
      </div>

      {/* Wild +4 Challenge / Stack Prompt (above PlayerHand at z-30, never clipped) */}
      {isMyTurn && !game.paused && game.phase === 'awaiting_wild4_response' && (
        <div className="pointer-events-auto relative z-30 mx-auto w-full max-w-lg px-2 pb-1">
          <Wild4Prompt
            open
            pendingDraw={game.pendingDraw}
            canChallenge={game.wild4CanChallenge}
            stackCards={room.myHand.filter((c) => room.playableCardIds.includes(c.id))}
            onAccept={() => runAction(onRespondWild4('accept'))}
            onChallenge={() => runAction(onRespondWild4('challenge'))}
            onStackCard={(card) => handleCardClick(card)}
          />
        </div>
      )}

      {/* Action Error Toast */}
      {actionError && (
        <div className="pointer-events-none fixed bottom-32 left-1/2 z-50 w-[min(22rem,calc(100vw-24px))] -translate-x-1/2 rounded-2xl border-2 border-red-400/80 bg-[#1f0b0d]/95 px-4 py-2 text-center text-xs font-black text-red-100 shadow-2xl">
          {actionError}
        </div>
      )}

      {/* Bottom Curved / Swipeable Player Hand */}
      {!room.isSpectator && (
        <PlayerHand
          me={me}
          hand={room.myHand}
          rules={room.rules}
          darkSide={darkSide}
          bannedColor={bannedColor}
          playableCardIds={game.paused ? [] : room.playableCardIds}
          jumpInCardIds={game.paused ? [] : room.jumpInCardIds}
          isMyTurn={isMyTurn && !game.paused}
          canDraw={canDraw && !game.paused}
          hasDrawnThisTurn={game.hasDrawnThisTurn}
          pendingDraw={game.pendingDraw}
          canPass={canPass && !game.paused}
          canCallUno={canCallUno && !game.paused}
          turnSeq={game.turnSeq}
          emotes={emotes.filter((e) => e.senderId === room.myPlayerId)}
          taunts={taunts.filter((ta) => ta.senderId === room.myPlayerId)}
          cheerCount={room.cheerCounts[room.myPlayerId] ?? 0}
          onPlayCard={handleCardClick}
          onPlayCards={(ids) => runAction(onPlayCards(ids))}
          onJumpIn={(c) => runAction(onJumpIn(c.id))}
          onDrawCard={() => runAction(onDrawCard())}
          onPassTurn={() => runAction(onPassTurn())}
          onCallUno={() => runAction(onCallUno())}
        />
      )}

      {/* Host Pause Overlay */}
      {game.paused && game.phase !== 'finished' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border-2 border-[#ffbe3d] bg-[#10131e]/95 p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ffbe3d] text-[#0b0d12] shadow-lg">
              <Pause className="h-6 w-6" />
            </div>
            <h3 className="font-display text-2xl font-black text-white">{t('pausedTitle')}</h3>
            <p className="mt-1 text-sm text-slate-300">{t('pausedDesc')}</p>
            {me?.isHost ? (
              <div className="mt-5 space-y-2">
                <button
                  type="button"
                  onClick={() => runAction(onTogglePause())}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] py-3 font-display text-base font-black text-[#0b0d12] shadow-lg transition-transform hover:scale-[1.02]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{t('resumeGameBtn')}</span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmAction('end')}
                    className="rounded-xl border border-amber-400/50 bg-amber-500/15 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                  >
                    {t('endGameBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('close')}
                    className="rounded-xl border border-red-400/50 bg-red-500/15 py-2 text-xs font-bold text-red-200 hover:bg-red-500/25"
                  >
                    {t('closeRoomBtn')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-white/15 bg-white/5 py-2 text-xs font-bold text-[#ffbe3d]">
                {t('waitingHostResume')}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Host Controls Modal */}
      {hostMenuOpen && me?.isHost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border-2 border-white/30 bg-[#10131e]/95 p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crown className="h-5 w-5 text-[#ffbe3d]" />
                <h3 className="font-display text-lg font-black text-white">{t('hostMenuTitle')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setHostMenuOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setHostMenuOpen(false);
                  setConfirmAction('end');
                }}
                className="flex w-full items-center gap-2.5 rounded-2xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-left text-sm font-bold text-amber-200 hover:bg-amber-500/20"
              >
                <Flag className="h-4 w-4 shrink-0" />
                <div>
                  <div>{t('endGameBtn')}</div>
                  <div className="text-[11px] font-normal text-slate-300">{t('endGameDesc')}</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setHostMenuOpen(false);
                  setConfirmAction('close');
                }}
                className="flex w-full items-center gap-2.5 rounded-2xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-left text-sm font-bold text-red-200 hover:bg-red-500/20"
              >
                <XOctagon className="h-4 w-4 shrink-0" />
                <div>
                  <div>{t('closeRoomBtn')}</div>
                  <div className="text-[11px] font-normal text-slate-300">{t('confirmCloseRoomDesc')}</div>
                </div>
              </button>

              {opponents.some((o) => !o.isBot && !o.botControlled) && (
                <div className="border-t border-white/15 pt-3">
                  <div className="mb-2 text-xs font-bold text-slate-300">{t('kickMidGameTitle')}</div>
                  <div className="space-y-1.5">
                    {opponents
                      .filter((o) => !o.isBot && !o.botControlled)
                      .map((opp) => (
                        <div
                          key={opp.id}
                          className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2"
                        >
                          <span className="truncate text-xs font-bold text-white">{opp.displayName}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setHostMenuOpen(false);
                              runAction(onKickMidGame(opp.id));
                            }}
                            className="flex items-center gap-1 rounded-lg bg-red-600/80 px-2.5 py-1 text-[11px] font-black text-white hover:bg-red-500"
                          >
                            <UserX className="h-3 w-3" />
                            <span>{t('kickBtn')}</span>
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm End Game / Close Room Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border-2 border-red-400/60 bg-[#10131e] p-6 text-center shadow-2xl">
            <h3 className="font-display text-xl font-black text-white">
              {confirmAction === 'end' ? t('confirmEndGameTitle') : t('confirmCloseRoomTitle')}
            </h3>
            <p className="mt-2 text-sm text-slate-300">
              {confirmAction === 'end' ? t('confirmEndGameDesc') : t('confirmCloseRoomDesc')}
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="flex-1 rounded-xl border border-white/25 bg-white/10 py-2.5 text-sm font-bold text-white"
              >
                {t('cancelBtn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const act = confirmAction;
                  setConfirmAction(null);
                  if (act === 'end') runAction(onEndGame());
                  else runAction(onCloseRoom());
                }}
                className="flex-1 rounded-xl bg-red-600 py-2.5 font-display text-sm font-black text-white hover:bg-red-500"
              >
                {confirmAction === 'end' ? t('endGameBtn') : t('closeRoomBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unified Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        muted={muted}
        onToggleMute={onToggleMute}
        onClose={() => setSettingsOpen(false)}
        inGame={{
          roomCode: room.code,
          roomName: room.name,
          inviteUrl: `${window.location.origin}/room/${room.code}${
            room.inviteToken ? `?k=${encodeURIComponent(room.inviteToken)}` : ''
          }`,
          copiedInvite,
          isHost: Boolean(me?.isHost),
          isSpectator: room.isSpectator,
          gamePaused: game.paused,
          gameFinished: game.phase === 'finished',
          allowAutoPlay: room.rules.allowAutoPlay,
          autoPlayEnabled: Boolean(me?.botControlled),
          canFullscreen,
          isFullscreen,
          wakeLockSupported,
          wakeLockEnabled,
          onCopyInvite: () => void handleCopyInvite(),
          onOpenQr: () => setQrOpen(true),
          onTogglePause: () => runAction(onTogglePause()),
          onOpenHostMenu: () => setHostMenuOpen(true),
          onOpenRules: () => setRulesOpen(true),
          onToggleAutoPlay: () => runAction(onToggleAutoPlay(!me?.botControlled)),
          onToggleFullscreen: () => void toggleFullscreen(),
          onToggleWakeLock: () => setWakeLockEnabled(!wakeLockEnabled),
          onLeaveRoom: () => void onLeaveRoom(),
        }}
      />

      {/* Modals */}
      <QrModal
        open={qrOpen}
        roomCode={room.code}
        inviteToken={room.inviteToken}
        hasPassword={room.hasPassword}
        onClose={() => setQrOpen(false)}
      />

      <RulesModal open={rulesOpen} rules={room.rules} onClose={() => setRulesOpen(false)} />

      <WildColorModal
        open={isMyTurn && !game.paused && game.phase === 'awaiting_wild_color'}
        darkSide={darkSide}
        bannedColor={bannedColor}
        onSelect={(color) => runAction(onChooseColor(color))}
      />

      <SwapTargetModal
        open={isMyTurn && !game.paused && game.phase === 'awaiting_swap_target'}
        opponents={opponents.filter((o) => !o.eliminated)}
        onSelect={(targetId) => runAction(onChooseSwap(targetId))}
      />

      <Target4Modal
        open={isMyTurn && !game.paused && game.phase === 'awaiting_target4'}
        darkSide={darkSide}
        bannedColor={
          game.activeDisruption?.type === 'ban_color'
            ? game.activeDisruption.bannedColor
            : undefined
        }
        opponents={opponents.filter((o) => !o.eliminated)}
        onConfirm={(color, targetId) => {
          triggerHaptic('targetHit');
          runAction(onChooseTarget4(color, targetId));
        }}
      />

      {/* UNO Flip! Opposite-Side Inspect Bottom Sheet / Modal */}
      {(() => {
        const inspected = inspectedOppId
          ? room.players.find((p) => p.id === inspectedOppId)
          : null;
        if (!inspected || !inspected.oppositeCards || inspected.oppositeCards.length === 0) {
          return null;
        }
        return (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => setInspectedOppId(null)}
          >
            <div
              className="w-full max-w-md rounded-t-3xl border-2 border-[#28d4f0]/60 bg-[#10131e]/95 p-5 shadow-2xl sm:rounded-3xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="font-display text-base font-black text-[#28d4f0]">
                  👁 {t('flipOppositeModalTitle', { name: inspected.displayName })}
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedOppId(null)}
                  className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex max-h-[55dvh] touch-pan-y overscroll-contain flex-wrap justify-center gap-2 overflow-y-auto py-1">
                {inspected.oppositeCards.map((face, idx) => (
                  <UnoCard
                    key={`${inspected.id}_opp_${idx}`}
                    card={{ id: `insp_${idx}`, color: face.color, value: face.value }}
                    darkSide={!darkSide}
                    size="sm"
                  />
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      <WinnerModal
        open={game.phase === 'finished'}
        winner={winner}
        winningTeam={game.winningTeam}
        lastRoundPoints={game.lastRoundPoints}
        roundNumber={room.roundNumber}
        targetScore={room.rules.targetScore}
        seriesTargetWins={room.rules.seriesTargetWins ?? 0}
        teamScores={room.teamScores}
        teamSeriesWins={room.teamSeriesWins}
        matchWinnerId={room.matchWinnerId}
        matchWinnerTeam={room.matchWinnerTeam}
        matchAwards={game.matchAwards}
        matchHighlights={game.matchHighlights}
        handHistory={game.handHistory}
        timelineEvents={game.timelineEvents}
        myPredictionResult={room.myPredictionResult}
        roundXp={room.myRoundXp}
        newlyUnlocked={room.newlyUnlockedAchievements}
        gameMode={room.rules.gameMode}
        players={room.players}
        isHost={Boolean(me?.isHost)}
        onRematch={() => runAction(onRematch())}
        onBackLobby={() => runAction(onReturnLobby())}
        onLeave={() => runAction(onLeaveRoom())}
      />
    </div>
  );
}
