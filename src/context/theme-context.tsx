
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

  useEffect(() => {
    const storedTheme = localStorage.getItem('app-theme') as ThemeName;
    if (storedTheme && themes.find(t => t.name === storedTheme)) {
        setThemeName(storedTheme);
    }
  }, []);

  const applyTheme = useCallback((selectedTheme: Theme) => {
      const root = document.documentElement;
      
      // Always use the light theme palette for now
      const palette = selectedTheme.light;
      
      root.classList.add('light');
      root.classList.remove('dark');

      for (const [key, value] of Object.entries(palette)) {
          root.style.setProperty(`--${key}`, `hsl(${value})`);
          if (key.endsWith('-hsl')) {
            root.style.setProperty(`--${key.replace('-hsl', '')}`, `hsl(${value})`);
          } else {
            root.style.setProperty(`--${key}-hsl`, value);
          }
      }
      
      document.body.style.backgroundColor = `hsl(${palette.background})`;

  }, []);

  useEffect(() => {
    const selectedTheme = themes.find(t => t.name === themeName) || themes[0];
    applyTheme(selectedTheme);
  }, [themeName, applyTheme]);

  const handleSetTheme = useCallback((name: ThemeName) => {
    localStorage.setItem('app-theme', name);
    setThemeName(name);
  }, []);

  const activeTheme = useMemo(() => themes.find(t => t.name === themeName) || themes[0], [themeName]);

  const value = {
    theme: activeTheme,
    setTheme: handleSetTheme,
  };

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
