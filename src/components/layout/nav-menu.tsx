
"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/auth-context";
import { Boxes, Factory, Truck, GanttChartSquare, Receipt, Users, FileText, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "../ui/button";

const modules = [
    {
        title: "Orders",
        icon: Boxes,
        href: "/orders/dashboard",
        adminOnly: false,
    },
    {
        title: "Production",
        icon: Factory,
        href: "/production/dashboard",
        adminOnly: false,
    },
    {
        title: "Dispatch",
        icon: Truck,
        href: "/dispatch/dashboard",
        disabled: false,
        adminOnly: false,
    },
    {
        title: "Inventory",
        icon: GanttChartSquare,
        href: "/inventory",
        disabled: false,
        adminOnly: false,
    },
    {
        title: "Accounts",
        icon: Receipt,
        href: "/accounts/dashboard",
        disabled: false,
        adminOnly: false,
    },
    {
        title: "Documents",
        icon: FileText,
        href: "/share",
        disabled: false,
        adminOnly: false,
    },
];

const mainLinks = [
  // Home link is handled separately now with the dropdown
];

const orderLinks = [
  { href: "/orders/dashboard", label: "Orders Dashboard" },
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

const dispatchLinks = [
    { href: "/dispatch/dashboard", label: "Dispatch Dashboard" },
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
  const inDispatchModule = pathname.startsWith('/dispatch');


  let navLinks = mainLinks;
  
  if (!isManagerOrAdmin) {
    navLinks = employeeLinks;
  } else if (inOrdersModule) {
    navLinks = [...mainLinks, ...orderLinks];
  } else if (inProductionModule) {
    navLinks = [...mainLinks, ...productionLinks];
  } else if (inInventoryModule) {
    navLinks = [...mainLinks, ...inventoryLinks];
  } else if (inDispatchModule) {
    navLinks = [...mainLinks, ...dispatchLinks];
  } else if (inAccountsModule) {
    if (pathname === '/accounts/dashboard') {
        navLinks = [...mainLinks, { href: "/accounts/dashboard", label: "Accounts Dashboard" }];
    } else {
        navLinks = [...mainLinks, ...accountsLinks];
    }
  } else if (inEmployeeModule) {
    navLinks = [...mainLinks, ...employeeLinks];
  }


  return (
    <nav className="hidden items-center space-x-1 md:flex md:px-6">
       <DropdownMenu>
        <DropdownMenuTrigger asChild>
            <Button variant="ghost" className={cn("text-xs font-medium transition-colors hover:text-primary", pathname === "/" ? "text-primary underline underline-offset-4" : "text-muted-foreground")}>
                Home
                <ChevronDown className="relative top-[1px] ml-1 h-3 w-3 transition duration-200 group-data-[state=open]:rotate-180" />
            </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
            <DropdownMenuItem asChild>
                 <Link href="/" onClick={() => setIsNavigating(true)}>Dashboard</Link>
            </DropdownMenuItem>
            {modules.map((module) => (
                <DropdownMenuItem key={module.title} disabled={module.disabled} asChild>
                    <Link href={module.href} onClick={() => setIsNavigating(true)}>{module.title}</Link>
                </DropdownMenuItem>
            ))}
        </DropdownMenuContent>
       </DropdownMenu>

      {navLinks.map(({ href, label }) => {
        let isActive: boolean;
        if (href === "/") {
            isActive = pathname === "/";
        } else {
            if (href.endsWith('/dashboard')) {
                isActive = pathname === href;
            } else {
                isActive = pathname === href;
            }
        }

        if ((pathname.startsWith('/orders/new') || pathname.includes('/orders/[id]/edit')) && href === '/orders') {
            isActive = true;
        }
        
        if (pathname.startsWith('/dispatch/new') && href === '/dispatch/dashboard') {
            isActive = true;
        }

        return (
          <Link
            key={href}
            href={href}
            onClick={() => setIsNavigating(true)}
            className={cn(
              "text-xs font-medium transition-colors hover:text-primary px-3 py-2 rounded-md",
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
