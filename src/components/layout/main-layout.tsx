
"use client";

import { useAuth } from "@/context/auth-context";
import PrivateRoute from "../private-route";
import { BottomNav } from "./bottom-nav";
import { Footer } from "./footer";
import { Header } from "./header";


type Props = {
  children: React.ReactNode;
};

export function MainLayout({ children }: Props) {
  const { user } = useAuth();
  return (
    <PrivateRoute>
      <div className="relative flex min-h-screen w-full flex-col">
        <Header />
        <main className="container flex-1 py-6">{children}</main>
        {user &&
        <Footer />
        }
        {user &&
        <BottomNav />
        }
      </div>
    </PrivateRoute>
  );
}
