
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ListOrdered, History, Settings, PieChart, Factory, FileText, GanttChartSquare, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/auth-context";

const homeLinks = [
  { href: "/", label: "Home", icon: Home },
  { href: "/settings", label: "Settings", icon: Settings },
];

const orderLinks = [
  { href: "/orders/dashboard", label: "Dashboard", icon: PieChart },
  { href: "/orders", label: "Active", icon: ListOrdered },
  { href: "/orders/past", label: "Past", icon: History },
];

const productionLinks = [
  { href: "/production/dashboard", label: "Dashboard", icon: Factory },
  { href: "/production/plan", label: "Plan", icon: GanttChartSquare },
  { href: "/production/report", label: "Report", icon: FileText },
];

const inventoryLinks = [
    { href: "/inventory", label: "Dashboard", icon: GanttChartSquare },
];

const employeeNavLinks = [
    { href: "/employee/dashboard", label: "Dashboard", icon: User },
    { href: "/settings/account", label: "Account", icon: Settings },
]


export function BottomNav() {
  const pathname = usePathname();
  const { userDetails, setIsNavigating } = useAuth();
  const isManagerOrAdmin = userDetails?.role === 'Manager' || userDetails?.role === 'Admin';
  
  const inOrdersModule = pathname.startsWith('/orders');
  const inProductionModule = pathname.startsWith('/production');
  const inInventoryModule = pathname.startsWith('/inventory');
  const inEmployeeModule = pathname.startsWith('/employee');

  let navLinks;

  if (!isManagerOrAdmin) {
    navLinks = employeeNavLinks;
  } else if (inOrdersModule) {
    navLinks = orderLinks;
  } else if (inProductionModule) {
    navLinks = productionLinks;
  } else if (inInventoryModule) {
    navLinks = [...homeLinks.slice(0,1), ...inventoryLinks, homeLinks[1]];
  } else if (inEmployeeModule){
    navLinks = employeeNavLinks;
  }
   else {
    navLinks = homeLinks;
  }

  const gridColsClass = `grid-cols-${navLinks.length}`;


  return (
    <nav className="fixed bottom-0 left-0 z-50 w-full border-t bg-background md:hidden">
      <div className={cn("grid h-16", gridColsClass)}>
        {navLinks.map(({ href, label, icon: Icon }) => {
          const isActive = (href === "/" && pathname === "/") || (href !== "/" && pathname.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setIsNavigating(true)}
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
