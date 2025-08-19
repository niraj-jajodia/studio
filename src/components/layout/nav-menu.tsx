
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const navLinks = [
  { href: "/", label: "Home" },
  { href: "/orders", label: "Active Orders" },
  { href: "/orders/past", label: "Past Orders" },
  { href: "/share", label: "Share" },
];

export function NavMenu() {
  const pathname = usePathname();

  return (
    <nav className="hidden items-center space-x-4 md:flex md:px-6">
      {navLinks.map(({ href, label }) => {
        const isActive = href === "/" ? pathname === href : pathname.startsWith(href) && (pathname === href || pathname.startsWith(`${href}/`)) && href !== '/orders/past';
        
        // A special case for /orders to not be active for /orders/past
        if (href === "/orders" && pathname.startsWith("/orders/past")) {
           const isActive = false;
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "text-xs font-medium transition-colors hover:text-primary",
                  isActive
                    ? "text-primary underline underline-offset-4"
                    : "text-muted-foreground"
                )}
              >
                {label}
              </Link>
            );
        }

        const isCurrentlyActive = href === "/" ? pathname === href : pathname.startsWith(href);

        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "text-xs font-medium transition-colors hover:text-primary",
              isCurrentlyActive
                ? "text-primary underline underline-offset-4"
                : "text-muted-foreground"
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
