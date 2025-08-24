
"use client";

import * as React from "react";
import { useAuth } from "@/context/auth-context";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { MainLayout } from "@/components/layout/main-layout";
import { ModuleCard } from "@/components/module-card";
import { Boxes, Factory, Truck, GanttChartSquare, Receipt, Users, FileText } from "lucide-react";


export default function ModulesPage() {
    const { userDetails, loading } = useAuth();
    const router = useRouter();
    const [loadingModule, setLoadingModule] = React.useState<string | null>(null);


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
        description: "Handle billing, expenses, and staff.",
        icon: Receipt,
        link: "/accounts/dashboard",
        disabled: false,
        },
        {
        title: "Employee",
        description: "Manage employee information.",
        icon: Users,
        link: "/employee/dashboard",
        disabled: false,
        }
    ]

    React.useEffect(() => {
        if (!loading && userDetails) {
            const isManagerOrAdmin = userDetails.role === 'Manager' || userDetails.role === 'Admin';
            if (!isManagerOrAdmin) {
                router.replace('/employee/dashboard');
            }
        }
    }, [userDetails, loading, router]);
    
    if (loading || !userDetails) {
        return (
             <div className="flex h-screen w-full items-center justify-center bg-background">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        )
    }

    const isManagerOrAdmin = userDetails.role === 'Manager' || userDetails.role === 'Admin';

    const visibleModules = modules.filter(module => {
        if (module.title === 'Employee') {
             return !isManagerOrAdmin;
        }
        if (isManagerOrAdmin && module.title === 'Employee') {
            return false;
        }
        return true;
    });

    const handleModuleClick = (link: string, title: string) => {
        setLoadingModule(title);
        router.push(link);
    }

    if (!isManagerOrAdmin) {
         // Render loader while redirecting
        return (
             <div className="flex h-screen w-full items-center justify-center bg-background">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        )
    }

    return (
        <MainLayout>
        <div className="flex flex-col gap-8">
            <h2 className="text-xl font-bold tracking-tight">Modules</h2>
            <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-y-8 gap-x-4">
            {visibleModules.map((module) => (
                <ModuleCard 
                    key={module.title}
                    {...module}
                    onClick={module.link ? () => handleModuleClick(module.link!, module.title) : undefined}
                    link={undefined} // We are using onClick now
                    loading={loadingModule === module.title}
                />
            ))}
            </div>
        </div>
        </MainLayout>
    );
}
