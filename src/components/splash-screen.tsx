
"use client";

import { useState, useEffect } from 'react';
import { Logo } from './logo';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/auth-context';
import { Loader2 } from 'lucide-react';
import { usePathname } from 'next/navigation';

export function SplashScreen({ children }: { children: React.ReactNode }) {
    const { loading, isNavigating, setIsNavigating } = useAuth();
    const [isSplashVisible, setIsSplashVisible] = useState(true);
    const pathname = usePathname();

    useEffect(() => {
        // Hide splash screen after a delay on initial load
        const timer = setTimeout(() => setIsSplashVisible(false), 1500);
        return () => clearTimeout(timer);
    }, []);

    useEffect(() => {
        // When the route changes, hide the navigation loader
        setIsNavigating(false);
    }, [pathname, setIsNavigating]);
    
    // Show splash screen if initial auth is loading or if splash timer is still active
    const showSplash = loading || isSplashVisible;

    return (
        <>
            <div 
                className={cn(
                    "fixed inset-0 z-[100] flex items-center justify-center bg-background transition-opacity duration-500",
                    showSplash ? "opacity-100" : "opacity-0 pointer-events-none"
                )}
            >
                <div className="animate-pulse">
                    <Logo />
                </div>
            </div>
            
             {isNavigating && !showSplash && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            )}

            {children}
        </>
    );
}
