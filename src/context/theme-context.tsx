
"use client";

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { themes, Theme, ThemeName } from '@/lib/themes';

type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextType {
  theme: Theme | null;
  setTheme: (name: ThemeName) => void;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [themeName, setThemeName] = useState<ThemeName>('default');
  const [mode, setMode] = useState<ThemeMode>('system');
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    // On mount, get theme and mode from localStorage or default
    const storedTheme = localStorage.getItem('app-theme') as ThemeName;
    const storedMode = localStorage.getItem('app-theme-mode') as ThemeMode;

    if (storedTheme && themes.find(t => t.name === storedTheme)) {
        setThemeName(storedTheme);
    }
    if (storedMode && ['light', 'dark', 'system'].includes(storedMode)) {
        setMode(storedMode);
    }
    setIsMounted(true);
  }, []);

  const applyTheme = useCallback((selectedTheme: Theme, effectiveMode: 'light' | 'dark') => {
      const root = document.documentElement;
      const palette = selectedTheme[effectiveMode];

      for (const [key, value] of Object.entries(palette)) {
          root.style.setProperty(`--${key}-hsl`, value);
      }
      root.classList.remove('light', 'dark');
      root.classList.add(effectiveMode);
  }, []);

  useEffect(() => {
    if (isMounted) {
        const selectedTheme = themes.find(t => t.name === themeName) || themes[0];
        
        if (mode === 'system') {
            const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
            applyTheme(selectedTheme, systemTheme);
            
            const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
            const handleChange = (e: MediaQueryListEvent) => {
                applyTheme(selectedTheme, e.matches ? 'dark' : 'light');
            };
            mediaQuery.addEventListener('change', handleChange);
            return () => mediaQuery.removeEventListener('change', handleChange);
        } else {
            applyTheme(selectedTheme, mode);
        }
    }
  }, [themeName, mode, isMounted, applyTheme]);

  const handleSetTheme = useCallback((name: ThemeName) => {
    localStorage.setItem('app-theme', name);
    setThemeName(name);
  }, []);

  const handleSetMode = useCallback((newMode: ThemeMode) => {
    localStorage.setItem('app-theme-mode', newMode);
    setMode(newMode);
  }, []);
  
  const activeTheme = useMemo(() => themes.find(t => t.name === themeName) || themes[0], [themeName]);

  const value = {
    theme: activeTheme,
    setTheme: handleSetTheme,
    mode,
    setMode: handleSetMode,
  };

  if (!isMounted) {
    // Return a basic provider to avoid flashes of unstyled content, but don't render children yet
     return (
        <ThemeContext.Provider value={{ theme: themes[0], setTheme: () => {}, mode: 'system', setMode: () => {} }}>
            {null}
        </ThemeContext.Provider>
    );
  }

  return (
    <ThemeContext.Provider value={value}>
        {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (context === undefined) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
};
