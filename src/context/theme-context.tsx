
"use client";

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { themes, Theme, ThemeName } from '@/lib/themes';

interface ThemeContextType {
  theme: Theme | null;
  setTheme: (name: ThemeName) => void;
  // mode: ThemeMode; // Removed
  // setMode: (mode: ThemeMode) => void; // Removed
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [themeName, setThemeName] = useState<ThemeName>('default');
  // const [mode, setMode] = useState<ThemeMode>('system'); // Removed
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    // On mount, get theme and mode from localStorage or default
    const storedTheme = localStorage.getItem('app-theme') as ThemeName;
    // const storedMode = localStorage.getItem('app-theme-mode') as ThemeMode; // Removed

    if (storedTheme && themes.find(t => t.name === storedTheme)) {
        setThemeName(storedTheme);
    }
    // if (storedMode && ['light', 'dark', 'system'].includes(storedMode)) { // Removed
    //     setMode(storedMode);
    // }
    setIsMounted(true);
  }, []);

  const applyTheme = useCallback((selectedTheme: Theme) => {
      const root = document.documentElement;
      const palette = selectedTheme.light; // Always use light palette as baseline

      for (const [key, value] of Object.entries(palette)) {
          root.style.setProperty(`--${key}-hsl`, value);
      }
      root.classList.remove('light', 'dark');

      // Check if there's a dark mode palette defined and apply it if the system prefers it.
      // This is a simplified approach. A full light/dark toggle would be needed for user control.
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        const darkPalette = selectedTheme.dark;
        for (const [key, value] of Object.entries(darkPalette)) {
            root.style.setProperty(`--${key}-hsl`, value);
        }
        root.classList.add('dark');
      } else {
        root.classList.add('light');
      }
  }, []);

  useEffect(() => {
    if (isMounted) {
        const selectedTheme = themes.find(t => t.name === themeName) || themes[0];
        applyTheme(selectedTheme);
        
        // Also apply theme on system color scheme change
        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        const handleChange = () => applyTheme(selectedTheme);
        mediaQuery.addEventListener('change', handleChange);
        return () => mediaQuery.removeEventListener('change', handleChange);
    }
  }, [themeName, isMounted, applyTheme]);

  const handleSetTheme = useCallback((name: ThemeName) => {
    localStorage.setItem('app-theme', name);
    setThemeName(name);
  }, []);

  // const handleSetMode = useCallback((newMode: ThemeMode) => { // Removed
  //   localStorage.setItem('app-theme-mode', newMode);
  //   setMode(newMode);
  // }, []);
  
  const activeTheme = useMemo(() => themes.find(t => t.name === themeName) || themes[0], [themeName]);

  const value = {
    theme: activeTheme,
    setTheme: handleSetTheme,
    // mode, // Removed
    // setMode: handleSetMode, // Removed
  };

  if (!isMounted) {
    // Return a basic provider to avoid flashes of unstyled content, but don't render children yet
     return (
        <ThemeContext.Provider value={{ theme: themes[0], setTheme: () => {} }}>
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
