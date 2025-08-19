
"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider, useTheme as useNextTheme } from "next-themes"
import { type ThemeProviderProps } from "next-themes/dist/types"
import { themes, ThemeName } from "@/lib/themes"
import { useAuth } from "./auth-context"

interface CustomThemeContextType {
    theme: typeof themes[0] | undefined;
    setTheme: (themeName: ThemeName) => void;
    // from next-themes
    forcedTheme?: string | undefined;
    setThemeMode: (theme: "light" | "dark" | "system") => void;
    resolvedTheme?: string | undefined;
    systemTheme?: "dark" | "light" | undefined;
    themes: string[];
    themeMode: string | undefined;
}


const CustomThemeContext = React.createContext<CustomThemeContextType | undefined>(undefined);

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
    return (
        <NextThemesProvider {...props}>
            <CustomThemeProvider>{children}</CustomThemeProvider>
        </NextThemesProvider>
    );
}

const CustomThemeProvider = ({ children }: { children: React.ReactNode }) => {
    const { userDetails } = useAuth();
    const { setTheme: setThemeMode, ...rest } = useNextTheme();

    const [currentThemeName, setCurrentThemeName] = React.useState<ThemeName>(userDetails?.theme || 'default');
    
    React.useEffect(() => {
        if(userDetails?.theme) {
            setCurrentThemeName(userDetails.theme);
        }
    }, [userDetails?.theme]);


    React.useEffect(() => {
        const theme = themes.find(t => t.name === currentThemeName);
        if (!theme || typeof window === "undefined") return;

        const root = window.document.documentElement;
        
        Object.entries(theme.light).forEach(([key, value]) => {
            root.style.setProperty(`--light-${key}`, value);
        });
        Object.entries(theme.dark).forEach(([key, value]) => {
            root.style.setProperty(`--dark-${key}`, value);
        });

        // Apply light theme vars to :root
        Object.entries(theme.light).forEach(([key, value]) => {
            root.style.setProperty(`--${key}`, value);
        });

    }, [currentThemeName]);

    const setTheme = (name: ThemeName) => {
        setCurrentThemeName(name);
    };

    const theme = themes.find(t => t.name === currentThemeName);

    return (
        <CustomThemeContext.Provider value={{ theme, setTheme, setThemeMode, ...rest, themeMode: rest.theme }}>
            {children}
        </CustomThemeContext.Provider>
    )
}


export const useTheme = (): CustomThemeContextType => {
    const context = React.useContext(CustomThemeContext);
    if (context === undefined) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
};

