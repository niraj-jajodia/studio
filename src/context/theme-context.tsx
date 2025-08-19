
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

  useEffect(() => {
    if (isMounted) {
        const selectedTheme = themes.find(t => t.name === themeName);
        if (!selectedTheme) return;

        const root = document.documentElement;

        // Apply theme palette variables
        for (const [key, value] of Object.entries(selectedTheme.light)) {
            root.style.setProperty(`--${key}`, value);
        }
        
        let styleSheet = document.getElementById('dark-theme-styles');
        if (!styleSheet) {
            styleSheet = document.createElement('style');
            styleSheet.id = 'dark-theme-styles';
            document.head.appendChild(styleSheet);
        }
        const darkStyles = Object.entries(selectedTheme.dark)
            .map(([key, value]) => `  --${key}: ${value};`)
            .join('\n');
        styleSheet.innerHTML = `.dark {\n${darkStyles}\n}`;
    }
  }, [themeName, isMounted]);

  useEffect(() => {
    if (isMounted) {
        const root = document.documentElement;
        root.classList.remove('light', 'dark');

        if (mode === 'system') {
            const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
            root.classList.add(systemTheme);
            
            const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
            const handleChange = (e: MediaQueryListEvent) => {
                root.classList.remove('light', 'dark');
                root.classList.add(e.matches ? 'dark' : 'light');
            };
            mediaQuery.addEventListener('change', handleChange);
            return () => mediaQuery.removeEventListener('change', handleChange);
        } else {
            root.classList.add(mode);
        }
    }
  }, [mode, isMounted]);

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
    // Return a basic provider to avoid flashes of unstyled content
     return (
        <ThemeContext.Provider value={{ theme: themes[0], setTheme: () => {}, mode: 'system', setMode: () => {} }}>
            {children}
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
