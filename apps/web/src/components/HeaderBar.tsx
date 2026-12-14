import { useState } from 'react';
import { LogIn, Shield, User } from 'lucide-react';
import type { AuthUser } from '@uno/shared';
import { useI18n } from '../i18n/index.tsx';
import { AvatarPortrait } from './AvatarPortrait.tsx';
import { SettingsButton, SettingsModal } from './SettingsModal.tsx';

interface HeaderBarProps {
  user: AuthUser | null;
  muted: boolean;
  withSafeTop?: boolean;
  onToggleMute: () => void;
  onOpenAuth: () => void;
  onOpenAdmin?: () => void;
  onGoHome?: () => void;
}

export function HeaderBar({
  user,
  muted,
  withSafeTop = true,
  onToggleMute,
  onOpenAuth,
  onOpenAdmin,
  onGoHome,
}: HeaderBarProps) {
  const { t } = useI18n();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <>
      <header
        className={`sticky top-0 z-30 border-b border-white/[0.08] bg-[#0c0e17]/84 backdrop-blur-2xl ${
          withSafeTop ? 'safe-top' : ''
        }`}
      >
        <div className="safe-x mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-4">
          <button
            type="button"
            onClick={onGoHome}
            className="flex min-w-0 items-center gap-2.5 text-left transition-opacity hover:opacity-90"
          >
            <div className="flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff3b30] to-[#b91c1c] font-display text-[11px] font-black text-[#ffd426] shadow-[0_6px_16px_rgba(220,38,38,0.45),inset_0_1px_0_rgba(255,255,255,0.35)] sm:h-9 sm:w-9 sm:text-xs">
              UNO
            </div>
            <span className="truncate font-display text-base font-black tracking-tight text-white sm:text-lg">
              {t('brand')}
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {user?.isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                title={t('adminPanelBtn')}
                aria-label={t('adminPanelBtn')}
                className="flex h-9 items-center gap-1 rounded-xl border border-[#ffbe3d]/60 bg-[#ffbe3d]/15 px-2.5 text-xs font-black text-[#ffbe3d] transition-colors hover:bg-[#ffbe3d]/25"
              >
                <Shield className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('adminPanelBtn')}</span>
              </button>
            )}

            <SettingsButton muted={muted} onClick={() => setSettingsOpen(true)} />

          {/* Profile / Auth Button */}
          <button
            type="button"
            onClick={onOpenAuth}
            className="flex h-9 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] pr-3 pl-1.5 text-sm font-bold text-white transition-colors duration-150 hover:border-white/30"
          >
            {user ? (
              <>
                <AvatarPortrait avatar={user.avatar} frame={user.avatarFrame} size="xs" />
                <span className="max-w-[78px] truncate sm:max-w-[115px]">{user.displayName}</span>
                {user.isGuest ? (
                  <span className="hidden rounded-md bg-white/15 px-1.5 py-0.5 text-xs font-semibold text-slate-200 sm:inline">
                    {t('guestBadge')}
                  </span>
                ) : (
                  <User className="hidden h-3.5 w-3.5 text-[#28d4f0] sm:inline" />
                )}
              </>
            ) : (
              <>
                <LogIn className="ml-1.5 h-4 w-4 text-[#ffbe3d]" />
                <span className="text-[#ffbe3d]">{t('signInBtnShort')}</span>
              </>
            )}
          </button>
        </div>
      </div>
      </header>

      <SettingsModal
        open={settingsOpen}
        muted={muted}
        onToggleMute={onToggleMute}
        onClose={() => setSettingsOpen(false)}
      />
    </>
  );
}
