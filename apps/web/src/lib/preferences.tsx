import React, { createContext, useContext, useState } from 'react';

export type ArenaTheme = 'neon' | 'emerald' | 'midnight';

const THEME_KEY = 'uno_arena_theme';
const COLORBLIND_KEY = 'uno_colorblind_mode';

function readStoredTheme(): ArenaTheme {
  if (typeof window === 'undefined') return 'neon';
  const raw = localStorage.getItem(THEME_KEY);
  if (raw === 'emerald' || raw === 'midnight' || raw === 'neon') return raw;
  return 'neon';
}

interface PreferencesContextValue {
  arenaTheme: ArenaTheme;
  setArenaTheme: (theme: ArenaTheme) => void;
  colorblindMode: boolean;
  setColorblindMode: (on: boolean) => void;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  arenaTheme: 'neon',
  setArenaTheme: () => undefined,
  colorblindMode: false,
  setColorblindMode: () => undefined,
});

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [arenaTheme, setArenaThemeState] = useState<ArenaTheme>(readStoredTheme);
  const [colorblindMode, setColorblindState] = useState<boolean>(
    () => typeof window !== 'undefined' && localStorage.getItem(COLORBLIND_KEY) === 'true',
  );

  const setArenaTheme = (theme: ArenaTheme) => {
    setArenaThemeState(theme);
    localStorage.setItem(THEME_KEY, theme);
  };

  const setColorblindMode = (on: boolean) => {
    setColorblindState(on);
    localStorage.setItem(COLORBLIND_KEY, String(on));
  };

  return (
    <PreferencesContext.Provider
      value={{ arenaTheme, setArenaTheme, colorblindMode, setColorblindMode }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  return useContext(PreferencesContext);
}
