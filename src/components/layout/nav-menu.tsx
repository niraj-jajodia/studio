
"use client";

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
        if (href === "/") {
            isActive = pathname === href;
        } else if (href === "/orders") {
            // Only highlight "Active Orders" if not on a sub-page like draft, past, etc.
            isActive = pathname === href || pathname.startsWith(`${href}/new`) || (pathname.startsWith(`${href}/`) && !pathname.startsWith(`${href}/dashboard`) && !pathname.startsWith(`${href}/draft`) && !pathname.startsWith(`${href}/past`) && !pathname.startsWith(`${href}/cancelled`));
        } else {
            isActive = pathname.startsWith(href);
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
