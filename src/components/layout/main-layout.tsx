
"use client";

import React from 'react';
import { BottomNav } from "./bottom-nav";
import { Footer } from "./footer";
import { Header } from "./header";


type Props = {
  children: React.ReactNode;
};

export function MainLayout({ children }: Props) {
  return (
      <div className="relative flex min-h-screen w-full flex-col">
        <Header />
        <main className="container flex-1 py-6">{children}</main>
        <Footer />
        <BottomNav />
      </div>
  );
}
