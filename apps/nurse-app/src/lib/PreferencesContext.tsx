import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { loadLargeFontPreference, saveLargeFontPreference } from './storage';

export interface PreferencesContextValue {
  largeFont: boolean;
  setLargeFont: (next: boolean) => void;
  fontScale: number;
  scaleFont: (base: number) => number;
}

const DEFAULT_VALUE: PreferencesContextValue = {
  largeFont: false,
  setLargeFont: () => undefined,
  fontScale: 1,
  scaleFont: (base: number) => base,
};

const PreferencesContext = createContext<PreferencesContextValue>(DEFAULT_VALUE);

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [largeFont, setLargeFontState] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadLargeFontPreference().then((enabled) => {
      if (alive) setLargeFontState(enabled);
    });
    return () => {
      alive = false;
    };
  }, []);

  const setLargeFont = useCallback((next: boolean) => {
    setLargeFontState(next);
    void saveLargeFontPreference(next);
  }, []);

  const value = useMemo<PreferencesContextValue>(() => {
    const fontScale = largeFont ? 1.15 : 1;
    return {
      largeFont,
      setLargeFont,
      fontScale,
      scaleFont: (base: number) => Math.round(base * fontScale),
    };
  }, [largeFont, setLargeFont]);

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
};

export function usePreferences(): PreferencesContextValue {
  return useContext(PreferencesContext);
}
