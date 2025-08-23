
"use client";

import { MainLayout } from "@/components/layout/main-layout";
import { ModuleCard } from "@/components/module-card";
import { PageHeader } from "@/components/layout/page-header";
import { Users, Wallet, ClipboardCheck, HandCoins, ClipboardList } from "lucide-react";

export default function AccountsDashboardPage() {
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
            link: "#",
            disabled: true,
        },
        {
            title: "Cash Expenses",
            description: "Track and manage cash expenses.",
            icon: Wallet,
            link: "#",
            disabled: true,
        },
    ];

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader 
                    title="Accounts Dashboard"
                    description="Manage staff, expenses, and other accounting tasks."
                />
                <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-y-8 gap-x-4">
                    {accountSections.map((module) => (
                        <ModuleCard key={module.title} {...module} />
                    ))}
                </div>
            </div>
        </MainLayout>
    );
}
