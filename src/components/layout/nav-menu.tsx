
"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/auth-context";

const mainLinks = [
  { href: "/", label: "Home" },
];

const orderLinks = [
  { href: "/orders/dashboard", label: "Orders Dashboard"},
  { href: "/orders", label: "Active Orders" },
  { href: "/orders/draft", label: "Drafts" },
  { href: "/orders/past", label: "Dispatched" },
  { href: "/orders/cancelled", label: "Cancelled" },
]

const productionLinks = [
  { href: "/production/dashboard", label: "Production Dashboard"},
  { href: "/production/plan", label: "Production Plan" },
  { href: "/production/report", label: "Production Report" },
];

const inventoryLinks = [
    { href: "/inventory", label: "Inventory Dashboard" },
];

const accountsLinks = [
    { href: "/accounts/dashboard", label: "Accounts Dashboard" },
    { href: "/accounts/staff", label: "Staff" },
    { href: "/accounts/attendance", label: "Attendance" },
    { href: "/accounts/salary-advance", label: "Salary Advance" },
    { href: "/accounts/salary-sheet", label: "Salary Sheet" },
];

const employeeLinks = [
    { href: "/employee/dashboard", label: "Employee Dashboard" },
];

export function NavMenu() {
  const pathname = usePathname();
  const { userDetails, setIsNavigating } = useAuth();
  
  const isManagerOrAdmin = userDetails?.role === 'Manager' || userDetails?.role === 'Admin';
  
  const inOrdersModule = pathname.startsWith('/orders');
  const inProductionModule = pathname.startsWith('/production');
  const inInventoryModule = pathname.startsWith('/inventory');
  const inAccountsModule = pathname.startsWith('/accounts');
  const inEmployeeModule = pathname.startsWith('/employee');


  let navLinks = mainLinks;
  
  if (!isManagerOrAdmin) {
    navLinks = employeeLinks;
  } else if (inOrdersModule) {
    navLinks = [...mainLinks, ...orderLinks];
  } else if (inProductionModule) {
    navLinks = [...mainLinks, ...productionLinks];
  } else if (inInventoryModule) {
    navLinks = [...mainLinks, ...inventoryLinks];
  } else if (inAccountsModule && pathname !== '/accounts/dashboard') {
    navLinks = [...mainLinks, ...accountsLinks];
  } else if (inEmployeeModule) {
    navLinks = [...mainLinks, ...employeeLinks];
  }


  return (
    <nav className="hidden items-center space-x-4 md:flex md:px-6">
      {navLinks.map(({ href, label }) => {
        let isActive: boolean;
        // Exact match for the homepage
        if (href === "/") {
            isActive = pathname === "/";
        } else {
            // Dashboard pages should match exactly.
            if (href.endsWith('/dashboard')) {
                isActive = pathname === href;
            } else {
                // Other pages can match if the path starts with their href
                isActive = pathname.startsWith(href);
            }
        }

        // Special case for "/orders" to not be active on sub-routes like "/orders/dashboard"
        if (href === "/orders" && pathname !== "/orders") {
            isActive = false;
        }

        // Active state for order lists when editing or creating new orders.
        if ((pathname.startsWith('/orders/new') || pathname.includes('/orders/[id]/edit')) && href === '/orders') {
            isActive = true;
        }

        return (
          <Link
            key={href}
            href={href}
            onClick={() => setIsNavigating(true)}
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
      })}
    </nav>
  );
}
