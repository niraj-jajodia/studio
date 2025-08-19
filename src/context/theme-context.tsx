

"use client";

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { themes, Theme, ThemeName } from '@/lib/themes';

interface ThemeContextType {
  theme: Theme | null;
  setTheme: (name: ThemeName) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [themeName, setThemeName] = useState<ThemeName | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    // On mount, get theme palette and mode from localStorage or default
    const storedTheme = localStorage.getItem('app-theme') as ThemeName;

    if (storedTheme && themes.find(t => t.name === storedTheme)) {
        setThemeName(storedTheme);
    } else {
        setThemeName('default');
    }

    setIsMounted(true);
  }, []);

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

        // Set dark/light mode based on system preference
        const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        root.classList.remove('light', 'dark');
        root.classList.add(systemTheme);

        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        const handleChange = (e: MediaQueryListEvent) => {
            root.classList.remove('light', 'dark');
            root.classList.add(e.matches ? 'dark' : 'light');
        };
        mediaQuery.addEventListener('change', handleChange);
        return () => mediaQuery.removeEventListener('change', handleChange);
    }
  }, [themeName, isMounted]);

  const handleSetTheme = useCallback((name: ThemeName) => {
    localStorage.setItem('app-theme', name);
    setThemeName(name);
  }, []);
  
  const activeTheme = useMemo(() => themes.find(t => t.name === themeName) || null, [themeName]);

  const value = {
    theme: activeTheme,
    setTheme: handleSetTheme,
  };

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
