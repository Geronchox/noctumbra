import React, { createContext, useContext, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { DARK_THEME, LIGHT_THEME, Theme } from '../lib/theme';

type ThemeKey = 'dark' | 'light';

interface ThemeContextType {
  theme: Theme;
  themeKey: ThemeKey;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: DARK_THEME,
  themeKey: 'dark',
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeKey, setThemeKey] = useState<ThemeKey>('dark');

  useEffect(() => {
    SecureStore.getItemAsync('umbra_theme').then((val) => {
      if (val === 'light' || val === 'dark') setThemeKey(val);
    });
  }, []);

  const toggleTheme = async () => {
    const next: ThemeKey = themeKey === 'dark' ? 'light' : 'dark';
    setThemeKey(next);
    await SecureStore.setItemAsync('umbra_theme', next);
  };

  const theme = themeKey === 'dark' ? DARK_THEME : LIGHT_THEME;

  return (
    <ThemeContext.Provider value={{ theme, themeKey, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
