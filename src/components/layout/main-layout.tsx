
"use client";

import React, { useEffect } from 'react';
import { useAuth } from '@/context/auth-context';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { BottomNav } from "./bottom-nav";
import { Footer } from "./footer";
import { Header } from "./header";
import { usePathname } from 'next/navigation';
import { ImportProgressBar } from '../import-progress-bar';


type Props = {
  children: React.ReactNode;
};

export function MainLayout({ children }: Props) {
  const { user, loading, importProgress } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const isDashboard = pathname === '/' || pathname.endsWith('/dashboard') || pathname === '/inventory';
  const mainPadding = isDashboard ? "py-2" : "py-8";
  
  // Show progress bar on any page that handles imports
  const showsImportProgress = pathname.startsWith('/orders') || pathname.startsWith('/inventory');

  return (
      <div className="relative flex min-h-screen w-full flex-col bg-header-background">
        <Header />
        <main className={`container flex-1 ${mainPadding} bg-background rounded-t-3xl`}>
            {showsImportProgress && importProgress && <ImportProgressBar />}
            <div className={showsImportProgress && importProgress ? 'mt-4' : ''}>
                 {children}
            </div>
        </main>
        <div className="bg-background">
            <Footer />
        </div>
        <BottomNav />
      </div>
  );
}
