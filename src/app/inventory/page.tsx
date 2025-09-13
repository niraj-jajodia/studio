

"use client";

import * as React from "react";
import {
  Warehouse,
  ScrollText,
  PackageCheck,
  Snowflake,
  Beaker,
  Layers,
  PackagePlus,
  ArrowLeft,
} from "lucide-react";
import { MainLayout } from "@/components/layout/main-layout";
import { ModuleCard } from "@/components/module-card";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export default function InventoryPage() {
  const router = useRouter();
  const [loadingModule, setLoadingModule] = React.useState<string | null>(null);
  const { setIsNavigating } = useAuth();


  const inventorySections = [
    {
      title: "Incoming Stock",
      description: "Log new supplies of raw materials.",
      icon: PackagePlus,
      link: "/inventory/incoming-stock",
      disabled: false,
    },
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
  
  const handleModuleClick = (link: string, title: string) => {
    setLoadingModule(title);
    setIsNavigating(true);
    router.push(link);
  };

  return (
    <MainLayout>
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
            <PageHeader 
            title="Inventory Dashboard"
            description="Manage all stock levels and incoming supplies."
            />
            <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                <Link href="/">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Home
                </Link>
            </Button>
        </div>
        <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-y-8 gap-x-4">
          {inventorySections.map((module) => (
            <ModuleCard 
                key={module.title}
                {...module}
                onClick={module.link && !module.disabled ? () => handleModuleClick(module.link, module.title) : undefined}
                link={undefined}
                loading={loadingModule === module.title}
            />
          ))}
        </div>
      </div>
    </MainLayout>
  );
}
