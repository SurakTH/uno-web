import { Eye } from 'lucide-react';
import { useI18n } from '../i18n/index.tsx';

interface SpectatorBannerProps {
  wantsToJoinNext: boolean;
  onToggleQueue: (wants: boolean) => void;
}

export function SpectatorBanner({ wantsToJoinNext, onToggleQueue }: SpectatorBannerProps) {
  const { t } = useI18n();

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-white/40 bg-[#10131e]/90 px-4 py-2 text-sm shadow-xl backdrop-blur-md">
      <div className="flex items-center gap-2 font-semibold text-white">
        <Eye className="h-4 w-4 text-[#28d4f0]" />
        <span>{t('spectatorBanner')}</span>
      </div>
      <button
        type="button"
        onClick={() => onToggleQueue(!wantsToJoinNext)}
        className={`rounded-xl px-3.5 py-1.5 font-display font-bold transition-colors ${
          wantsToJoinNext
            ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
            : 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
        }`}
      >
        {wantsToJoinNext ? t('queuedJoinBtn') : t('queueJoinBtn')}
      </button>
    </div>
  );
}
