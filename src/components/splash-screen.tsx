
"use client";

import { useState, useEffect } from 'react';
import { Logo } from './logo';
import { cn } from '@/lib/utils';

export function SplashScreen({ children }: { children: React.ReactNode }) {
    const [isClient, setIsClient] = useState(false);
    const [isSplashVisible, setIsSplashVisible] = useState(true);

    useEffect(() => {
        setIsClient(true);
        const timer = setTimeout(() => setIsSplashVisible(false), 1500); // 1.5-second splash
        return () => clearTimeout(timer);
    }, []);
    
    // On the server, always show splash. On client, it will be timed out.
    const showSplash = !isClient || isSplashVisible;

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
