import React, { createContext, useContext, useState } from 'react';

export type ArenaTheme = 'neon' | 'emerald' | 'midnight' | 'velvet';

const THEME_KEY = 'uno_arena_theme';
const COLORBLIND_KEY = 'uno_colorblind_mode';
const TAP_CONFIRM_KEY = 'uno_tap_to_confirm';
const WAKE_LOCK_KEY = 'uno_wake_lock';
const TURN_NOTIF_KEY = 'uno_turn_notifications';

function readStoredTheme(): ArenaTheme {
  if (typeof window === 'undefined') return 'neon';
  const raw = localStorage.getItem(THEME_KEY);
  if (raw === 'emerald' || raw === 'midnight' || raw === 'neon' || raw === 'velvet') return raw;
  return 'neon';
}

function readDefaultTapConfirm(): boolean {
  if (typeof window === 'undefined') return false;
  const stored = localStorage.getItem(TAP_CONFIRM_KEY);
  if (stored === 'true' || stored === 'false') return stored === 'true';
  return Boolean(window.matchMedia?.('(pointer: coarse)').matches);
}

function readStoredBool(key: string, fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback;
  const stored = localStorage.getItem(key);
  if (stored === 'true') return true;
  if (stored === 'false') return false;
  return fallback;
}

interface PreferencesContextValue {
  arenaTheme: ArenaTheme;
  setArenaTheme: (theme: ArenaTheme) => void;
  colorblindMode: boolean;
  setColorblindMode: (on: boolean) => void;
  tapToConfirm: boolean;
  setTapToConfirm: (on: boolean) => void;
  wakeLockEnabled: boolean;
  setWakeLockEnabled: (on: boolean) => void;
  turnNotifications: boolean;
  setTurnNotifications: (on: boolean) => void;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  arenaTheme: 'neon',
  setArenaTheme: () => undefined,
  colorblindMode: false,
  setColorblindMode: () => undefined,
  tapToConfirm: false,
  setTapToConfirm: () => undefined,
  wakeLockEnabled: true,
  setWakeLockEnabled: () => undefined,
  turnNotifications: false,
  setTurnNotifications: () => undefined,
});

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [arenaTheme, setArenaThemeState] = useState<ArenaTheme>(readStoredTheme);
  const [colorblindMode, setColorblindState] = useState<boolean>(
    () => readStoredBool(COLORBLIND_KEY, false),
  );
  const [tapToConfirm, setTapToConfirmState] = useState<boolean>(readDefaultTapConfirm);
  const [wakeLockEnabled, setWakeLockEnabledState] = useState<boolean>(
    () => readStoredBool(WAKE_LOCK_KEY, true),
  );
  const [turnNotifications, setTurnNotificationsState] = useState<boolean>(
    () => readStoredBool(TURN_NOTIF_KEY, false),
  );

  const setArenaTheme = (theme: ArenaTheme) => {
    setArenaThemeState(theme);
    localStorage.setItem(THEME_KEY, theme);
  };

  const setColorblindMode = (on: boolean) => {
    setColorblindState(on);
    localStorage.setItem(COLORBLIND_KEY, String(on));
  };

  const setTapToConfirm = (on: boolean) => {
    setTapToConfirmState(on);
    localStorage.setItem(TAP_CONFIRM_KEY, String(on));
  };

  const setWakeLockEnabled = (on: boolean) => {
    setWakeLockEnabledState(on);
    localStorage.setItem(WAKE_LOCK_KEY, String(on));
  };

  const setTurnNotifications = (on: boolean) => {
    setTurnNotificationsState(on);
    localStorage.setItem(TURN_NOTIF_KEY, String(on));
  };

  return (
    <PreferencesContext.Provider
      value={{
        arenaTheme,
        setArenaTheme,
        colorblindMode,
        setColorblindMode,
        tapToConfirm,
        setTapToConfirm,
        wakeLockEnabled,
        setWakeLockEnabled,
        turnNotifications,
        setTurnNotifications,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  return useContext(PreferencesContext);
}
