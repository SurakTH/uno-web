import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Check, X } from 'lucide-react';
import type { Card, CardColor, EmoteBurst, HouseRules, SanitizedPlayerSeat, TauntBurst } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { triggerHaptic } from '../lib/haptics.ts';
import { usePreferences } from '../lib/preferences.tsx';
import { AvatarPortrait } from './AvatarPortrait.tsx';
import { UnoCard } from './UnoCard.tsx';

interface PlayerHandProps {
  me: SanitizedPlayerSeat | undefined;
  hand: Card[];
  rules: HouseRules;
  darkSide?: boolean;
  bannedColor?: CardColor;
  playableCardIds: string[];
  jumpInCardIds: string[];
  isMyTurn: boolean;
  canDraw: boolean;
  hasDrawnThisTurn: boolean;
  pendingDraw: number;
  canPass: boolean;
  canCallUno: boolean;
  turnSeq: number;
  emotes: EmoteBurst[];
  taunts?: TauntBurst[];
  cheerCount?: number;
  onPlayCard: (card: Card) => void;
  onPlayCards: (cardIds: string[]) => void;
  onJumpIn: (card: Card) => void;
  onDrawCard: () => void;
  onPassTurn: () => void;
  onCallUno: () => void;
}

const COLOR_ORDER: Record<string, number> = {
  red: 0,
  blue: 1,
  green: 2,
  yellow: 3,
  wild: 4,
};

const VALUE_ORDER: Record<string, number> = {
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  skip: 10,
  skip_all: 11,
  reverse: 12,
  flip: 13,
  draw2: 14,
  draw5: 15,
  discard_all: 16,
  wild: 17,
  wild4: 18,
  wild5: 19,
  wild6: 20,
  wild10: 21,
  wild_target4: 22,
};

function isNum(card: Card): boolean {
  return card.color !== 'wild' && card.value >= '0' && card.value <= '9';
}

export function PlayerHand({
  me,
  hand,
  rules,
  darkSide = false,
  bannedColor,
  playableCardIds,
  jumpInCardIds,
  isMyTurn,
  canDraw,
  hasDrawnThisTurn,
  pendingDraw,
  canPass,
  canCallUno,
  turnSeq,
  emotes,
  taunts = [],
  cheerCount = 0,
  onPlayCard,
  onPlayCards,
  onJumpIn,
  onDrawCard,
  onPassTurn,
  onCallUno,
}: PlayerHandProps) {
  const { t } = useI18n();
  const { tapToConfirm } = usePreferences();
  const [sorted, setSorted] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [peekedCardId, setPeekedCardId] = useState<string | null>(null);
  const prevIdsRef = useRef<Set<string>>(new Set());
  const [newCardIds, setNewCardIds] = useState<Set<string>>(new Set());

  const playableSet = useMemo(() => new Set(playableCardIds), [playableCardIds]);
  const jumpInSet = useMemo(() => new Set(jumpInCardIds), [jumpInCardIds]);

  // Reset combo & peek selection whenever turn changes
  useEffect(() => {
    setSelectedIds([]);
    setPeekedCardId(null);
  }, [turnSeq, isMyTurn]);

  // Keyboard shortcuts S (Sort), Enter (Confirm Combo), Escape (Cancel Combo)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 's' || e.key === 'S') {
        setSorted((s) => !s);
      } else if (e.key === 'Enter' && isMyTurn && selectedIds.length > 0) {
        const ids = [...selectedIds];
        setSelectedIds([]);
        onPlayCards(ids);
      } else if (e.key === 'Escape' && selectedIds.length > 0) {
        setSelectedIds([]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMyTurn, selectedIds, onPlayCards]);

  const displayedHand = useMemo(() => {
    if (!sorted) return hand;
    return [...hand].sort((a, b) => {
      const cDiff = (COLOR_ORDER[a.color] ?? 9) - (COLOR_ORDER[b.color] ?? 9);
      if (cDiff !== 0) return cDiff;
      return (VALUE_ORDER[a.value] ?? 99) - (VALUE_ORDER[b.value] ?? 99);
    });
  }, [hand, sorted]);

  useEffect(() => {
    const prev = prevIdsRef.current;
    const added = new Set<string>();
    for (const c of hand) {
      if (!prev.has(c.id)) {
        added.add(c.id);
      }
    }
    prevIdsRef.current = new Set(hand.map((c) => c.id));
    if (added.size > 0) {
      setNewCardIds(added);
      const timer = setTimeout(() => setNewCardIds(new Set()), 650);
      return () => clearTimeout(timer);
    }
  }, [hand]);

  const comboValue = useMemo(() => {
    if (selectedIds.length === 0) return null;
    return hand.find((c) => c.id === selectedIds[0])?.value ?? null;
  }, [selectedIds, hand]);

  const handleCardTap = (card: Card) => {
    const isJumpInPlay = !isMyTurn && jumpInSet.has(card.id);

    // Jump-In out of turn
    if (isJumpInPlay) {
      if (tapToConfirm && peekedCardId !== card.id) {
        navigator.vibrate?.(8);
        setPeekedCardId(card.id);
        return;
      }
      navigator.vibrate?.(20);
      setPeekedCardId(null);
      onJumpIn(card);
      return;
    }

    if (!isMyTurn) {
      if (tapToConfirm) {
        setPeekedCardId((prev) => (prev === card.id ? null : card.id));
      }
      return;
    }

    // Smart Combo selection when multiPlayNumbers is active
    if (
      rules.multiPlayNumbers &&
      !hasDrawnThisTurn &&
      pendingDraw === 0 &&
      isNum(card)
    ) {
      if (bannedColor && card.color === bannedColor) return;
      const sameNumCount = hand.filter(
        (c) => c.value === card.value && (!bannedColor || c.color !== bannedColor),
      ).length;

      if (selectedIds.length > 0) {
        if (card.value !== comboValue) return;
        const existingIdx = selectedIds.indexOf(card.id);
        if (existingIdx !== -1) {
          // Clicking the #1 card again when only 1 is selected immediately plays it!
          if (selectedIds.length === 1) {
            navigator.vibrate?.(15);
            setSelectedIds([]);
            setPeekedCardId(null);
            onPlayCard(card);
            return;
          }
          setSelectedIds((prev) => prev.filter((id) => id !== card.id));
        } else {
          setSelectedIds((prev) => [...prev, card.id]);
        }
        return;
      }

      if (playableSet.has(card.id) && sameNumCount >= 2) {
        navigator.vibrate?.(10);
        setPeekedCardId(null);
        setSelectedIds([card.id]);
        return;
      }
    }

    if (playableSet.has(card.id)) {
      if (tapToConfirm && peekedCardId !== card.id) {
        navigator.vibrate?.(8);
        setPeekedCardId(card.id);
        return;
      }
      navigator.vibrate?.(18);
      setPeekedCardId(null);
      onPlayCard(card);
    } else if (tapToConfirm) {
      setPeekedCardId((prev) => (prev === card.id ? null : card.id));
    }
  };

  const showQuickDraw = isMyTurn && canDraw && (playableCardIds.length === 0 || pendingDraw > 0);
  const comboCanUno =
    isMyTurn &&
    selectedIds.length > 0 &&
    hand.length - selectedIds.length === 1 &&
    !me?.calledUno;

  const turnPromptText =
    pendingDraw > 0
      ? playableCardIds.length > 0
        ? t('turnPromptPenaltyStack', { count: pendingDraw })
        : t('turnPromptPenalty', { count: pendingDraw })
      : playableCardIds.length > 0
        ? t('turnPromptPlay')
        : t('turnPromptDraw');

  return (
    <div
      className={`landscape-compact-hand relative z-20 mx-auto w-full max-w-6xl px-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-1 pb-[max(0.65rem,env(safe-area-inset-bottom))] transition-all duration-300 sm:px-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] sm:pb-[max(0.85rem,env(safe-area-inset-bottom))] ${
        isMyTurn
          ? 'rounded-t-3xl bg-gradient-to-t from-[#ffbe3d]/25 via-[#ffbe3d]/10 to-transparent shadow-[0_-12px_40px_rgba(255,190,61,0.22)]'
          : ''
      }`}
    >
      {/* Persistent Unmistakable Turn Callout / Combo Bar */}
      {isMyTurn && (
        <div className="mb-1.5 flex flex-wrap items-center justify-center gap-2">
          {selectedIds.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-white bg-[#10131e]/95 px-3 py-1.5 shadow-xl">
              <span className="text-xs font-bold text-[#ffbe3d]">{t('comboHint')}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.vibrate?.(20);
                  const ids = [...selectedIds];
                  setSelectedIds([]);
                  onPlayCards(ids);
                }}
                className="flex items-center gap-1 rounded-xl border border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] px-3.5 py-1 font-display text-xs font-black text-[#0b0d12] shadow hover:scale-105"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{t('playComboBtn', { count: selectedIds.length })}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="flex items-center gap-1 rounded-xl border border-white/25 bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-200 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                <span>{t('cancelCombo')}</span>
              </button>
            </div>
          ) : (
            <div className="landscape-hide-hint rounded-full border border-[#ffbe3d]/80 bg-[#10131e]/90 px-4 py-1 text-center text-xs font-extrabold text-[#ffe55c] shadow-lg sm:text-sm">
              {turnPromptText}
            </div>
          )}
        </div>
      )}

      {/* Compact Mobile & Desktop Action Strip */}
      <div className="mb-1 flex items-center justify-between gap-2 px-1">
        {me ? (
          <div
            className={`relative flex items-center gap-2 rounded-xl border px-2.5 py-1 shadow-lg backdrop-blur-md sm:hidden ${
              isMyTurn
                ? 'border-[#ffe55c] bg-[#ffbe3d]/25'
                : 'border-white/25 bg-[#10131e]/85'
            }`}
          >
            {emotes.map((em) => (
              <div
                key={em.id}
                className="animate-emote-float pointer-events-none absolute -top-6 left-2 z-30 text-2xl drop-shadow-lg"
              >
                {em.emoji}
              </div>
            ))}
            {taunts.map((ta) => (
              <div
                key={ta.id}
                className="animate-taunt-pop pointer-events-none absolute -top-9 left-0 z-30 whitespace-nowrap rounded-xl border-2 border-[#0b0d12] bg-white px-2.5 py-0.5 text-[11px] font-black text-[#0b0d12] shadow-lg"
              >
                {t(ta.phraseKey)}
              </div>
            ))}
            <AvatarPortrait
              avatar={me.avatar}
              frame={me.avatarFrame}
              size="xs"
              className={isMyTurn ? 'ring-2 ring-[#ffe55c]' : ''}
            />
            <span className="max-w-[75px] truncate text-xs font-extrabold text-white">
              {me.displayName}
            </span>
            <span className="rounded bg-white px-1.5 py-0.5 font-display text-xs font-black text-[#0b0d12] tabular-nums">
              {hand.length}
            </span>
            {cheerCount > 0 && (
              <span className="rounded bg-[#28d4f0]/25 px-1 text-[10px] font-black text-[#28d4f0] tabular-nums">
                📣 {cheerCount}
              </span>
            )}
          </div>
        ) : (
          <div className="sm:hidden" />
        )}

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSorted((s) => !s)}
            className={`flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold shadow transition-colors ${
              sorted
                ? 'border-[#ffbe3d] bg-[#ffbe3d] text-[#0b0d12]'
                : 'border-white/30 bg-[#10131e]/85 text-white hover:border-[#ffbe3d]'
            }`}
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            <span>{t('sortHand')}</span>
          </button>

          {showQuickDraw && (
            <button
              type="button"
              onClick={onDrawCard}
              className="animate-pulse rounded-xl border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] px-3.5 py-1.5 font-display text-xs font-black text-[#0b0d12] shadow-lg"
            >
              {pendingDraw > 0 ? t('acceptPenalty', { count: pendingDraw }) : t('drawNow')}
            </button>
          )}

          {canPass && (
            <button
              type="button"
              onClick={onPassTurn}
              className="rounded-xl border-2 border-white bg-[#10131e]/90 px-4 py-1.5 font-display text-xs font-black text-white shadow-lg transition-transform hover:scale-105 hover:border-[#ffbe3d] sm:text-sm"
            >
              {t('passTurnBtn')}
            </button>
          )}

          {(canCallUno || comboCanUno) && (
            <button
              type="button"
              onClick={onCallUno}
              className="animate-pulse rounded-xl border-2 border-white bg-gradient-to-r from-[#e52521] via-[#f97316] to-[#facc15] px-4 py-1.5 font-display text-sm font-black tracking-wider text-white shadow-[0_6px_20px_rgba(229,37,33,0.65)] transition-transform hover:scale-105 sm:px-6 sm:py-2 sm:text-base"
            >
              {t('unoBtn')}
            </button>
          )}
        </div>
      </div>

      <div className="flex items-end justify-between gap-2">
        {/* Desktop Bottom-Left Self Player Badge */}
        {me && (
          <div className="relative hidden shrink-0 flex-col items-start sm:flex">
            {isMyTurn && (
              <div
                className="pointer-events-none absolute -inset-6 -z-10 flex items-center justify-center"
                aria-hidden="true"
              >
                <div
                  className="animate-sunburst h-28 w-28 rounded-full opacity-90 blur-[2px]"
                  style={{
                    background:
                      'repeating-conic-gradient(from 0deg, rgba(255,224,102,0.85) 0deg 14deg, rgba(255,153,0,0) 14deg 28deg)',
                    maskImage: 'radial-gradient(circle, black 35%, transparent 72%)',
                    WebkitMaskImage: 'radial-gradient(circle, black 35%, transparent 72%)',
                  }}
                />
              </div>
            )}

            {emotes.map((em) => (
              <div
                key={em.id}
                className="animate-emote-float pointer-events-none absolute -top-7 left-6 z-30 text-3xl drop-shadow-lg"
              >
                {em.emoji}
              </div>
            ))}

            {taunts.map((ta) => (
              <div
                key={ta.id}
                className="animate-taunt-pop pointer-events-none absolute -top-11 left-0 z-30 whitespace-nowrap rounded-2xl border-2 border-[#0b0d12] bg-white px-3 py-1 text-xs font-black text-[#0b0d12] shadow-xl"
              >
                {t(ta.phraseKey)}
                <span className="absolute -bottom-1.5 left-4 h-2.5 w-2.5 rotate-45 border-r-2 border-b-2 border-[#0b0d12] bg-white" />
              </div>
            ))}

            <div
              className={`mb-1 max-w-[130px] truncate rounded-md border border-white/85 px-2.5 py-0.5 text-xs font-extrabold tracking-wide shadow-md ${
                isMyTurn
                  ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#111827]'
                  : 'bg-gradient-to-r from-[#28d4f0] to-[#0284c7] text-white'
              }`}
            >
              {me.displayName}
            </div>

            <div className="flex items-end gap-1.5">
              <AvatarPortrait
                avatar={me.avatar}
                frame={me.avatarFrame}
                size="md"
                className={isMyTurn ? 'ring-2 ring-[#ffe55c] ring-offset-2 ring-offset-black/40' : ''}
              />
              <div
                key={`mycnt_${hand.length}`}
                className="animate-count-pop flex h-7 min-w-6 items-center justify-center rounded-md border-2 border-[#0b0d12] bg-white px-1.5 font-display text-sm font-black text-[#0b0d12] shadow-md tabular-nums"
              >
                {hand.length}
              </div>
            </div>
          </div>
        )}

        {/* Swipeable Mobile / Curved Desktop Interactive Card Fan */}
        <div className="no-scrollbar flex w-full flex-1 touch-pan-x items-end justify-start overflow-x-auto px-5 pt-14 pb-2.5 scroll-px-5 sm:justify-center sm:overflow-visible sm:px-3 sm:pt-9 sm:pb-2">
          <div className="mx-auto flex items-end">
            {displayedHand.map((card, idx) => {
              const selectedOrder = selectedIds.indexOf(card.id);
              const isSelected = selectedOrder !== -1;
              const isPeeked = !isSelected && peekedCardId === card.id;
              const isComboMatch =
                selectedIds.length > 0 &&
                card.value === comboValue &&
                isNum(card) &&
                (!bannedColor || card.color !== bannedColor);
              const isJumpIn = !isMyTurn && jumpInSet.has(card.id);
              const playable =
                (isMyTurn && (selectedIds.length > 0 ? isComboMatch : playableSet.has(card.id))) ||
                isJumpIn;
              const canTap = playable || tapToConfirm;

              const isNew = newCardIds.has(card.id);
              const n = displayedHand.length;
              const mid = (n - 1) / 2;
              const offset = idx - mid;
              const angle = n > 1 ? offset * Math.min(3.8, 22 / n) : 0;
              const arcY = Math.abs(offset) * Math.abs(offset) * (n > 9 ? 0.35 : 0.8);
              const overlapClass = idx === 0 ? '' : n > 10 ? '-ml-3.5 sm:-ml-7' : '-ml-2 sm:-ml-4';
              const dealDelayMs = turnSeq <= 1 && isNew ? idx * 50 : 0;

              return (
                <div
                  key={card.id}
                  className={`hand-card-slot relative shrink-0 ${overlapClass} ${
                    isSelected
                      ? 'is-selected'
                      : isPeeked
                        ? 'is-peeked'
                        : isJumpIn
                          ? 'is-jumpin'
                          : playable
                            ? 'is-playable'
                            : ''
                  } ${
                    turnSeq <= 1 && isNew
                      ? 'animate-card-deal'
                      : isNew
                        ? 'animate-card-enter'
                        : ''
                  }`}
                  onClick={() => {
                    if (canTap) triggerHaptic('tap');
                  }}
                  style={
                    {
                      zIndex: isSelected ? 45 : isPeeked ? 48 : playable ? 20 + idx : idx + 1,
                      '--card-y': `${arcY}px`,
                      '--card-rot': `${angle}deg`,
                      animationDelay: `${dealDelayMs}ms`,
                    } as React.CSSProperties
                  }
                >
                  {isSelected && (
                    <span className="pointer-events-none absolute -top-3 left-1/2 z-50 -translate-x-1/2 rounded-full border-2 border-white bg-[#ffbe3d] px-2 py-0.5 font-display text-[11px] font-black text-[#0b0d12] shadow-md">
                      #{selectedOrder + 1}
                    </span>
                  )}

                  {isPeeked && playable && (
                    <span className="pointer-events-none absolute -top-6 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-full border border-white bg-[#ffbe3d] px-2 py-0.5 font-display text-[10px] font-black text-[#0b0d12] shadow-md">
                      {t('tapAgainToPlay')}
                    </span>
                  )}

                  {isJumpIn && !isPeeked && (
                    <span className="pointer-events-none absolute -top-3 left-1/2 z-50 -translate-x-1/2 animate-bounce rounded-full border border-white bg-[#28d4f0] px-2 py-0.5 font-display text-[10px] font-black text-[#0b0d12] shadow whitespace-nowrap">
                      {t('jumpInBadge')}
                    </span>
                  )}

                  <UnoCard
                    card={card}
                    size="hand"
                    darkSide={darkSide}
                    locked={Boolean(bannedColor && card.color === bannedColor)}
                    playable={playable}
                    disabled={!canTap}
                    onClick={canTap ? () => handleCardTap(card) : undefined}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
