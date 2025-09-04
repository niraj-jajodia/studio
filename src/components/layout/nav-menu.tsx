

"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/auth-context";
import { Boxes, Factory, Truck, GanttChartSquare, Receipt, Users, FileText, ChevronDown, FileBadge } from "lucide-react";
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
        title: "Share Documents",
        icon: FileText,
        href: "/share",
        disabled: false,
        adminOnly: false,
    },
    {
        title: "Licenses and Certificates",
        icon: FileBadge,
        href: "/certificates",
        disabled: false,
        adminOnly: false,
    }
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

interface NavMenuProps {
  orientation?: 'horizontal' | 'vertical';
  onLinkClick?: () => void;
}


export function NavMenu({ orientation = 'horizontal', onLinkClick }: NavMenuProps) {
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


  const handleLinkClick = () => {
    setIsNavigating(true);
    if(onLinkClick) {
      onLinkClick();
    }
  }
  
  const navContainerClasses = orientation === 'horizontal' 
    ? "hidden items-center space-x-1 md:flex md:px-6"
    : "flex flex-col space-y-1";
    
  const navLinkClasses = orientation === 'horizontal'
    ? "text-xs font-medium transition-colors hover:text-primary px-3 py-2 rounded-md"
    : "text-sm font-medium transition-colors hover:text-primary p-2 rounded-md justify-start";

  return (
    <nav className={navContainerClasses}>
       <DropdownMenu>
        <DropdownMenuTrigger asChild>
            <Button variant="ghost" className={cn(navLinkClasses, pathname === "/" ? "text-primary underline underline-offset-4" : "text-muted-foreground", orientation === 'vertical' && 'w-full')}>
                Home
                <ChevronDown className="relative top-[1px] ml-1 h-3 w-3 transition duration-200 group-data-[state=open]:rotate-180" />
            </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
            <DropdownMenuItem asChild>
                 <Link href="/" onClick={handleLinkClick}>Dashboard</Link>
            </DropdownMenuItem>
            {modules.map((module) => (
                <DropdownMenuItem key={module.title} disabled={module.disabled} asChild>
                    <Link href={module.href} onClick={handleLinkClick}>{module.title}</Link>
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
            onClick={handleLinkClick}
            className={cn(
              navLinkClasses,
              isActive
                ? "text-primary underline underline-offset-4"
                : "text-muted-foreground",
              orientation === 'vertical' && 'w-full'
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
