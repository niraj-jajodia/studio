
"use client";

import React from 'react';
import { Footer } from "./footer";
import { Header } from "./header";
import { useAuth } from '@/context/auth-context';
import { ImportProgressBar } from '../import-progress-bar';
import { usePathname } from 'next/navigation';


type Props = {
  children: React.ReactNode;
};

export function MainLayout({ children }: Props) {
  const { importProgress } = useAuth();
  const pathname = usePathname();

  const isDashboard = pathname === '/' || pathname.endsWith('/dashboard') || pathname === '/inventory';
  const mainPadding = isDashboard ? "py-2" : "py-8";
  
  // Show progress bar on any page that handles imports
  const showsImportProgress = pathname.startsWith('/orders') || pathname.startsWith('/inventory');

  return (
      <div className="relative flex min-h-screen w-full flex-col bg-header-background">
        <Header />
        <main className={`container flex-1 ${mainPadding} bg-background rounded-t-3xl pb-8`}>
            {showsImportProgress && importProgress && <ImportProgressBar />}
            <div className={showsImportProgress && importProgress ? 'mt-4' : ''}>
                 {children}
            </div>
        </main>
        <div className="bg-background">
            <Footer />
        </div>
      </div>
  );
}
