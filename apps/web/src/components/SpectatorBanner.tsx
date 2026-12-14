import { Eye, Lock, Megaphone, Sparkles } from 'lucide-react';
import type { SanitizedPlayerSeat } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';

interface SpectatorBannerProps {
  wantsToJoinNext: boolean;
  players: SanitizedPlayerSeat[];
  cheeredPlayerId: string | null;
  myPredictedWinnerId?: string | null;
  predictionsLocked?: boolean;
  onToggleQueue: (wants: boolean) => void;
  onCheerPlayer: (targetPlayerId: string | null) => void;
  onPredictWinner?: (targetPlayerId: string) => void;
}

export function SpectatorBanner({
  wantsToJoinNext,
  players,
  cheeredPlayerId,
  myPredictedWinnerId = null,
  predictionsLocked = false,
  onToggleQueue,
  onCheerPlayer,
  onPredictWinner,
}: SpectatorBannerProps) {
  const { t } = useI18n();
  const activePlayers = players.filter((p) => !p.eliminated);
  const predictedPlayer = myPredictedWinnerId
    ? players.find((p) => p.id === myPredictedWinnerId)
    : null;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-2 rounded-2xl border-2 border-white/40 bg-[#10131e]/90 px-4 py-2.5 text-sm shadow-xl backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-white">
          <Eye className="h-4 w-4 text-[#28d4f0]" />
          <span>{t('spectatorBanner')}</span>
        </div>
        <button
          type="button"
          onClick={() => onToggleQueue(!wantsToJoinNext)}
          className={`rounded-xl px-3.5 py-1.5 font-display text-xs font-bold transition-colors ${
            wantsToJoinNext
              ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
              : 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
          }`}
        >
          {wantsToJoinNext ? t('queuedJoinBtn') : t('queueJoinBtn')}
        </button>
      </div>

      {/* Live Spectator Cheer Strip */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2 text-xs">
        <span className="flex items-center gap-1 font-bold text-[#ffbe3d]">
          <Megaphone className="h-3.5 w-3.5" />
          <span>{t('cheerLabel')}</span>
        </span>
        {activePlayers.map((p) => {
          const isCheered = cheeredPlayerId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onCheerPlayer(isCheered ? null : p.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                isCheered
                  ? 'bg-[#ffbe3d] text-[#0b0d12] shadow'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              {p.displayName}
            </button>
          );
        })}
      </div>

      {/* Spectator Winner Prediction (+30 XP) */}
      {onPredictWinner && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2 text-xs">
          <span className="flex items-center gap-1 font-bold text-[#28d4f0]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t('spectatorPredictTitle')}</span>
          </span>
          {predictedPlayer ? (
            <span className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-200">
              ✅ {t('spectatorPredictedFor', { name: predictedPlayer.displayName })}
            </span>
          ) : predictionsLocked ? (
            <span className="flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-200">
              <Lock className="h-3 w-3" />
              <span>{t('spectatorPredictLocked')}</span>
            </span>
          ) : (
            activePlayers.map((p) => (
              <button
                key={`pred_${p.id}`}
                type="button"
                onClick={() => onPredictWinner(p.id)}
                className="rounded-lg border border-[#28d4f0]/40 bg-[#28d4f0]/15 px-2.5 py-1 text-xs font-bold text-[#28d4f0] transition-colors hover:bg-[#28d4f0] hover:text-[#0b0d12]"
              >
                {p.displayName}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
