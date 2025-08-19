
"use client";

import { useState, useEffect } from 'react';
import { Logo } from './logo';
import { cn } from '@/lib/utils';

export function SplashScreen({ children }: { children: React.ReactNode }) {
    const [loading, setLoading] = useState(true);
    const [isClient, setIsClient] = useState(false);

    useEffect(() => {
        setIsClient(true);
        const timer = setTimeout(() => setLoading(false), 1500); // 1.5-second splash
        return () => clearTimeout(timer);
    }, []);

    const showSplash = !isClient || loading;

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
            {!showSplash && children}
        </>
    );
}
