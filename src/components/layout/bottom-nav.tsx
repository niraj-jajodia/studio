
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ListOrdered, History, Share2, LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";

const navLinks = [
  { href: "/", label: "Home", icon: LayoutGrid },
  { href: "/orders", label: "Active", icon: ListOrdered },
  { href: "/orders/past", label: "Past", icon: History },
  { href: "/share", label: "Share", icon: Share2 },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 left-0 z-50 w-full border-t bg-background md:hidden">
      <div className="grid h-16 grid-cols-4">
        {navLinks.map(({ href, label, icon: Icon }) => {
          const isActive = (href === "/" && pathname === "/") || (href !== "/" && pathname.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors",
                isActive ? "text-primary" : "text-muted-foreground hover:text-primary"
              )}
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
