import { RotateCcw, Trophy } from 'lucide-react';
import type { SanitizedPlayerSeat } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { AvatarPortrait } from './AvatarPortrait.tsx';

interface WinnerModalProps {
  open: boolean;
  winner: SanitizedPlayerSeat | undefined;
  players: SanitizedPlayerSeat[];
  isHost: boolean;
  onRematch: () => void;
  onBackLobby: () => void;
  onLeave: () => void;
}

const CONFETTI_COLORS = ['#ff3b30', '#38a3ff', '#5de04c', '#ffe23b', '#ffbe3d', '#ec4899'];

export function WinnerModal({
  open,
  winner,
  players,
  isHost,
  onRematch,
  onBackLobby,
  onLeave,
}: WinnerModalProps) {
  const { t } = useI18n();
  if (!open || !winner) return null;

  const sorted = [...players].sort((a, b) => a.cardCount - b.cardCount);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/75 p-4 backdrop-blur-sm">
      {/* Falling Confetti Shower */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {Array.from({ length: 24 }).map((_, i) => (
          <span
            key={i}
            className="animate-confetti absolute top-0 h-3 w-2 rounded-xs"
            style={{
              left: `${(i * 4.2) % 100}%`,
              backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
              animationDelay: `${(i % 7) * 0.3}s`,
              animationDuration: `${2.1 + (i % 4) * 0.35}s`,
            }}
          />
        ))}
      </div>

      <div className="relative z-10 w-full max-w-md rounded-3xl border-2 border-white/35 bg-[#10131e]/95 p-6 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-white/80 bg-gradient-to-br from-[#ffbe3d] to-[#f97316] text-[#0b0d12] shadow-lg">
          <Trophy className="h-8 w-8" />
        </div>
        <h2 className="font-display text-2xl font-black text-white">{t('winnerTitle')}</h2>
        <p className="mt-1 text-base font-semibold text-[#ffbe3d]">
          {t('winnerSubtitle', { name: winner.displayName })}
        </p>

        <div className="mt-5 space-y-2 text-left">
          {sorted.map((p, idx) => (
            <div
              key={p.id}
              className={`flex items-center justify-between rounded-2xl px-3.5 py-2 ${
                p.id === winner.id
                  ? 'border-2 border-[#ffbe3d] bg-[#ffbe3d]/15'
                  : 'border border-white/10 bg-white/5'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="tabular-nums text-sm font-black text-slate-300">#{idx + 1}</span>
                <AvatarPortrait avatar={p.avatar} size="xs" />
                <span className="font-bold text-white">{p.displayName}</span>
                {p.wins > 0 && (
                  <span className="rounded bg-[#ffbe3d]/20 px-1.5 py-0.5 text-[10px] font-black text-[#ffbe3d] tabular-nums">
                    🏆 {p.wins}
                  </span>
                )}
              </div>
              <span className="tabular-nums rounded-lg bg-white px-2 py-0.5 text-xs font-black text-[#0b0d12]">
                {t('cardsLeft', { count: p.cardCount })}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-6 space-y-2.5">
          {isHost ? (
            <>
              <button
                type="button"
                onClick={onRematch}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-white bg-gradient-to-r from-[#ffbe3d] to-[#f97316] py-3 font-display text-base font-black text-[#0b0d12] shadow-lg transition-transform hover:scale-[1.02]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{t('rematchBtn')}</span>
              </button>
              <button
                type="button"
                onClick={onBackLobby}
                className="w-full rounded-xl border border-white/25 bg-white/10 py-2.5 text-sm font-bold text-white hover:border-[#ffbe3d]"
              >
                {t('backLobbyBtn')}
              </button>
            </>
          ) : (
            <div className="rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm text-slate-300">
              {t('waitingHost')}
            </div>
          )}

          <button
            type="button"
            onClick={onLeave}
            className="w-full rounded-xl py-2 text-sm text-slate-300 hover:text-white"
          >
            {t('leaveRoom')}
          </button>
        </div>
      </div>
    </div>
  );
}
