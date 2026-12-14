import { useEffect, useRef, useState } from 'react';
import { Bell, Eye, Hand, Music, Palette, Volume2, VolumeX } from 'lucide-react';
import { useI18n } from '../i18n/index.tsx';
import { usePreferences, type ArenaTheme } from '../lib/preferences.tsx';
import { soundEngine, type BgmStyle } from '../lib/sound.ts';

interface AudioPopoverProps {
  muted: boolean;
  onToggleMute: () => void;
}

const BGM_STYLES: Array<{ id: BgmStyle; labelKey: string }> = [
  { id: 'lofi', labelKey: 'bgmStyleLofi' },
  { id: 'arcade', labelKey: 'bgmStyleArcade' },
  { id: 'lounge', labelKey: 'bgmStyleLounge' },
];

const ARENA_THEMES: Array<{ id: ArenaTheme; labelKey: string; dot: string }> = [
  { id: 'neon', labelKey: 'themeNeon', dot: 'bg-gradient-to-br from-[#ff3b30] to-[#ffbe3d]' },
  { id: 'emerald', labelKey: 'themeEmerald', dot: 'bg-gradient-to-br from-[#22c55e] to-[#065f46]' },
  { id: 'midnight', labelKey: 'themeMidnight', dot: 'bg-gradient-to-br from-[#1e293b] to-[#020617]' },
];

export function AudioPopover({ muted, onToggleMute }: AudioPopoverProps) {
  const { t } = useI18n();
  const {
    arenaTheme,
    setArenaTheme,
    colorblindMode,
    setColorblindMode,
    tapToConfirm,
    setTapToConfirm,
    turnNotifications,
    setTurnNotifications,
  } = usePreferences();
  const [open, setOpen] = useState(false);
  const [sfxVol, setSfxVol] = useState(() => Math.round(soundEngine.getSfxVolume() * 100));
  const [bgmVol, setBgmVol] = useState(() => Math.round(soundEngine.getBgmVolume() * 100));
  const [bgmOn, setBgmOn] = useState(() => soundEngine.isBgmEnabled());
  const [bgmStyle, setBgmStyle] = useState<BgmStyle>(() => soundEngine.getBgmStyle());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown, { passive: true });
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={muted ? t('soundOff') : t('soundOn')}
        aria-label={muted ? t('soundOff') : t('soundOn')}
        className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/25 bg-[#10131e]/80 text-white shadow-lg backdrop-blur-md transition-colors hover:border-[#ffbe3d]"
      >
        {muted ? (
          <VolumeX className="h-4 w-4 text-slate-400" />
        ) : (
          <Volume2 className="h-4 w-4 text-[#ffbe3d]" />
        )}
      </button>

      {open && (
        <div className="fixed top-14 left-1/2 z-50 w-[min(18rem,calc(100vw-24px))] -translate-x-1/2 rounded-2xl border-2 border-white/30 bg-[#10131e]/95 p-4 text-sm shadow-2xl backdrop-blur-xl sm:absolute sm:top-11 sm:right-0 sm:left-auto sm:w-72 sm:translate-x-0">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-display font-bold text-white">{t('audioMixerTitle')}</span>
            <button
              type="button"
              onClick={onToggleMute}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                muted ? 'bg-red-500/25 text-red-200' : 'bg-emerald-500/25 text-emerald-200'
              }`}
            >
              {muted ? t('soundOff') : t('soundOn')}
            </button>
          </div>

          <div className="space-y-3">
            {/* SFX Volume */}
            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-300">
                <span>{t('sfxVolume')}</span>
                <span className="tabular-nums font-bold text-[#ffbe3d]">{sfxVol}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={sfxVol}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSfxVol(val);
                  soundEngine.setSfxVolume(val / 100);
                }}
                className="w-full accent-[#ffbe3d]"
              />
            </div>

            {/* BGM Toggle + Volume + 3 Styles */}
            <div className="border-t border-white/10 pt-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Music className="h-3.5 w-3.5 text-[#28d4f0]" />
                  <span>{t('bgmLabel')}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = !bgmOn;
                    setBgmOn(next);
                    soundEngine.setBgmEnabled(next);
                  }}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-black ${
                    bgmOn ? 'bg-[#28d4f0] text-[#0b0d12]' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {bgmOn ? t('ruleOn') : t('ruleOff')}
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                disabled={!bgmOn}
                value={bgmVol}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setBgmVol(val);
                  soundEngine.setBgmVolume(val / 100);
                }}
                className="w-full accent-[#28d4f0] disabled:opacity-40"
              />
              <div className="mt-2 grid grid-cols-3 gap-1">
                {BGM_STYLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setBgmStyle(s.id);
                      soundEngine.setBgmStyle(s.id);
                    }}
                    className={`rounded-lg py-1 text-[11px] font-bold transition-colors ${
                      bgmStyle === s.id
                        ? 'bg-[#28d4f0] text-[#0b0d12]'
                        : 'bg-white/10 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    {t(s.labelKey)}
                  </button>
                ))}
              </div>
            </div>

            {/* Arena Theme */}
            <div className="border-t border-white/10 pt-2.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Palette className="h-3.5 w-3.5 text-[#ffbe3d]" />
                <span>{t('arenaThemeLabel')}</span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {ARENA_THEMES.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setArenaTheme(th.id)}
                    className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[11px] font-bold transition-colors ${
                      arenaTheme === th.id
                        ? 'border border-[#ffbe3d] bg-[#ffbe3d]/20 text-white'
                        : 'border border-transparent bg-white/10 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${th.dot}`} />
                    <span>{t(th.labelKey)}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Colorblind High-Contrast Mode */}
            <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Eye className="h-3.5 w-3.5 text-emerald-400" />
                <span>{t('colorblindLabel')}</span>
              </span>
              <button
                type="button"
                onClick={() => setColorblindMode(!colorblindMode)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-black ${
                  colorblindMode ? 'bg-emerald-400 text-[#0b0d12]' : 'bg-white/10 text-slate-300'
                }`}
              >
                {colorblindMode ? t('ruleOn') : t('ruleOff')}
              </button>
            </div>

            {/* 2-Tap Play Confirm */}
            <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Hand className="h-3.5 w-3.5 text-[#ffbe3d]" />
                <span>{t('tapConfirmLabel')}</span>
              </span>
              <button
                type="button"
                onClick={() => setTapToConfirm(!tapToConfirm)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-black ${
                  tapToConfirm ? 'bg-[#ffbe3d] text-[#0b0d12]' : 'bg-white/10 text-slate-300'
                }`}
              >
                {tapToConfirm ? t('ruleOn') : t('ruleOff')}
              </button>
            </div>

            {/* Browser Turn Notifications */}
            {typeof Notification !== 'undefined' && (
              <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Bell className="h-3.5 w-3.5 text-[#28d4f0]" />
                  <span>{t('turnNotifLabel')}</span>
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    if (!turnNotifications && Notification.permission === 'default') {
                      const perm = await Notification.requestPermission().catch(() => 'denied');
                      if (perm !== 'granted') return;
                    }
                    if (!turnNotifications && Notification.permission === 'denied') return;
                    setTurnNotifications(!turnNotifications);
                  }}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-black ${
                    turnNotifications ? 'bg-[#28d4f0] text-[#0b0d12]' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {turnNotifications ? t('ruleOn') : t('ruleOff')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
