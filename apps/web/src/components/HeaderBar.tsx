import { Volume2, VolumeX, User } from 'lucide-react';
import type { AuthUser } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { AvatarPortrait } from './AvatarPortrait.tsx';

interface HeaderBarProps {
  user: AuthUser | null;
  muted: boolean;
  onToggleMute: () => void;
  onOpenAuth: () => void;
}

export function HeaderBar({ user, muted, onToggleMute, onOpenAuth }: HeaderBarProps) {
  const { lang, setLang, t } = useI18n();

  return (
    <header className="sticky top-0 z-30 border-b border-white/20 bg-[#10131e]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 -rotate-6 items-center justify-center rounded-xl border-2 border-white bg-gradient-to-br from-[#ff3b30] to-[#b91c1c] font-display text-xs font-black text-[#ffd426] shadow-md">
            UNO
          </div>
          <span className="font-display text-lg font-black tracking-tight text-white">
            {t('brand')}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Segmented TH/EN toggle */}
          <div
            className="flex rounded-xl border border-white/20 bg-black/40 p-0.5 text-sm font-bold"
            role="group"
            aria-label="Language"
          >
            <button
              type="button"
              onClick={() => setLang('th')}
              className={`rounded-lg px-2.5 py-1 transition-colors duration-150 ${
                lang === 'th'
                  ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t('langTh')}
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`rounded-lg px-2.5 py-1 transition-colors duration-150 ${
                lang === 'en'
                  ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t('langEn')}
            </button>
          </div>

          {/* Sound Toggle */}
          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? t('soundOff') : t('soundOn')}
            aria-label={muted ? t('soundOff') : t('soundOn')}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-black/40 text-white transition-colors duration-150 hover:border-[#ffbe3d]"
          >
            {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-[#ffbe3d]" />}
          </button>

          {/* Profile / Auth Button */}
          <button
            type="button"
            onClick={onOpenAuth}
            className="flex h-9 items-center gap-2 rounded-xl border border-white/25 bg-black/45 pr-3 pl-1.5 text-sm font-bold text-white transition-colors duration-150 hover:border-[#ffbe3d]"
          >
            <AvatarPortrait avatar={user?.avatar ?? '🦊'} size="xs" />
            <span className="max-w-[110px] truncate">{user?.displayName ?? t('accountBtn')}</span>
            {user?.isGuest ? (
              <span className="hidden rounded-md bg-white/15 px-1.5 py-0.5 text-xs font-semibold text-slate-200 sm:inline">
                {t('guestBadge')}
              </span>
            ) : (
              <User className="hidden h-3.5 w-3.5 text-[#28d4f0] sm:inline" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
