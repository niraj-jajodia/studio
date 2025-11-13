
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { ModuleCard } from "@/components/module-card";
import { PageHeader } from "@/components/layout/page-header";
import { Users, Wallet, ClipboardCheck, HandCoins, ClipboardList, ReceiptText, ArrowLeft, BadgeIndianRupee, Factory } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export default function AccountsDashboardPage() {
    const router = useRouter();
    const [loadingModule, setLoadingModule] = React.useState<string | null>(null);
    const { setIsNavigating } = useAuth();


    const accountSections = [
        {
            title: "Staff",
            description: "Manage employee details and roles.",
            icon: Users,
            link: "/accounts/staff",
            disabled: false,
        },
        {
            title: "Attendance",
            description: "Track and manage employee attendance.",
            icon: ClipboardCheck,
            link: "/accounts/attendance",
            disabled: false,
        },
        {
            title: "Salary Advance",
            description: "Handle employee salary advance requests.",
            icon: HandCoins,
            link: "/accounts/salary-advance",
            disabled: false,
        },
        {
            title: "Salary Sheet",
            description: "Generate and manage monthly salary sheets.",
            icon: ClipboardList,
            link: "/accounts/salary-sheet",
            disabled: false,
        },
        {
            title: "Contract Vendors",
            description: "Manage contract supplies and jobs.",
            icon: ReceiptText,
            link: "/accounts/contract-vendors",
            disabled: false,
        },
        {
            title: "Vehicle Payment",
            description: "Manage vehicle-related payments.",
            icon: BadgeIndianRupee,
            link: "/accounts/vehicle-payment",
            disabled: false,
        },
        {
            title: "Contract Vendor Payments",
            description: "Track payments for contract vendors.",
            icon: BadgeIndianRupee,
            link: "/accounts/vendor-payments",
            disabled: false,
        },
        {
            title: "Cash Expenses",
            description: "Track and manage cash expenses.",
            icon: Wallet,
            link: "/accounts/cash-expenses",
            disabled: false,
        },
        {
            title: "Greenpanel",
            description: "Manage Greenpanel related tasks.",
            icon: Factory,
            link: "/accounts/greenpanel",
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
                        title="Accounts Dashboard"
                        description="Manage staff, expenses, and other accounting tasks."
                    />
                    <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                        <Link href="/">
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Home
                        </Link>
                    </Button>
                </div>
                <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-y-8 gap-x-4">
                    {accountSections.map((module) => (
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
