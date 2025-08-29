
"use client";

import { useState, useEffect } from 'react';
import { Logo } from './logo';
import { useAuth } from '@/context/auth-context';
import { Loader2 } from 'lucide-react';

export function SplashScreen({ children }: { children: React.ReactNode }) {
    const { loading } = useAuth();
    const [isInitialLoad, setIsInitialLoad] = useState(true);

    useEffect(() => {
        const timer = setTimeout(() => {
            setIsInitialLoad(false);
        }, 1500); // The duration of your splash screen

        return () => clearTimeout(timer);
    }, []);

    // Show splash screen if it's the very first load or if Firebase auth is still loading.
    const showSplash = loading || isInitialLoad;

    if (showSplash) {
      return (
        <div 
            className="fixed inset-0 z-[100] flex items-center justify-center bg-background"
        >
            <div className="animate-pulse">
                <Logo />
            </div>
        </div>
      );
    }
    
    return <>{children}</>;
}
