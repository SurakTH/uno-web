import { useEffect, useState } from 'react';
import {
  Bell,
  Bot,
  Check,
  Crown,
  Eye,
  Gamepad2,
  Globe,
  Hand,
  HelpCircle,
  Link2,
  LogOut,
  Maximize2,
  Minimize2,
  Music,
  Palette,
  Pause,
  Play,
  QrCode,
  Settings,
  Share2,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/index.tsx';
import { usePreferences, type ArenaTheme } from '../lib/preferences.tsx';
import { canNativeShare, shareRoomInvite } from '../lib/share.ts';
import { soundEngine, type BgmStyle } from '../lib/sound.ts';

export interface InGameSettingsContext {
  roomCode: string;
  roomName: string;
  inviteUrl: string;
  copiedInvite: boolean;
  isHost: boolean;
  isSpectator: boolean;
  gamePaused: boolean;
  gameFinished: boolean;
  allowAutoPlay: boolean;
  autoPlayEnabled: boolean;
  canFullscreen: boolean;
  isFullscreen: boolean;
  wakeLockSupported: boolean;
  wakeLockEnabled: boolean;
  onCopyInvite: () => void;
  onOpenQr: () => void;
  onTogglePause: () => void;
  onOpenHostMenu: () => void;
  onOpenRules: () => void;
  onToggleAutoPlay: () => void;
  onToggleFullscreen: () => void;
  onToggleWakeLock: () => void;
  onLeaveRoom: () => void;
}

interface SettingsButtonProps {
  muted: boolean;
  onClick: () => void;
  className?: string;
}

export function SettingsButton({ muted, onClick, className = '' }: SettingsButtonProps) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      title={t('settingsTitle')}
      aria-label={t('settingsTitle')}
      className={`relative flex h-9 w-9 items-center justify-center rounded-xl border border-white/25 bg-[#10131e]/85 text-white shadow-lg backdrop-blur-md transition-colors hover:border-[#ffbe3d] ${className}`}
    >
      <Settings className="h-4 w-4 text-[#ffbe3d]" />
      {muted && (
        <span
          className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-[#10131e] bg-red-500"
          aria-hidden="true"
        />
      )}
    </button>
  );
}

interface SettingsModalProps {
  open: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onClose: () => void;
  inGame?: InGameSettingsContext;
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
  { id: 'velvet', labelKey: 'themeVelvet', dot: 'bg-gradient-to-br from-[#b91c1c] to-[#09080f]' },
];

export function SettingsModal({ open, muted, onToggleMute, onClose, inGame }: SettingsModalProps) {
  const { lang, setLang, t } = useI18n();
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

  const [tab, setTab] = useState<'game' | 'audio' | 'display'>(inGame ? 'game' : 'audio');
  const [sfxVol, setSfxVol] = useState(() => Math.round(soundEngine.getSfxVolume() * 100));
  const [bgmVol, setBgmVol] = useState(() => Math.round(soundEngine.getBgmVolume() * 100));
  const [bgmOn, setBgmOn] = useState(() => soundEngine.isBgmEnabled());
  const [bgmStyle, setBgmStyle] = useState<BgmStyle>(() => soundEngine.getBgmStyle());

  useEffect(() => {
    if (open) {
      setTab(inGame ? 'game' : 'audio');
      setSfxVol(Math.round(soundEngine.getSfxVolume() * 100));
      setBgmVol(Math.round(soundEngine.getBgmVolume() * 100));
      setBgmOn(soundEngine.isBgmEnabled());
      setBgmStyle(soundEngine.getBgmStyle());
    }
  }, [open, Boolean(inGame)]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleToggleTurnNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    if (!turnNotifications && Notification.permission === 'default') {
      const perm = await Notification.requestPermission().catch(() => 'denied');
      if (perm !== 'granted') return;
    }
    if (!turnNotifications && Notification.permission === 'denied') return;
    setTurnNotifications(!turnNotifications);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t-2 border-x-2 border-white/25 bg-[#10131e]/96 shadow-2xl backdrop-blur-xl sm:max-w-md sm:rounded-3xl sm:border-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/25 sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/12 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-[#ffbe3d]" />
            <h2 className="font-display text-lg font-black text-white">{t('settingsTitle')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeBtn')}
            className="rounded-xl p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Segmented Tab Bar */}
        <div className="px-4 pt-3">
          <div
            className={`grid gap-1 rounded-2xl border border-white/15 bg-black/45 p-1 text-xs font-bold ${
              inGame ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            {inGame && (
              <button
                type="button"
                onClick={() => setTab('game')}
                className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl px-2 transition-colors ${
                  tab === 'game'
                    ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t('settingsTabGame')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('audio')}
              className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl px-2 transition-colors ${
                tab === 'audio'
                  ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{t('settingsTabAudio')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('display')}
              className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl px-2 transition-colors ${
                tab === 'display'
                  ? 'bg-gradient-to-r from-[#28d4f0] to-[#0284c7] text-[#0b0d12]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Palette className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t('settingsTabDisplay')}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 touch-pan-y overscroll-contain space-y-3 overflow-y-auto px-4 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-5">
          {tab === 'game' && inGame && (
            <div className="space-y-3">
              {/* Invite Section */}
              <div className="rounded-2xl border border-white/12 bg-white/5 p-3">
                <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-slate-300">
                  <span>{t('settingsInviteSection')}</span>
                  <span className="tabular-nums text-[#ffbe3d]">#{inGame.roomCode}</span>
                </div>
                <div className={`grid gap-2 ${canNativeShare() ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  <button
                    type="button"
                    onClick={inGame.onCopyInvite}
                    className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-black/40 px-2 text-xs font-bold text-white hover:border-[#ffbe3d]"
                  >
                    {inGame.copiedInvite ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Link2 className="h-4 w-4" />
                    )}
                    <span className="truncate">
                      {inGame.copiedInvite ? t('copied') : t('copyLink')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      inGame.onOpenQr();
                    }}
                    className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#28d4f0]/40 bg-[#28d4f0]/15 px-2 text-xs font-bold text-[#28d4f0]"
                  >
                    <QrCode className="h-4 w-4" />
                    <span>{t('qrBtn')}</span>
                  </button>
                  {canNativeShare() && (
                    <button
                      type="button"
                      onClick={() => {
                        void shareRoomInvite({
                          roomName: inGame.roomName,
                          roomCode: inGame.roomCode,
                          inviteUrl: inGame.inviteUrl,
                          lang,
                        });
                      }}
                      className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#ffbe3d]/40 bg-[#ffbe3d]/15 px-2 text-xs font-bold text-[#ffbe3d]"
                    >
                      <Share2 className="h-4 w-4" />
                      <span>{t('shareBtn')}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Host Controls */}
              {inGame.isHost && !inGame.gameFinished && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      inGame.onTogglePause();
                    }}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border text-xs font-bold ${
                      inGame.gamePaused
                        ? 'border-[#ffbe3d] bg-[#ffbe3d] text-[#0b0d12]'
                        : 'border-white/20 bg-white/5 text-white hover:border-[#ffbe3d]'
                    }`}
                  >
                    {inGame.gamePaused ? (
                      <Play className="h-4 w-4 fill-current" />
                    ) : (
                      <Pause className="h-4 w-4" />
                    )}
                    <span>{inGame.gamePaused ? t('resumeGameBtn') : t('pauseGameBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      inGame.onOpenHostMenu();
                    }}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-[#ffbe3d]/50 bg-[#ffbe3d]/15 text-xs font-bold text-[#ffbe3d] hover:bg-[#ffbe3d]/25"
                  >
                    <Crown className="h-4 w-4" />
                    <span>{t('hostMenuTitle')}</span>
                  </button>
                </div>
              )}

              {/* Rules & Auto-Play */}
              <div
                className={`grid gap-2 ${
                  inGame.allowAutoPlay && !inGame.isSpectator ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    inGame.onOpenRules();
                  }}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-white/20 bg-white/5 text-xs font-bold text-white hover:border-[#28d4f0]"
                >
                  <HelpCircle className="h-4 w-4 text-[#28d4f0]" />
                  <span>{t('rulesSheetTitle')}</span>
                </button>
                {inGame.allowAutoPlay && !inGame.isSpectator && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      inGame.onToggleAutoPlay();
                    }}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border text-xs font-bold ${
                      inGame.autoPlayEnabled
                        ? 'border-[#ffbe3d] bg-[#ffbe3d] text-[#0b0d12]'
                        : 'border-white/20 bg-white/5 text-white hover:border-[#ffbe3d]'
                    }`}
                  >
                    <Bot className="h-4 w-4" />
                    <span>{t('autoPlayBtn')}</span>
                  </button>
                )}
              </div>

              {/* Screen Controls (Fullscreen & Wake Lock) */}
              {(inGame.canFullscreen || inGame.wakeLockSupported) && (
                <div className="space-y-1.5 rounded-2xl border border-white/12 bg-white/5 p-3">
                  <div className="mb-1 text-[11px] font-bold text-slate-400">
                    {t('settingsControlsSection')}
                  </div>
                  {inGame.canFullscreen && (
                    <button
                      type="button"
                      onClick={inGame.onToggleFullscreen}
                      className="flex w-full items-center justify-between py-1 text-xs font-bold text-white"
                    >
                      <span className="flex items-center gap-2">
                        {inGame.isFullscreen ? (
                          <Minimize2 className="h-4 w-4 text-[#28d4f0]" />
                        ) : (
                          <Maximize2 className="h-4 w-4 text-[#28d4f0]" />
                        )}
                        <span>
                          {inGame.isFullscreen ? t('exitFullscreenLabel') : t('fullscreenLabel')}
                        </span>
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-black ${
                          inGame.isFullscreen
                            ? 'bg-[#28d4f0] text-[#0b0d12]'
                            : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {inGame.isFullscreen ? t('ruleOn') : t('ruleOff')}
                      </span>
                    </button>
                  )}
                  {inGame.wakeLockSupported && (
                    <button
                      type="button"
                      onClick={inGame.onToggleWakeLock}
                      className={`flex w-full items-center justify-between text-xs font-bold text-white ${
                        inGame.canFullscreen ? 'border-t border-white/10 pt-2' : 'py-1'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Smartphone className="h-4 w-4 text-emerald-400" />
                        <span>{t('wakeLockLabel')}</span>
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-black ${
                          inGame.wakeLockEnabled
                            ? 'bg-emerald-400 text-[#0b0d12]'
                            : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {inGame.wakeLockEnabled ? t('ruleOn') : t('ruleOff')}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* Leave Room */}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  inGame.onLeaveRoom();
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-red-400/50 bg-red-600/20 text-sm font-bold text-red-200 hover:bg-red-600/30"
              >
                <LogOut className="h-4 w-4" />
                <span>{t('leaveRoom')}</span>
              </button>
            </div>
          )}

          {tab === 'audio' && (
            <div className="space-y-3">
              {/* Master Mute */}
              <div className="flex items-center justify-between rounded-2xl border border-white/12 bg-white/5 px-4 py-3">
                <span className="flex items-center gap-2 text-sm font-bold text-white">
                  {muted ? (
                    <VolumeX className="h-4 w-4 text-red-400" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-emerald-400" />
                  )}
                  <span>{t('settingsMasterSound')}</span>
                </span>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className={`rounded-xl px-3 py-1 text-xs font-black ${
                    muted ? 'bg-red-500/25 text-red-200' : 'bg-emerald-500/25 text-emerald-200'
                  }`}
                >
                  {muted ? t('soundOff') : t('soundOn')}
                </button>
              </div>

              {/* SFX Volume */}
              <div className="rounded-2xl border border-white/12 bg-white/5 p-3.5">
                <div className="mb-1.5 flex justify-between text-xs font-semibold text-slate-200">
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

              {/* BGM Controls */}
              <div className="rounded-2xl border border-white/12 bg-white/5 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <Music className="h-4 w-4 text-[#28d4f0]" />
                    <span>{t('bgmLabel')}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !bgmOn;
                      setBgmOn(next);
                      soundEngine.setBgmEnabled(next);
                    }}
                    className={`rounded-lg px-2.5 py-0.5 text-[11px] font-black ${
                      bgmOn ? 'bg-[#28d4f0] text-[#0b0d12]' : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {bgmOn ? t('ruleOn') : t('ruleOff')}
                  </button>
                </div>
                <div className="mb-1 flex justify-between text-[11px] text-slate-400">
                  <span>{t('bgmVolume')}</span>
                  <span className="tabular-nums font-bold text-[#28d4f0]">{bgmVol}%</span>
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
                <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                  {BGM_STYLES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setBgmStyle(s.id);
                        soundEngine.setBgmStyle(s.id);
                      }}
                      className={`rounded-xl py-1.5 text-xs font-bold transition-colors ${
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
            </div>
          )}

          {tab === 'display' && (
            <div className="space-y-3">
              {/* Language Switcher */}
              <div className="flex items-center justify-between rounded-2xl border border-white/12 bg-white/5 px-4 py-3">
                <span className="flex items-center gap-2 text-xs font-bold text-white">
                  <Globe className="h-4 w-4 text-[#28d4f0]" />
                  <span>{t('settingsLanguageLabel')}</span>
                </span>
                <div className="flex rounded-xl border border-white/15 bg-black/45 p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setLang('th')}
                    className={`rounded-lg px-3 py-1 transition-colors ${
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
                    className={`rounded-lg px-3 py-1 transition-colors ${
                      lang === 'en'
                        ? 'bg-gradient-to-r from-[#ffbe3d] to-[#f97316] text-[#0b0d12]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {t('langEn')}
                  </button>
                </div>
              </div>

              {/* Arena Theme */}
              <div className="rounded-2xl border border-white/12 bg-white/5 p-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-white">
                  <Palette className="h-4 w-4 text-[#ffbe3d]" />
                  <span>{t('arenaThemeLabel')}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ARENA_THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setArenaTheme(th.id)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition-colors ${
                        arenaTheme === th.id
                          ? 'border border-[#ffbe3d] bg-[#ffbe3d]/20 text-white'
                          : 'border border-transparent bg-white/10 text-slate-300 hover:bg-white/15'
                      }`}
                    >
                      <span className={`h-3 w-3 shrink-0 rounded-full ${th.dot}`} />
                      <span className="truncate">{t(th.labelKey)}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Accessibility & Gameplay Toggles */}
              <div className="space-y-1.5 rounded-2xl border border-white/12 bg-white/5 p-3.5">
                <button
                  type="button"
                  onClick={() => setColorblindMode(!colorblindMode)}
                  className="flex w-full items-center justify-between py-1 text-xs font-bold text-white"
                >
                  <span className="flex items-center gap-2">
                    <Eye className="h-4 w-4 text-emerald-400" />
                    <span>{t('colorblindLabel')}</span>
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-black ${
                      colorblindMode
                        ? 'bg-emerald-400 text-[#0b0d12]'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {colorblindMode ? t('ruleOn') : t('ruleOff')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTapToConfirm(!tapToConfirm)}
                  className="flex w-full items-center justify-between border-t border-white/10 pt-2 text-xs font-bold text-white"
                >
                  <span className="flex items-center gap-2">
                    <Hand className="h-4 w-4 text-[#ffbe3d]" />
                    <span>{t('tapConfirmLabel')}</span>
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-black ${
                      tapToConfirm ? 'bg-[#ffbe3d] text-[#0b0d12]' : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {tapToConfirm ? t('ruleOn') : t('ruleOff')}
                  </span>
                </button>

                {typeof Notification !== 'undefined' && (
                  <button
                    type="button"
                    onClick={() => void handleToggleTurnNotifications()}
                    className="flex w-full items-center justify-between border-t border-white/10 pt-2 text-xs font-bold text-white"
                  >
                    <span className="flex items-center gap-2">
                      <Bell className="h-4 w-4 text-[#28d4f0]" />
                      <span>{t('turnNotifLabel')}</span>
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-black ${
                        turnNotifications
                          ? 'bg-[#28d4f0] text-[#0b0d12]'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {turnNotifications ? t('ruleOn') : t('ruleOff')}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
