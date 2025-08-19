
"use client";

import React, { useEffect } from 'react';
import { useAuth } from '@/context/auth-context';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { BottomNav } from "./bottom-nav";
import { Footer } from "./footer";
import { Header } from "./header";


type Props = {
  children: React.ReactNode;
};

export function MainLayout({ children }: Props) {
  const { user, loading } = useAuth();
  const router = useRouter();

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


  return (
      <div className="relative flex min-h-screen w-full flex-col">
        <Header />
        <main className="container flex-1 py-6">{children}</main>
        <Footer />
        <BottomNav />
      </div>
  );
}
