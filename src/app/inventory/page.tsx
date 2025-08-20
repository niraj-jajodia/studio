

"use client";

import {
  Warehouse,
  ScrollText,
  PackageCheck,
  Snowflake,
  Beaker,
  Layers,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { MainLayout } from "@/components/layout/main-layout";
import { ModuleCard } from "@/components/module-card";

export default function InventoryPage() {
  const inventorySections = [
    {
      title: "Raw Board Stock",
      description: "View and manage raw board inventory.",
      icon: Warehouse,
      link: "/inventory/raw-board-stock",
      disabled: false,
    },
    {
      title: "Paper Roll Stock",
      description: "Track inventory of paper rolls.",
      icon: ScrollText,
      link: "/inventory/paper-roll-stock",
      disabled: false,
    },
    {
      title: "Ready Board Stock",
      description: "Manage stock of finished boards.",
      icon: PackageCheck,
      link: "/inventory/ready-board-stock",
      disabled: false,
    },
    {
      title: "AC-Room Paper Stock",
      description: "Handle special AC-room paper inventory.",
      icon: Snowflake,
      link: "/inventory/ac-room-paper-stock",
      disabled: false,
    },
    {
      title: "Chemical Stock",
      description: "Track chemical and resin inventory.",
      icon: Beaker,
      link: "/inventory/chemical-stock",
      disabled: false,
    },
    {
      title: "PVC Stock",
      description: "Manage inventory of PVC materials.",
      icon: Layers,
      link: "/inventory/pvc-stock",
      disabled: false,
    },
  ];

  return (
    <MainLayout>
      <div className="flex flex-col gap-8">
        <PageHeader
          title="Inventory Management"
          description="Select a category to view and manage stock."
        />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {inventorySections.map((module) => (
            <ModuleCard key={module.title} {...module} />
          ))}
        </div>
      </div>
    </MainLayout>
  );
}
