

"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/auth-context";
import { Boxes, Factory, Truck, GanttChartSquare, Receipt, Users, FileText, ChevronDown, FileBadge, Undo2, Users as PartiesIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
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
        title: "Goods Returns",
        icon: Undo2,
        href: "/goods-returns",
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
        title: "Parties",
        description: "Manage customer information.",
        icon: PartiesIcon,
        href: "/parties",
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

const employeeNav = {
    title: "Employee",
    icon: Users,
    href: "/employee/dashboard",
    subLinks: [
        { href: "/employee/dashboard", label: "Dashboard" },
        { href: "/accounts/attendance", label: "View Attendance" },
        { href: "/accounts/salary-advance", label: "Salary Advance" },
    ]
}

const allNavLinks = [
    {
        title: "Home",
        href: "/",
        subLinks: []
    },
    {
        title: "Orders",
        href: "/orders/dashboard",
        subLinks: [
          { href: "/orders/dashboard", label: "Dashboard" },
          { href: "/orders", label: "Active Orders" },
          { href: "/orders/draft", label: "Drafts" },
          { href: "/orders/past", label: "Dispatched" },
          { href: "/orders/cancelled", label: "Cancelled" },
        ]
    },
    {
        title: "Production",
        href: "/production/dashboard",
        subLinks: [
          { href: "/production/dashboard", label: "Dashboard"},
          { href: "/production/plan", label: "Production Plan" },
          { href: "/production/report", label: "Production Report" },
        ]
    },
    {
        title: "Dispatch",
        href: "/dispatch/dashboard",
        subLinks: [
            { href: "/dispatch/dashboard", label: "Dashboard" },
        ]
    },
    {
        title: "Inventory",
        href: "/inventory",
        subLinks: [
            { href: "/inventory", label: "Dashboard" },
        ]
    },
    {
        title: "Accounts",
        href: "/accounts/dashboard",
        subLinks: [
            { href: "/accounts/dashboard", label: "Dashboard" },
            { href: "/accounts/staff", label: "Staff" },
            { href: "/accounts/attendance", label: "Attendance" },
            { href: "/accounts/salary-advance", label: "Salary Advance" },
            { href: "/accounts/salary-sheet", label: "Salary Sheet" },
            { href: "/accounts/contract-vendors", label: "Contract Vendors" },
            { href: "/accounts/vehicle-payment", label: "Vehicle Payments" },
            { href: "/accounts/vendor-payments", label: "Vendor Payments" },
            { href: "/accounts/cash-expenses", label: "Cash Expenses" },
        ]
    }
];


interface NavMenuProps {
  orientation?: 'horizontal' | 'vertical';
  onLinkClick?: () => void;
}


export function NavMenu({ orientation = 'horizontal', onLinkClick }: NavMenuProps) {
  const pathname = usePathname();
  const { userDetails, setIsNavigating } = useAuth();
  
  const isManagerOrAdmin = userDetails?.role === 'Manager' || userDetails?.role === 'Admin';
  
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

  const subNavLinkClasses = "text-sm text-muted-foreground transition-colors hover:text-primary p-2 pl-8 rounded-md justify-start";

  if (orientation === 'vertical') {
    const navItems = isManagerOrAdmin ? allNavLinks : [employeeNav];
    const defaultActiveItem = navItems.find(section => pathname?.startsWith(section.href) && section.href !== '/')?.title;

    return (
      <nav className={navContainerClasses}>
          <Accordion type="single" collapsible className="w-full" defaultValue={defaultActiveItem}>
              {navItems.map(section => (
                <div key={section.title}>
                  {section.subLinks && section.subLinks.length > 0 ? (
                      <AccordionItem value={section.title} className="border-b-0">
                          <AccordionTrigger className={cn(navLinkClasses, 'w-full font-bold hover:no-underline')}>
                            <Link href={section.href} onClick={handleLinkClick}>{section.title}</Link>
                          </AccordionTrigger>
                          <AccordionContent>
                              <div className="flex flex-col space-y-1 mt-1 mb-2">
                                  {section.subLinks.map(link => (
                                      <Link
                                          key={link.href}
                                          href={link.href}
                                          onClick={handleLinkClick}
                                          className={cn(
                                              subNavLinkClasses,
                                              pathname === link.href ? "text-primary" : "text-muted-foreground",
                                              'w-full flex'
                                          )}
                                      >
                                          {link.label}
                                      </Link>
                                  ))}
                              </div>
                          </AccordionContent>
                      </AccordionItem>
                  ) : (
                      <Link
                          href={section.href}
                          onClick={handleLinkClick}
                          className={cn(
                              navLinkClasses,
                              pathname === '/' && section.href === '/' ? "text-primary bg-muted" : "text-muted-foreground",
                              'w-full font-bold flex'
                          )}
                      >
                          {section.title}
                      </Link>
                  )}
                </div>
              ))}
          </Accordion>
      </nav>
    )
  }

  // Horizontal Menu (existing logic)
  const inOrdersModule = pathname?.startsWith('/orders');
  const inProductionModule = pathname?.startsWith('/production');
  const inInventoryModule = pathname?.startsWith('/inventory');
  const inAccountsModule = pathname?.startsWith('/accounts');
  const inEmployeeModule = pathname?.startsWith('/employee');
  const inDispatchModule = pathname?.startsWith('/dispatch');
  
  let navLinks: { href: string; label: string }[] = [];

  if (!isManagerOrAdmin) {
    navLinks = employeeNav.subLinks;
  } else if (inOrdersModule) {
    navLinks = allNavLinks.find(s => s.title === 'Orders')?.subLinks || [];
  } else if (inProductionModule) {
    navLinks = allNavLinks.find(s => s.title === 'Production')?.subLinks || [];
  } else if (inInventoryModule) {
    navLinks = allNavLinks.find(s => s.title === 'Inventory')?.subLinks || [];
  } else if (inDispatchModule) {
    navLinks = allNavLinks.find(s => s.title === 'Dispatch')?.subLinks || [];
  } else if (inAccountsModule) {
    if (pathname === '/accounts/dashboard') {
        navLinks = [{ href: "/accounts/dashboard", label: "Accounts Dashboard" }];
    } else {
        navLinks = allNavLinks.find(s => s.title === 'Accounts')?.subLinks || [];
    }
  } else if (inEmployeeModule) {
    navLinks = employeeNav.subLinks;
  }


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

        if (pathname?.startsWith('/orders/new') || pathname?.includes('/orders/[id]/edit')) {
            if(href === '/orders') {
                isActive = true;
            }
        }
        
        if (pathname?.startsWith('/dispatch/new') && href === '/dispatch/dashboard') {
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
