
"use client";

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { themes, Theme, ThemeName } from '@/lib/themes';

interface ThemeContextType {
  theme: Theme | null;
  setTheme: (name: ThemeName) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [themeName, setThemeName] = useState<ThemeName>('default');
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    const storedTheme = localStorage.getItem('app-theme') as ThemeName;
    if (storedTheme && themes.find(t => t.name === storedTheme)) {
        setThemeName(storedTheme);
    }
    setIsMounted(true);
  }, []);

  const applyTheme = useCallback((selectedTheme: Theme) => {
      const root = document.documentElement;
      
      const isDarkMode = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      const palette = isDarkMode ? selectedTheme.dark : selectedTheme.light;
      
      root.classList.remove('light', 'dark');
      root.classList.add(isDarkMode ? 'dark' : 'light');

      for (const [key, value] of Object.entries(palette)) {
          root.style.setProperty(`--${key}-hsl`, value);
      }
      
      // Also apply the theme specific background
      root.style.setProperty('--background-hsl', palette.background);

  }, []);

  useEffect(() => {
    if (isMounted) {
        const selectedTheme = themes.find(t => t.name === themeName) || themes[0];
        applyTheme(selectedTheme);
        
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

  const activeTheme = useMemo(() => themes.find(t => t.name === themeName) || themes[0], [themeName]);

  const value = {
    theme: activeTheme,
    setTheme: handleSetTheme,
  };

  if (!isMounted) {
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
