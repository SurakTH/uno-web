import type { EmoteBurst, FlipSide, SanitizedPlayerSeat, TauntBurst } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { AvatarPortrait } from './AvatarPortrait.tsx';
import { UnoCard } from './UnoCard.tsx';

const OPP_DOT_COLORS: Record<string, string> = {
  red: 'bg-[#ff3b30]',
  blue: 'bg-[#38a3ff]',
  green: 'bg-[#5de04c]',
  yellow: 'bg-[#ffe23b]',
  wild: 'bg-gradient-to-br from-[#ff3b30] via-[#ffe23b] to-[#38a3ff]',
};

const DARK_OPP_DOT_COLORS: Record<string, string> = {
  red: 'bg-[#ec4899]',
  blue: 'bg-[#14b8a6]',
  green: 'bg-[#9333ea]',
  yellow: 'bg-[#f97316]',
  wild: 'bg-gradient-to-br from-[#ec4899] via-[#f97316] to-[#14b8a6]',
};

interface OpponentSeatProps {
  player: SanitizedPlayerSeat;
  isTurn: boolean;
  isVulnerable: boolean;
  isSpectator: boolean;
  emotes: EmoteBurst[];
  taunts?: TauntBurst[];
  cheerCount?: number;
  fanSide?: 'top' | 'left' | 'right';
  compact?: boolean;
  gameMode?: 'ffa' | 'team2v2';
  flipMode?: boolean;
  flipSide?: FlipSide;
  onInspectOpposite?: (player: SanitizedPlayerSeat) => void;
  onCatchUno: (targetId: string) => void;
}

export function OpponentSeat({
  player,
  isTurn,
  isVulnerable,
  isSpectator,
  emotes,
  taunts = [],
  cheerCount = 0,
  fanSide = 'top',
  compact = false,
  gameMode = 'ffa',
  flipMode = false,
  flipSide = 'light',
  onInspectOpposite,
  onCatchUno,
}: OpponentSeatProps) {
  const { t } = useI18n();
  const visibleCount = Math.min(player.cardCount, 7);
  const hasOpposite = Boolean(flipMode && player.oppositeCards && player.oppositeCards.length > 0);
  const oppositeIsDark = flipSide === 'light';
  const dotPalette = oppositeIsDark ? DARK_OPP_DOT_COLORS : OPP_DOT_COLORS;

  if (compact) {
    return (
      <div
        className={`relative flex shrink-0 items-center gap-2 rounded-2xl border-2 px-2.5 py-1.5 backdrop-blur-md transition-all duration-200 ${
          player.eliminated
            ? 'border-red-500/40 bg-black/60 opacity-55 grayscale'
            : isTurn
              ? 'border-[#ffe55c] bg-[#ffbe3d]/25 shadow-[0_0_16px_rgba(255,229,92,0.45)]'
              : 'border-white/25 bg-[#10131e]/80'
        }`}
      >
        {emotes.map((em) => (
          <div
            key={em.id}
            className="animate-emote-float pointer-events-none absolute -top-5 left-3 z-30 text-2xl drop-shadow-lg"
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
          avatar={player.avatar}
          frame={player.avatarFrame}
          size="xs"
          className={isTurn ? 'ring-2 ring-[#ffe55c]' : ''}
        />

        <div className="min-w-0">
          <div className="max-w-[74px] truncate text-[11px] font-extrabold text-white">
            {player.displayName}
          </div>
          <div className="flex items-center gap-1">
            {gameMode === 'team2v2' && player.team && (
              <span
                className={`rounded px-1 text-[9px] font-black ${
                  player.team === 'A'
                    ? 'bg-[#28d4f0]/25 text-[#28d4f0]'
                    : 'bg-[#f97316]/25 text-[#ffbe3d]'
                }`}
              >
                {player.team}
              </span>
            )}
            {player.calledUno && player.cardCount === 1 && !player.eliminated && (
              <span className="rounded bg-red-600 px-1 text-[9px] font-black text-white">UNO!</span>
            )}
            {player.eliminated && (
              <span className="rounded bg-red-700 px-1 text-[9px] font-black text-white">KO 25+</span>
            )}
            {cheerCount > 0 && (
              <span className="rounded bg-[#28d4f0]/25 px-1 text-[9px] font-black text-[#28d4f0] tabular-nums">
                📣 {cheerCount}
              </span>
            )}
            {isTurn && (player.isBot || player.botControlled) && (
              <span className="animate-pulse text-[10px] font-black text-[#ffbe3d]">•••</span>
            )}
            {!player.connected && !player.isBot && (
              <span className="text-[9px] text-slate-300">OFF</span>
            )}
          </div>
        </div>

        <div
          key={`cnt_${player.cardCount}`}
          className="animate-count-pop flex h-6 min-w-5 items-center justify-center rounded-md border-2 border-[#0b0d12] bg-white px-1 font-display text-xs font-black text-[#0b0d12] tabular-nums"
        >
          {player.cardCount}
        </div>

        {hasOpposite && onInspectOpposite && (
          <button
            type="button"
            onClick={() => onInspectOpposite(player)}
            className="flex items-center gap-0.5 rounded-lg border border-white/25 bg-black/55 px-1.5 py-1 text-[10px] font-bold text-[#28d4f0] hover:border-[#28d4f0]"
            title={t('flipOppositePill', { count: player.oppositeCards!.length })}
          >
            <div className="flex -space-x-0.5">
              {player.oppositeCards!.slice(0, 4).map((c, idx) => (
                <span
                  key={idx}
                  className={`h-2.5 w-1.5 rounded-[2px] border border-white/60 ${dotPalette[c.color] ?? 'bg-slate-400'}`}
                />
              ))}
            </div>
            <span aria-hidden="true">👁</span>
          </button>
        )}

        {isVulnerable && !isSpectator && (
          <button
            type="button"
            onClick={() => onCatchUno(player.id)}
            className="animate-bounce rounded-lg border border-white bg-red-600 px-2 py-0.5 text-[10px] font-black text-white shadow"
          >
            {t('catchBtn')}
          </button>
        )}
      </div>
    );
  }

  const fanTiltClass =
    fanSide === 'left'
      ? '-rotate-[18deg] -skew-y-6'
      : fanSide === 'right'
        ? 'rotate-[18deg] skew-y-6'
        : '';

  const fanCards = (
    <div
      className={`relative flex flex-col items-center transition-transform duration-300 ${fanTiltClass} ${
        hasOpposite && onInspectOpposite ? 'cursor-pointer' : ''
      }`}
      onClick={hasOpposite && onInspectOpposite ? () => onInspectOpposite(player) : undefined}
      title={hasOpposite ? t('flipOppositePill', { count: player.oppositeCards!.length }) : undefined}
    >
      <div className="flex items-center justify-center">
        {Array.from({ length: visibleCount }).map((_, idx) => {
          const mid = (visibleCount - 1) / 2;
          const deg = (idx - mid) * 7;
          const oppFace = hasOpposite ? player.oppositeCards![idx] : undefined;
          return (
            <div
              key={idx}
              className={idx === 0 ? '' : '-ml-5 sm:-ml-6'}
              style={{ transform: `rotate(${deg}deg)` }}
            >
              {oppFace ? (
                <UnoCard
                  card={{ id: `opp_${player.id}_${idx}`, color: oppFace.color, value: oppFace.value }}
                  darkSide={oppositeIsDark}
                  size="xs"
                />
              ) : (
                <UnoCard faceDown cardBack={player.cardBack} size="xs" />
              )}
            </div>
          );
        })}
      </div>
      {hasOpposite && (
        <span className="mt-0.5 rounded-full border border-white/25 bg-black/70 px-1.5 py-0.5 text-[9px] font-bold text-[#28d4f0] shadow">
          👁 {player.oppositeCards!.length}
        </span>
      )}
      {/* Glossy tabletop reflection underneath fanned opponent cards */}
      {visibleCount > 0 && !hasOpposite && (
        <div
          className="pointer-events-none -mt-3 flex origin-top -scale-y-75 items-center justify-center opacity-20 blur-[1px]"
          aria-hidden="true"
        >
          {Array.from({ length: visibleCount }).map((_, idx) => {
            const mid = (visibleCount - 1) / 2;
            const deg = (idx - mid) * 7;
            return (
              <div
                key={idx}
                className={idx === 0 ? '' : '-ml-5 sm:-ml-6'}
                style={{ transform: `rotate(${deg}deg)` }}
              >
                <UnoCard faceDown cardBack={player.cardBack} size="xs" />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  const badge = (
    <div className="relative flex flex-col items-start">
      {/* Radiant Golden Sunburst Halo behind active turn player */}
      {isTurn && (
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

      {/* Floating Emotes */}
      {emotes.map((em) => (
        <div
          key={em.id}
          className="animate-emote-float pointer-events-none absolute -top-7 left-6 z-30 text-3xl drop-shadow-lg"
        >
          {em.emoji}
        </div>
      ))}

      {/* Comic Taunt Speech Bubble */}
      {taunts.map((ta) => (
        <div
          key={ta.id}
          className="animate-taunt-pop pointer-events-none absolute -top-11 left-0 z-30 whitespace-nowrap rounded-2xl border-2 border-[#0b0d12] bg-white px-3 py-1 text-xs font-black text-[#0b0d12] shadow-xl"
        >
          {t(ta.phraseKey)}
          <span className="absolute -bottom-1.5 left-4 h-2.5 w-2.5 rotate-45 border-r-2 border-b-2 border-[#0b0d12] bg-white" />
        </div>
      ))}

      {/* Cyan / Gold Glossy Nameplate */}
      <div
        className={`mb-1 max-w-[118px] truncate rounded-md border border-white/80 px-2.5 py-0.5 text-xs font-extrabold tracking-wide shadow-md ${
          isTurn
            ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#111827]'
            : 'bg-gradient-to-r from-[#28d4f0] to-[#0284c7] text-white'
        }`}
      >
        {player.displayName}
      </div>

      {/* Portrait + Mini White Card Count Tile */}
      <div className="relative flex items-end gap-1.5">
        <AvatarPortrait
          avatar={player.avatar}
          frame={player.avatarFrame}
          size="md"
          className={isTurn ? 'ring-2 ring-[#ffe55c] ring-offset-2 ring-offset-black/40' : ''}
        />
        <div
          key={`cnt_${player.cardCount}`}
          className="animate-count-pop flex h-7 min-w-6 items-center justify-center rounded-md border-2 border-[#0b0d12] bg-white px-1.5 font-display text-sm font-black text-[#0b0d12] shadow-md tabular-nums"
        >
          {player.cardCount}
        </div>
      </div>

      {/* Status & Catch UNO */}
      <div className="mt-1 flex flex-wrap gap-1">
        {gameMode === 'team2v2' && player.team && (
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${
              player.team === 'A'
                ? 'bg-[#28d4f0]/25 text-[#28d4f0] border border-[#28d4f0]/40'
                : 'bg-[#f97316]/25 text-[#ffbe3d] border border-[#ffbe3d]/40'
            }`}
          >
            {player.team === 'A' ? t('teamA') : t('teamB')}
          </span>
        )}
        {isTurn && (player.isBot || player.botControlled) && (
          <span className="animate-pulse rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-black text-[#ffbe3d]">
            •••
          </span>
        )}
        {cheerCount > 0 && (
          <span className="rounded-md border border-[#28d4f0]/50 bg-[#28d4f0]/20 px-1.5 py-0.5 text-[10px] font-black text-[#28d4f0] tabular-nums">
            📣 {cheerCount}
          </span>
        )}
        {player.eliminated && (
          <span className="rounded-md border border-red-400 bg-red-700 px-1.5 py-0.5 text-[10px] font-black text-white shadow">
            💀 KO 25+
          </span>
        )}
        {player.calledUno && player.cardCount === 1 && !player.eliminated && (
          <span className="rounded-md border border-white bg-gradient-to-r from-[#e52521] to-[#f97316] px-1.5 py-0.5 text-[10px] font-black text-white shadow">
            {t('unoBadge')}
          </span>
        )}
        {player.botControlled && (
          <span className="rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
            {t('autoBotBadge')}
          </span>
        )}
        {!player.connected && !player.isBot && (
          <span className="rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-slate-300">
            {t('offlineBadge')}
          </span>
        )}
      </div>

      {isVulnerable && !isSpectator && (
        <button
          type="button"
          onClick={() => onCatchUno(player.id)}
          className="mt-1 animate-bounce rounded-lg border-2 border-white bg-gradient-to-r from-[#ef4444] to-[#f97316] px-2.5 py-1 text-xs font-black text-white shadow-lg"
        >
          {t('catchBtn')}
        </button>
      )}
    </div>
  );

  if (fanSide === 'left') {
    return (
      <div className="flex flex-col items-center gap-2 lg:flex-row lg:items-center lg:gap-4">
        {badge}
        <div className="hidden lg:block">{fanCards}</div>
      </div>
    );
  }

  if (fanSide === 'right') {
    return (
      <div className="flex flex-col items-center gap-2 lg:flex-row-reverse lg:items-center lg:gap-4">
        {badge}
        <div className="hidden lg:block">{fanCards}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1.5">
      {badge}
      <div className="hidden sm:block">{fanCards}</div>
    </div>
  );
}
