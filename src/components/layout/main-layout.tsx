
"use client";

import { useAuth } from "@/context/auth-context";
import { useRouter } from "next/navigation";
import React from 'react';
import { BottomNav } from "./bottom-nav";
import { Footer } from "./footer";
import { Header } from "./header";


type Props = {
  children: React.ReactNode;
};

export function MainLayout({ children }: Props) {
  const { user, loading } = useAuth();
  const router = useRouter();

  React.useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);


  if (loading || !user) {
     return (
      <div className="flex h-screen items-center justify-center">
        <div>Loading...</div>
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
