import { useEffect, useRef, useState } from 'react';
import { Flame, History, Megaphone, RefreshCw, ShieldAlert, Shuffle, SkipForward, Sparkles } from 'lucide-react';
import type { Card, CardColor, SanitizedGameState } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { soundEngine } from '../lib/sound.ts';
import { UnoCard } from './UnoCard.tsx';

export type SeatDirection = 'bottom' | 'top' | 'left' | 'right';

interface ArenaCenterProps {
  game: SanitizedGameState;
  roundNumber?: number;
  darkSide?: boolean;
  canDraw: boolean;
  drawPromptActive: boolean;
  lastPlayOrigin: SeatDirection;
  drawFly: { key: number; target: SeatDirection } | null;
  onDrawCard: () => void;
}

const RING_COLORS: Record<CardColor, { border: string; glow: string; arrow: string; spark: string }> = {
  red: {
    border: 'border-[#ff6b4a]',
    glow: 'shadow-[0_0_55px_rgba(255,107,74,0.7),inset_0_0_45px_rgba(255,180,90,0.45)]',
    arrow: '#ffe082',
    spark: '#ffbe3d',
  },
  blue: {
    border: 'border-[#4dc3ff]',
    glow: 'shadow-[0_0_55px_rgba(77,195,255,0.7),inset_0_0_45px_rgba(140,235,255,0.45)]',
    arrow: '#b3ecff',
    spark: '#7ceeff',
  },
  green: {
    border: 'border-[#5ef27e]',
    glow: 'shadow-[0_0_55px_rgba(94,242,126,0.7),inset_0_0_45px_rgba(170,255,170,0.45)]',
    arrow: '#c8ffd4',
    spark: '#a6ff85',
  },
  yellow: {
    border: 'border-[#ffe55c]',
    glow: 'shadow-[0_0_55px_rgba(255,229,92,0.7),inset_0_0_45px_rgba(255,248,160,0.45)]',
    arrow: '#fff8c2',
    spark: '#fff59d',
  },
};

const BURST_KEYS = new Set([
  'played_skip',
  'played_reverse',
  'played_draw2_stack',
  'played_draw2_hit',
  'played_discard_all',
  'played_flip_dark',
  'played_flip_light',
  'played_skip_all',
  'played_draw5_stack',
  'played_draw5_hit',
  'played_wild',
  'played_wild4',
  'played_wild5',
  'played_wild6',
  'played_wild10',
  'played_wild_target4',
  'player_eliminated',
  'played_combo',
  'played_jump_in',
  'called_uno',
  'caught_uno',
  'challenge_won',
  'challenge_lost',
  'played_zero_rotate',
  'played_seven_swap',
]);

const SHAKE_KEYS = new Set([
  'played_draw2_stack',
  'played_draw2_hit',
  'played_wild4',
  'played_wild6',
  'played_wild10',
  'played_wild_target4',
  'player_eliminated',
  'caught_uno',
  'challenge_lost',
]);

const TRAIL_ANGLES = [-17, 11, -7, 3];

function burstPalette(key: string): string {
  if (key === 'played_jump_in') {
    return 'from-[#28d4f0] via-[#0284c7] to-[#1d4ed8] shadow-[0_8px_0_#1e3a8a,0_16px_28px_rgba(0,0,0,0.6)]';
  }
  if (key === 'played_combo') {
    return 'from-[#f59e0b] via-[#ea580c] to-[#b91c1c] shadow-[0_8px_0_#7c2d12,0_16px_28px_rgba(0,0,0,0.6)]';
  }
  if (key === 'played_draw2_stack' || key === 'played_draw2_hit' || key === 'played_wild4' || key === 'called_uno') {
    return 'from-[#ef4444] via-[#dc2626] to-[#991b1b] shadow-[0_8px_0_#7f1d1d,0_16px_28px_rgba(0,0,0,0.6)]';
  }
  if (key === 'played_skip' || key === 'played_reverse') {
    return 'from-[#0ea5e9] via-[#0284c7] to-[#0369a1] shadow-[0_8px_0_#0c4a6e,0_16px_28px_rgba(0,0,0,0.6)]';
  }
  if (key === 'challenge_won') {
    return 'from-[#22c55e] via-[#16a34a] to-[#15803d] shadow-[0_8px_0_#14532d,0_16px_28px_rgba(0,0,0,0.6)]';
  }
  return 'from-[#8b5cf6] via-[#6d28d9] to-[#4c1d95] shadow-[0_8px_0_#3b0764,0_16px_28px_rgba(0,0,0,0.6)]';
}

function BurstIcon({ actionKey }: { actionKey: string }) {
  switch (actionKey) {
    case 'played_skip':
      return <SkipForward className="h-7 w-7 text-white drop-shadow sm:h-9 sm:w-9" />;
    case 'played_reverse':
    case 'played_zero_rotate':
    case 'played_seven_swap':
      return <RefreshCw className="h-7 w-7 text-white drop-shadow sm:h-9 sm:w-9" />;
    case 'played_draw2_stack':
    case 'played_draw2_hit':
    case 'played_wild4':
      return <Flame className="h-7 w-7 text-[#fde047] drop-shadow sm:h-9 sm:w-9" />;
    case 'challenge_won':
    case 'challenge_lost':
    case 'caught_uno':
      return <ShieldAlert className="h-7 w-7 text-[#fde047] drop-shadow sm:h-9 sm:w-9" />;
    case 'played_wild':
      return <Sparkles className="h-7 w-7 text-white drop-shadow sm:h-9 sm:w-9" />;
    default:
      return <Megaphone className="h-7 w-7 text-white drop-shadow sm:h-9 sm:w-9" />;
  }
}

const THROW_ANIM: Record<SeatDirection, string> = {
  bottom: 'animate-throw-bottom',
  top: 'animate-throw-top',
  left: 'animate-throw-left',
  right: 'animate-throw-right',
};

const DRAW_FLY_ANIM: Record<SeatDirection, string> = {
  bottom: 'animate-draw-bottom',
  top: 'animate-draw-top',
  left: 'animate-draw-left',
  right: 'animate-draw-right',
};

export function ArenaCenter({
  game,
  roundNumber = 1,
  darkSide = false,
  canDraw,
  drawPromptActive,
  lastPlayOrigin,
  drawFly,
  onDrawCard,
}: ArenaCenterProps) {
  const { t } = useI18n();
  const [burst, setBurst] = useState<{ id: string; key: string; label: string } | null>(null);
  const [impactKey, setImpactKey] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [trail, setTrail] = useState<Card[]>([]);
  const [isShuffling, setIsShuffling] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const prevTopIdRef = useRef<string | null>(null);
  const prevReshuffleRef = useRef<number>(game.reshuffleSeq ?? 0);

  // Deck reshuffle animation & sound when draw pile recycles discard pile
  useEffect(() => {
    const seq = game.reshuffleSeq ?? 0;
    if (seq > prevReshuffleRef.current) {
      prevReshuffleRef.current = seq;
      setIsShuffling(true);
      soundEngine.play('shuffle');
      const t = setTimeout(() => setIsShuffling(false), 950);
      return () => clearTimeout(t);
    }
    prevReshuffleRef.current = seq;
  }, [game.reshuffleSeq]);

  // Reset trail when starting a new round
  useEffect(() => {
    setTrail(game.topCard ? [game.topCard] : []);
    prevTopIdRef.current = game.topCard?.id ?? null;
    setShowHistory(false);
  }, [roundNumber]);

  // Track multi-card organic discard trail & trigger shockwave on card change
  useEffect(() => {
    const top = game.topCard;
    if (!top) return;
    if (prevTopIdRef.current !== top.id) {
      prevTopIdRef.current = top.id;
      setImpactKey((k) => k + 1);
      setTrail((prev) => {
        const filtered = prev.filter((c) => c.id !== top.id);
        return [...filtered.slice(-3), top];
      });
    }
  }, [game.topCard?.id]);

  // Action burst + impact micro-shake
  useEffect(() => {
    const summary = game.lastActionSummary;
    if (!summary) return;
    if (SHAKE_KEYS.has(summary.key)) {
      setShakeKey((k) => k + 1);
    }
    if (!BURST_KEYS.has(summary.key)) return;

    const label =
      summary.key === 'called_uno'
        ? 'UNO!'
        : summary.key === 'played_jump_in'
          ? '⚡ JUMP IN!'
          : summary.key === 'played_combo'
            ? `COMBO ×${summary.params?.count ?? 2}!`
            : summary.key === 'disruption_ban_color'
              ? `🔒 BAN ${String(summary.params?.color ?? '').toUpperCase()}!`
              : summary.key === 'disruption_double_draw'
                ? '⚡ 2× DRAW!'
                    : summary.key === 'played_flip_dark'
                      ? '🌓 DARK SIDE!'
                      : summary.key === 'played_flip_light'
                        ? '☀️ LIGHT SIDE!'
                        : summary.key === 'played_skip_all'
                          ? '⚡ SKIP ALL!'
                          : summary.key === 'played_draw5_stack' || summary.key === 'played_draw5_hit'
                            ? `+${summary.params?.total ?? summary.params?.count ?? 5}!`
                            : summary.key === 'played_wild5'
                              ? `+${summary.params?.total ?? 5}!`
                              : summary.key === 'played_skip'
                                ? 'SKIP!'
          : summary.key === 'played_reverse'
            ? 'REVERSE!'
            : summary.key === 'played_draw2_stack' || summary.key === 'played_draw2_hit'
              ? `+${summary.params?.total ?? summary.params?.count ?? 2}!`
              : summary.key === 'played_discard_all'
                ? `ALL ×${summary.params?.count ?? 1}!`
                : summary.key === 'played_wild4' || summary.key === 'played_wild6' || summary.key === 'played_wild10'
                  ? `+${summary.params?.total ?? 4}!`
                  : summary.key === 'played_wild_target4'
                    ? '🎯 +4!'
                  : summary.key === 'player_eliminated'
                    ? '💀 KO 25+!'
                    : summary.key === 'played_zero_rotate'
                  ? '0 ROTATE!'
                  : summary.key === 'played_seven_swap'
                    ? '7 SWAP!'
                    : summary.key === 'caught_uno'
                      ? 'CAUGHT +2!'
                      : summary.key === 'challenge_won'
                        ? 'BLUFF!'
                        : summary.key === 'challenge_lost'
                          ? 'HONEST +6!'
                          : 'WILD!';

    setBurst({ id: summary.id, key: summary.key, label });
    const timer = setTimeout(() => setBurst(null), 1850);
    return () => clearTimeout(timer);
  }, [game.lastActionSummary?.id]);

  const ring = RING_COLORS[game.activeColor] ?? RING_COLORS.red;
  const underCards = trail.length > 1 ? trail.slice(0, -1) : game.previousCard ? [game.previousCard] : [];

  return (
    <div
      key={shakeKey > 0 ? `shake_${shakeKey}` : 'steady'}
      className={`landscape-compact-arena relative flex items-center justify-center py-3 sm:py-6 ${
        shakeKey > 0 ? 'animate-table-shake' : ''
      }`}
    >
      {/* Double Concentric 3D Perspective Luminous Energy Rings */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {/* Outer soft halo ring */}
        <div
          className={`arena-ring-perspective absolute h-48 w-72 rounded-full border-2 opacity-60 transition-all duration-500 sm:h-72 sm:w-[27rem] lg:h-[21rem] lg:w-[32rem] ${ring.border}`}
        />
        {/* Inner bright core ring + spinning directional arrows */}
        <div
          className={`arena-ring-perspective relative h-44 w-64 rounded-full border-4 transition-all duration-500 sm:h-64 sm:w-96 lg:h-80 lg:w-[28rem] ${ring.border} ${ring.glow}`}
          style={{
            background:
              'radial-gradient(circle, rgba(255,255,255,0.48) 0%, rgba(255,255,255,0.12) 52%, transparent 74%)',
          }}
        >
          <svg
            viewBox="0 0 200 200"
            className={`h-full w-full opacity-90 ${
              game.direction === 1 ? 'animate-spin-cw' : 'animate-spin-ccw'
            }`}
          >
            <path
              d="M 100 12 A 88 88 0 0 1 178 60"
              fill="none"
              stroke={ring.arrow}
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <polygon
              points={game.direction === 1 ? '182,66 170,56 184,50' : '94,12 106,6 106,18'}
              fill={ring.arrow}
            />
            <path
              d="M 100 188 A 88 88 0 0 1 22 140"
              fill="none"
              stroke={ring.arrow}
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <polygon
              points={game.direction === 1 ? '18,134 30,144 16,150' : '106,188 94,194 94,182'}
              fill={ring.arrow}
            />
          </svg>
        </div>
      </div>

      {/* Draw Pile & Discard Pile */}
      <div className="relative z-10 flex items-center gap-6 sm:gap-12">
        {/* 3D Angled Draw Pile */}
        <div className="relative -translate-y-3 -rotate-6 flex flex-col items-center">
          {drawPromptActive && (
            <div className="pointer-events-none absolute -top-7 z-30 animate-bounce rounded-full border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] px-2.5 py-0.5 font-display text-[11px] font-black text-[#0b0d12] shadow-lg whitespace-nowrap">
              {game.pendingDraw > 0
                ? t('acceptPenalty', { count: game.pendingDraw })
                : t('drawNow')}
            </div>
          )}

          <div
            className={`relative ${drawPromptActive ? 'animate-pulse rounded-xl ring-4 ring-[#ffe55c]/80' : ''} ${
              isShuffling ? 'animate-deck-shuffle' : ''
            }`}
          >
            {game.drawPileTopOpposite ? (
              <>
                <UnoCard
                  card={{
                    id: 'draw_opp_top',
                    color: game.drawPileTopOpposite.color,
                    value: game.drawPileTopOpposite.value,
                  }}
                  darkSide={!darkSide}
                  size="md"
                  stackDepth
                  onClick={canDraw ? onDrawCard : undefined}
                  disabled={!canDraw}
                />
                <span className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full border border-white/60 bg-black/85 px-1.5 py-0.5 text-[9px] font-black text-[#28d4f0] shadow whitespace-nowrap">
                  👁 {t('flipDrawPileNext')}
                </span>
              </>
            ) : (
              <UnoCard
                faceDown
                size="md"
                stackDepth
                onClick={canDraw ? onDrawCard : undefined}
                disabled={!canDraw}
              />
            )}
          </div>

          {isShuffling && (
            <div className="pointer-events-none absolute -bottom-7 z-30 flex items-center gap-1 rounded-full border border-white bg-[#28d4f0] px-2.5 py-0.5 font-display text-[10px] font-black text-[#0b0d12] shadow-lg whitespace-nowrap">
              <Shuffle className="h-3 w-3" />
              <span>{t('deckReshuffled')}</span>
            </div>
          )}

          {/* Flying drawn card particle */}
          {drawFly && (
            <div
              key={drawFly.key}
              className={`pointer-events-none absolute top-0 left-0 z-30 ${DRAW_FLY_ANIM[drawFly.target]}`}
            >
              <UnoCard faceDown size="md" />
            </div>
          )}

          <span className="mt-2 rounded-full border border-white/30 bg-black/65 px-2.5 py-0.5 tabular-nums text-[11px] font-bold text-white shadow sm:text-xs">
            {t('drawPile')} ({game.drawPileCount})
          </span>
        </div>

        {/* Multi-Card Scattered Discard Pile + Impact Shockwave */}
        <div className="relative flex flex-col items-center">
          {/* Shockwave & radial sparks on newly played card */}
          {impactKey > 1 && (
            <div
              key={`impact_${impactKey}`}
              className="pointer-events-none absolute top-1/2 left-1/2 -z-0 -translate-x-1/2 -translate-y-1/2"
              aria-hidden="true"
            >
              <div
                className={`animate-shockwave h-24 w-24 rounded-full border-4 ${ring.border}`}
              />
              {[0, 60, 120, 180, 240, 300].map((deg) => (
                <span
                  key={deg}
                  className="animate-spark absolute top-1/2 left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={
                    {
                      backgroundColor: ring.spark,
                      '--spark-deg': `${deg}deg`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {/* Previous cards organic scatter */}
          {underCards.map((c, idx) => {
            const deg = TRAIL_ANGLES[idx % TRAIL_ANGLES.length];
            return (
              <div
                key={c.id}
                className="pointer-events-none absolute top-0 left-0 opacity-85"
                style={{ transform: `rotate(${deg}deg) translate(${(idx - 1) * 3}px, ${(idx % 2) * 3}px)` }}
              >
                <UnoCard card={c} size="md" darkSide={darkSide} />
              </div>
            );
          })}

          {/* Active Top Card flying from thrower direction */}
          <div
            key={game.topCard.id}
            className={`relative z-10 rotate-[3deg] ${THROW_ANIM[lastPlayOrigin]}`}
          >
            <UnoCard card={game.topCard} size="md" darkSide={darkSide} />
          </div>

          {game.pendingDraw > 0 && (
            <div className="mt-2 rounded-full border-2 border-white bg-gradient-to-r from-[#dc2626] to-[#f97316] px-3 py-0.5 font-display text-xs font-black text-white shadow-lg tabular-nums">
              {t('penaltyStack', { count: game.pendingDraw })}
            </div>
          )}

          {/* Recent 8 Played Cards Toggle Pill */}
          {game.recentDiscards && game.recentDiscards.length > 1 && (
            <div className="relative mt-2">
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="flex items-center gap-1 rounded-full border border-white/30 bg-black/65 px-2.5 py-0.5 text-[11px] font-bold text-white shadow transition-colors hover:border-[#ffbe3d]"
              >
                <History className="h-3 w-3 text-[#28d4f0]" />
                <span className="tabular-nums">
                  {t('recentCardsBtn', { count: game.recentDiscards.length })}
                </span>
              </button>

              {showHistory && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowHistory(false)}
                    aria-hidden="true"
                  />
                  <div className="fixed top-1/2 left-1/2 z-50 flex max-w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 overflow-x-auto rounded-2xl border-2 border-white/30 bg-[#10131e]/95 p-2.5 shadow-2xl backdrop-blur-xl">
                    {game.recentDiscards.map((c, i) => (
                      <div
                        key={`${c.id}_${i}`}
                        className={`shrink-0 ${
                          i === game.recentDiscards.length - 1 ? 'rounded-md ring-2 ring-[#ffbe3d]' : 'opacity-80'
                        }`}
                      >
                        <UnoCard card={c} size="xs" darkSide={darkSide} />
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3D Comic/Arcade Center Action Burst Popup (non-blocking) */}
      {burst && (
        <div
          key={burst.id}
          className="animate-burst-pop pointer-events-none absolute -top-5 z-30 flex flex-col items-center sm:-top-7"
        >
          <div
            className={`relative flex items-center gap-2 rounded-3xl border-[3px] border-white bg-gradient-to-br px-4 py-2 sm:px-5 sm:py-3 ${burstPalette(
              burst.key,
            )}`}
          >
            <BurstIcon actionKey={burst.key} />
            <span className="font-display text-lg font-black tracking-wide text-white drop-shadow sm:text-xl">
              {burst.label}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
