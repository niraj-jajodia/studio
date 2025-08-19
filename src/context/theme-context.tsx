

"use client";

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { themes, Theme, ThemeName } from '@/lib/themes';

type Mode = 'light' | 'dark' | 'system';

interface ThemeContextType {
  theme: Theme | null;
  setTheme: (name: ThemeName) => void;
  mode: Mode;
  setMode: (mode: Mode) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [themeName, setThemeName] = useState<ThemeName | null>(null);
  const [mode, setModeState] = useState<Mode>('system');
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    // On mount, get theme palette and mode from localStorage or default
    const storedTheme = localStorage.getItem('app-theme') as ThemeName;
    const storedMode = localStorage.getItem('app-mode') as Mode;

    if (storedTheme && themes.find(t => t.name === storedTheme)) {
        setThemeName(storedTheme);
    } else {
        setThemeName('default');
    }

    if (storedMode && ['light', 'dark', 'system'].includes(storedMode)) {
        setModeState(storedMode);
    } else {
        setModeState('system');
    }

    setIsMounted(true);
  }, []);

  const applyMode = useCallback((currentMode: Mode) => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');

    if (currentMode === 'system') {
        const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        root.classList.add(systemTheme);
        return;
    }

    root.classList.add(currentMode);
  }, []);

  useEffect(() => {
    if (!isMounted) return;
    applyMode(mode);
  }, [mode, applyMode, isMounted]);

  useEffect(() => {
    if (themeName && isMounted) {
        const selectedTheme = themes.find(t => t.name === themeName);
        if (!selectedTheme) return;

        const root = document.documentElement;
        
        // Apply light theme variables
        for (const [key, value] of Object.entries(selectedTheme.light)) {
            root.style.setProperty(`--${key}`, value);
        }

        // Apply dark theme variables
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

  const handleSetTheme = useCallback((name: ThemeName) => {
    localStorage.setItem('app-theme', name);
    setThemeName(name);
  }, []);

  const setMode = useCallback((newMode: Mode) => {
    localStorage.setItem('app-mode', newMode);
    setModeState(newMode);
    applyMode(newMode);
  }, [applyMode]);
  
  const activeTheme = useMemo(() => themes.find(t => t.name === themeName) || null, [themeName]);

  const value = {
    theme: activeTheme,
    setTheme: handleSetTheme,
    mode,
    setMode,
  };

  // This prevents hydration mismatch by ensuring the server-rendered HTML matches the client's first paint.
  // The actual theme/mode is applied only after the component has mounted on the client.
  // We can render null or a loading state, but for themes, it's often better to render the children
  // with default (light) styles to avoid layout shifts and then apply the correct theme on mount.
  if (!isMounted) {
    return (
        <ThemeContext.Provider value={value}>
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
