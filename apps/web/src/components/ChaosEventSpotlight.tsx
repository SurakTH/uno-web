import { useEffect, useRef, useState } from 'react';
import { Gift, Lock, RefreshCw, Sparkles, X, Zap } from 'lucide-react';
import type { DisruptionEvent, DisruptionType } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';

interface ChaosEventSpotlightProps {
  event: DisruptionEvent | null | undefined;
  darkSide?: boolean;
}

const ROULETTE_TYPES: DisruptionType[] = [
  'ban_color',
  'double_draw',
  'reverse_storm',
  'gift_card',
  'chaos_draw_all',
];

function EventIcon({ type, className }: { type: DisruptionType; className?: string }) {
  switch (type) {
    case 'ban_color':
      return <Lock className={className} />;
    case 'double_draw':
      return <Zap className={className} />;
    case 'reverse_storm':
      return <RefreshCw className={className} />;
    case 'gift_card':
      return <Gift className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

function eventAccent(type: DisruptionType): { ring: string; bg: string; badge: string } {
  switch (type) {
    case 'ban_color':
      return {
        ring: 'border-red-400 shadow-[0_0_40px_rgba(248,113,113,0.45)]',
        bg: 'from-red-500/25 to-orange-500/15',
        badge: 'bg-red-500/25 text-red-200',
      };
    case 'double_draw':
      return {
        ring: 'border-amber-400 shadow-[0_0_40px_rgba(251,191,36,0.45)]',
        bg: 'from-amber-500/25 to-orange-500/15',
        badge: 'bg-amber-500/25 text-amber-200',
      };
    case 'reverse_storm':
      return {
        ring: 'border-[#28d4f0] shadow-[0_0_40px_rgba(40,212,240,0.45)]',
        bg: 'from-[#28d4f0]/25 to-blue-500/15',
        badge: 'bg-[#28d4f0]/25 text-[#28d4f0]',
      };
    case 'gift_card':
      return {
        ring: 'border-emerald-400 shadow-[0_0_40px_rgba(52,211,153,0.45)]',
        bg: 'from-emerald-500/25 to-teal-500/15',
        badge: 'bg-emerald-500/25 text-emerald-200',
      };
    default:
      return {
        ring: 'border-purple-400 shadow-[0_0_40px_rgba(192,132,252,0.45)]',
        bg: 'from-purple-500/25 to-pink-500/15',
        badge: 'bg-purple-500/25 text-purple-200',
      };
  }
}

export function ChaosEventSpotlight({ event, darkSide = false }: ChaosEventSpotlightProps) {
  const { t } = useI18n();
  const [visibleEvent, setVisibleEvent] = useState<DisruptionEvent | null>(null);
  const [rolling, setRolling] = useState(false);
  const [spinIndex, setSpinIndex] = useState(0);
  const lastEventIdRef = useRef<string | null>(event?.id ?? null);

  useEffect(() => {
    if (!event?.id) {
      lastEventIdRef.current = null;
      setVisibleEvent(null);
      setRolling(false);
      return;
    }
    if (lastEventIdRef.current === event.id) return;
    lastEventIdRef.current = event.id;
    setVisibleEvent(event);
    setRolling(true);

    const spinTimer = setInterval(() => {
      setSpinIndex((i) => (i + 1) % ROULETTE_TYPES.length);
    }, 110);

    const lockTimer = setTimeout(() => {
      clearInterval(spinTimer);
      setRolling(false);
    }, 760);

    const hideTimer = setTimeout(() => {
      setVisibleEvent((cur) => (cur?.id === event.id ? null : cur));
    }, 4300);

    return () => {
      clearInterval(spinTimer);
      clearTimeout(lockTimer);
      clearTimeout(hideTimer);
    };
  }, [event?.id]);

  if (!visibleEvent) return null;

  const shownType = rolling ? ROULETTE_TYPES[spinIndex] : visibleEvent.type;
  const accent = eventAccent(shownType);

  const colorKey = visibleEvent.bannedColor
    ? darkSide
      ? `color${
          visibleEvent.bannedColor === 'red'
            ? 'Pink'
            : visibleEvent.bannedColor === 'blue'
              ? 'Teal'
              : visibleEvent.bannedColor === 'yellow'
                ? 'Orange'
                : 'Purple'
        }`
      : `color${visibleEvent.bannedColor.charAt(0).toUpperCase()}${visibleEvent.bannedColor.slice(1)}`
    : '';
  const colorName = colorKey ? t(colorKey) : '';

  const title = rolling ? t('chaosRollingTitle') : t(`chaosTitle_${visibleEvent.type}`);
  const desc = rolling
    ? ''
    : t(`chaosDesc_${visibleEvent.type}`, {
        color: colorName,
        turns: visibleEvent.turnsRemaining ?? 4,
      });

  return (
    <div
      className="fixed inset-x-0 top-16 z-40 flex justify-center px-3 sm:top-20"
      onClick={() => setVisibleEvent(null)}
    >
      <div
        role="status"
        aria-live="polite"
        className={`relative w-full max-w-[92vw] cursor-pointer overflow-hidden rounded-3xl border-2 bg-[#10131e]/95 bg-gradient-to-br p-4 backdrop-blur-xl transition-all duration-200 sm:max-w-md sm:p-5 ${accent.ring} ${accent.bg}`}
      >
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/30 bg-black/50 sm:h-14 sm:w-14 ${
              rolling ? 'animate-spin' : 'animate-bounce'
            }`}
          >
            <EventIcon type={shownType} className="h-6 w-6 text-[#ffbe3d] sm:h-7 sm:w-7" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`rounded-full px-2 py-0.5 font-display text-[10px] font-black tracking-wider uppercase ${accent.badge}`}
              >
                {t('chaosEventHeader')}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setVisibleEvent(null);
                }}
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h3 className="mt-1 font-display text-base font-black text-white sm:text-lg">
              {title}
            </h3>

            {desc && (
              <p className="mt-1 text-xs font-medium leading-relaxed text-slate-200 sm:text-sm">
                {desc}
              </p>
            )}

            {!rolling && (
              <div className="mt-2 text-[10px] font-bold text-slate-400">
                {t('chaosTapDismiss')}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
