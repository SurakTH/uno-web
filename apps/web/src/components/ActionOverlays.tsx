import { useEffect, useState } from 'react';
import type { Card, CardColor, SanitizedPlayerSeat } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { usePreferences } from '../lib/preferences.tsx';
import { AvatarPortrait } from './AvatarPortrait.tsx';

const WILD_COLORS: Array<{
  color: CardColor;
  bg: string;
  corner: string;
  shape: string;
  code: string;
  labelKey: string;
}> = [
  {
    color: 'red',
    bg: 'bg-gradient-to-br from-[#ff3b30] to-[#b91c1c]',
    corner: 'rounded-tl-full',
    shape: '◆',
    code: 'R',
    labelKey: 'colorRed',
  },
  {
    color: 'blue',
    bg: 'bg-gradient-to-bl from-[#38a3ff] to-[#00449e]',
    corner: 'rounded-tr-full',
    shape: '■',
    code: 'B',
    labelKey: 'colorBlue',
  },
  {
    color: 'yellow',
    bg: 'bg-gradient-to-tr from-[#ffe23b] to-[#d97706] text-[#111827]',
    corner: 'rounded-bl-full',
    shape: '★',
    code: 'Y',
    labelKey: 'colorYellow',
  },
  {
    color: 'green',
    bg: 'bg-gradient-to-tl from-[#5de04c] to-[#15803d]',
    corner: 'rounded-br-full',
    shape: '▲',
    code: 'G',
    labelKey: 'colorGreen',
  },
];

const DARK_WILD_COLORS: Array<{
  color: CardColor;
  bg: string;
  corner: string;
  shape: string;
  code: string;
  labelKey: string;
}> = [
  {
    color: 'red',
    bg: 'bg-gradient-to-br from-[#db2777] to-[#831843]',
    corner: 'rounded-tl-full',
    shape: '♥',
    code: 'P',
    labelKey: 'colorPink',
  },
  {
    color: 'blue',
    bg: 'bg-gradient-to-bl from-[#14b8a6] to-[#115e59]',
    corner: 'rounded-tr-full',
    shape: '◈',
    code: 'T',
    labelKey: 'colorTeal',
  },
  {
    color: 'yellow',
    bg: 'bg-gradient-to-tr from-[#f97316] to-[#9a3412]',
    corner: 'rounded-bl-full',
    shape: '☀',
    code: 'O',
    labelKey: 'colorOrange',
  },
  {
    color: 'green',
    bg: 'bg-gradient-to-tl from-[#9333ea] to-[#4c1d95]',
    corner: 'rounded-br-full',
    shape: '⬡',
    code: 'U',
    labelKey: 'colorPurple',
  },
];

interface WildColorModalProps {
  open: boolean;
  darkSide?: boolean;
  bannedColor?: CardColor;
  onSelect: (color: CardColor) => void;
}

export function WildColorModal({ open, darkSide = false, bannedColor, onSelect }: WildColorModalProps) {
  const { t } = useI18n();
  const { colorblindMode } = usePreferences();
  if (!open) return null;
  const wheel = darkSide ? DARK_WILD_COLORS : WILD_COLORS;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex flex-col items-center rounded-3xl border-2 border-white/30 bg-[#10131e]/95 p-6 text-center shadow-2xl">
        <h3 className="mb-5 font-display text-xl font-black tracking-wide text-white">
          {t('chooseWildTitle')}
        </h3>

        {/* Circular 4-Quadrant Glowing UNO Color Wheel */}
        <div className="relative grid h-56 w-56 grid-cols-2 grid-rows-2 gap-2.5 rounded-full border-4 border-white/85 bg-[#0b0d12] p-2.5 shadow-[0_0_45px_rgba(255,190,61,0.35)]">
          {wheel.map((item) => {
            const disabled = item.color === bannedColor;
            return (
              <button
                key={item.color}
                type="button"
                disabled={disabled}
                onClick={() => onSelect(item.color)}
                className={`flex flex-col items-center justify-center gap-0.5 border-2 border-white/90 font-display text-sm font-black shadow-inner transition-transform duration-150 ${item.bg} ${item.corner} ${
                  disabled ? 'cursor-not-allowed opacity-25 grayscale' : 'hover:scale-105'
                }`}
              >
                <span className={colorblindMode ? 'text-xl font-black' : 'text-lg'}>
                  {disabled ? '🔒' : colorblindMode ? `${item.code} ${item.shape}` : item.shape}
                </span>
                <span>{t(item.labelKey)}</span>
              </button>
            );
          })}
          <div className="pointer-events-none absolute top-1/2 left-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#10131e] font-display text-xs font-black text-[#ffbe3d] shadow-lg">
            UNO
          </div>
        </div>
      </div>
    </div>
  );
}

interface SwapTargetModalProps {
  open: boolean;
  opponents: SanitizedPlayerSeat[];
  onSelect: (targetId: string) => void;
}

export function SwapTargetModal({ open, opponents, onSelect }: SwapTargetModalProps) {
  const { t } = useI18n();
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border-2 border-white/30 bg-[#10131e]/95 p-6 shadow-2xl">
        <h3 className="mb-4 text-center font-display text-xl font-black text-white">
          {t('chooseSwapTitle')}
        </h3>
        <div className="space-y-2.5">
          {opponents.map((opp) => (
            <button
              key={opp.id}
              type="button"
              onClick={() => onSelect(opp.id)}
              className="flex w-full items-center justify-between rounded-2xl border border-white/20 bg-white/5 px-4 py-3 text-left transition-colors hover:border-[#ffbe3d] hover:bg-[#ffbe3d]/15"
            >
              <div className="flex items-center gap-3">
                <AvatarPortrait avatar={opp.avatar} size="sm" />
                <span className="font-bold text-white">{opp.displayName}</span>
              </div>
              <span className="tabular-nums rounded-lg border border-white/20 bg-white px-2.5 py-1 text-sm font-black text-[#0b0d12]">
                {t('cardsLeft', { count: opp.cardCount })}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

interface Wild4PromptProps {
  open: boolean;
  pendingDraw: number;
  canChallenge: boolean;
  stackCards?: Card[];
  onAccept: () => void;
  onChallenge: () => void;
  onStackCard?: (card: Card) => void;
}

export function Wild4Prompt({
  open,
  pendingDraw,
  canChallenge,
  stackCards = [],
  onAccept,
  onChallenge,
  onStackCard,
}: Wild4PromptProps) {
  const { t } = useI18n();
  if (!open) return null;

  const firstStack = stackCards[0];
  const stackLabelVal =
    firstStack?.value === 'wild10'
      ? '10'
      : firstStack?.value === 'wild6'
        ? '6'
        : firstStack?.value === 'wild5'
          ? '5'
          : '4';

  return (
    <div className="mx-auto w-full max-w-lg rounded-2xl border-2 border-[#ffbe3d] bg-[#10131e]/95 px-3.5 py-2.5 text-center shadow-[0_8px_32px_rgba(0,0,0,0.75)] backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
        <span className="font-display text-sm font-black text-[#ffbe3d] tabular-nums sm:text-base">
          {t('wild4AlertTitle', { count: pendingDraw })}
        </span>
        <span className="text-xs text-slate-200">{t('wild4AlertDesc')}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
        {firstStack && onStackCard && (
          <button
            type="button"
            onClick={() => onStackCard(firstStack)}
            className="animate-pulse rounded-xl border-2 border-white bg-gradient-to-r from-[#ff3b30] via-[#f97316] to-[#ffbe3d] px-3.5 py-1.5 font-display text-xs font-black text-white shadow-lg transition-transform hover:scale-105 sm:text-sm"
          >
            {t('wild4StackBtn', { val: stackLabelVal })}
          </button>
        )}
        <button
          type="button"
          onClick={onAccept}
          className="rounded-xl border-2 border-white bg-white px-3.5 py-1.5 font-display text-xs font-black text-[#0b0d12] shadow transition-transform hover:scale-105 sm:text-sm"
        >
          {t('wild4AcceptBtn', { count: pendingDraw })}
        </button>
        {canChallenge && (
          <button
            type="button"
            onClick={onChallenge}
            className="rounded-xl border-2 border-white/80 bg-[#28d4f0] px-3.5 py-1.5 font-display text-xs font-black text-[#0b0d12] shadow transition-transform hover:scale-105 sm:text-sm"
          >
            {t('wild4ChallengeBtn')}
          </button>
        )}
      </div>
    </div>
  );
}

interface TakenOverModalProps {
  open: boolean;
  onBackHome: () => void;
}

export function TakenOverModal({ open, onBackHome }: TakenOverModalProps) {
  const { t } = useI18n();
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border-2 border-white/30 bg-[#10131e] p-6 text-center shadow-2xl">
        <h3 className="font-display text-xl font-black text-white">{t('takenOverTitle')}</h3>
        <p className="mt-2 text-sm text-slate-300">{t('takenOverDesc')}</p>
        <button
          type="button"
          onClick={onBackHome}
          className="mt-5 w-full rounded-xl border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] py-2.5 font-display font-black text-[#0b0d12]"
        >
          {t('backHomeBtn')}
        </button>
      </div>
    </div>
  );
}

interface Target4ModalProps {
  open: boolean;
  darkSide?: boolean;
  bannedColor?: CardColor;
  opponents: SanitizedPlayerSeat[];
  onConfirm: (color: CardColor, targetPlayerId: string) => void;
}

export function Target4Modal({
  open,
  darkSide = false,
  bannedColor,
  opponents,
  onConfirm,
}: Target4ModalProps) {
  const { t } = useI18n();
  const [selectedColor, setSelectedColor] = useState<CardColor | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setSelectedColor(null);
      setSelectedTarget(null);
    }
  }, [open]);

  if (!open) return null;
  const wheel = darkSide ? DARK_WILD_COLORS : WILD_COLORS;
  const activeColor = selectedColor && selectedColor !== bannedColor ? selectedColor : null;
  const effectiveTarget =
    selectedTarget && opponents.some((o) => o.id === selectedTarget)
      ? selectedTarget
      : opponents[0]?.id ?? null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border-2 border-[#ffbe3d]/60 bg-[#10131e]/95 p-5 text-center shadow-2xl">
        <h3 className="font-display text-xl font-black text-[#ffbe3d]">
          {t('chooseTarget4Title')}
        </h3>

        <div className="mt-4 text-left">
          <div className="mb-2 text-xs font-bold text-slate-300">{t('chooseTarget4Step1')}</div>
          <div className="grid grid-cols-4 gap-2">
            {wheel.map((item) => {
              const disabled = item.color === bannedColor;
              const picked = activeColor === item.color;
              return (
                <button
                  key={item.color}
                  type="button"
                  disabled={disabled}
                  onClick={() => setSelectedColor(item.color)}
                  className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border-2 font-display text-xs font-black transition-transform ${
                    item.bg
                  } ${picked ? 'scale-105 border-white ring-2 ring-[#ffbe3d]' : 'border-white/50 opacity-85'} ${
                    disabled ? 'cursor-not-allowed opacity-30' : ''
                  }`}
                >
                  <span>{item.shape}</span>
                  <span>{t(item.labelKey)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 text-left">
          <div className="mb-2 text-xs font-bold text-slate-300">{t('chooseTarget4Step2')}</div>
          <div className="space-y-2">
            {opponents.map((opp) => {
              const picked = effectiveTarget === opp.id;
              return (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => setSelectedTarget(opp.id)}
                  className={`flex min-h-[48px] w-full items-center justify-between rounded-2xl border-2 px-3.5 py-2 transition-colors ${
                    picked
                      ? 'border-[#ffbe3d] bg-[#ffbe3d]/20'
                      : 'border-white/20 bg-white/5 hover:border-white/40'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <AvatarPortrait avatar={opp.avatar} frame={opp.avatarFrame} size="xs" />
                    <span className="font-bold text-white">{opp.displayName}</span>
                  </div>
                  <span className="rounded-lg bg-black/50 px-2.5 py-1 font-display text-xs font-black text-[#ffbe3d] tabular-nums">
                    {t('cardsLeft', { count: opp.cardCount })}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          disabled={!activeColor || !effectiveTarget}
          onClick={() => {
            if (activeColor && effectiveTarget) {
              onConfirm(activeColor, effectiveTarget);
              setSelectedColor(null);
              setSelectedTarget(null);
            }
          }}
          className="mt-5 min-h-[48px] w-full rounded-2xl border-2 border-white bg-gradient-to-r from-[#ff3b30] to-[#f97316] py-3 font-display text-base font-black text-white shadow-lg transition-transform hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t('confirmTarget4Btn')}
        </button>
      </div>
    </div>
  );
}
