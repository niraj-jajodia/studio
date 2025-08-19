
"use client";

import { useState, useEffect } from 'react';
import { Logo } from './logo';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/auth-context';

export function SplashScreen({ children }: { children: React.ReactNode }) {
    const { loading } = useAuth();
    const [isSplashVisible, setIsSplashVisible] = useState(true);

    useEffect(() => {
        const timer = setTimeout(() => setIsSplashVisible(false), 1500); // 1.5-second splash
        return () => clearTimeout(timer);
    }, []);
    
    // Show splash if auth is loading or if splash timer is still active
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
            {children}
        </>
    );
}
