
"use client";

import { Boxes, Factory, Truck, GanttChartSquare, Receipt, Users, FileText } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { MainLayout } from "@/components/layout/main-layout";
import { ModuleCard } from "@/components/module-card";


export default function ModulesPage() {

  const modules = [
    {
      title: "Orders",
      description: "Manage sales and customer orders.",
      icon: Boxes,
      link: "/orders/dashboard",
    },
    {
      title: "Documents",
      description: "Share catalogues and price lists.",
      icon: FileText,
      link: "/share",
    },
    {
      title: "Production",
      description: "Oversee the production schedule.",
      icon: Factory,
      link: "/production/dashboard",
    },
     {
      title: "Dispatch",
      description: "Coordinate delivery and logistics.",
      icon: Truck,
      link: "#",
      disabled: true,
    },
     {
      title: "Inventory",
      description: "Track stock and materials.",
      icon: GanttChartSquare,
      link: "/inventory",
      disabled: false,
    },
     {
      title: "Accounts",
      description: "Handle billing and payments.",
      icon: Receipt,
      link: "#",
      disabled: true,
    },
     {
      title: "Employees",
      description: "Manage staff and user roles.",
      icon: Users,
      link: "#",
      disabled: true,
    },
  ]

  return (
    <MainLayout>
      <div className="flex flex-col gap-8">
          <PageHeader title="Welcome to JU Polymers" description="Select a module to get started." />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {modules.map((module) => (
            <ModuleCard 
              key={module.title}
              {...module}
            />
          ))}
        </div>
      </div>
    </MainLayout>
  );
}
