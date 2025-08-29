
"use client";

import { useState, useEffect } from 'react';
import { Logo } from './logo';
import { useAuth } from '@/context/auth-context';
import { Loader2 } from 'lucide-react';
import { usePathname } from 'next/navigation';

export function SplashScreen({ children }: { children: React.ReactNode }) {
    const { loading, isNavigating, setIsNavigating } = useAuth();
    const [isInitialLoad, setIsInitialLoad] = useState(true);
    const pathname = usePathname();

    useEffect(() => {
        // This effect runs only once when the component mounts for the first time.
        const timer = setTimeout(() => {
            setIsInitialLoad(false);
        }, 1500); // The duration of your splash screen

        return () => clearTimeout(timer);
    }, []); // Empty dependency array ensures it runs only once

    useEffect(() => {
        // This effect runs whenever the page path changes, turning off the navigation spinner.
        if (isNavigating) {
            setIsNavigating(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pathname]);

    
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
    
    // Show navigation spinner only during client-side routing transitions.
    if (isNavigating) {
      return (
        <>
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
            {children}
        </>
      );
    }

    return <>{children}</>;
}
