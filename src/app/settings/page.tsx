

"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChevronRight, Palette, FileText, User as UserIcon, Wrench, Weight, Landmark } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { DataMigrationCard } from "@/components/settings/data-migration-card";

export default function SettingsPage() {
    const { userDetails, setIsNavigating } = useAuth();
    const isManagerOrAdmin = userDetails?.role === 'Manager' || userDetails?.role === 'Admin';
    const isAdmin = userDetails?.role === 'Admin';

    const settingsModules = [
        {
            title: "Account",
            description: "Manage your personal information and preferences.",
            icon: UserIcon,
            href: "/settings/account",
            adminOnly: false,
        },
        {
            title: "Appearance",
            description: "Customize the look and feel of the application.",
            icon: Palette,
            href: "/settings/appearance",
            adminOnly: false,
        },
        {
            title: "Product Variables",
            description: "Manage the options available in the order form.",
            icon: Wrench,
            href: "/settings/products",
            adminOnly: true,
        },
        {
            title: "Board Weight",
            description: "Configure the weight for each board combination.",
            icon: Weight,
            href: "/settings/board-weight",
            adminOnly: false,
        },
        {
            title: "Account Settings",
            description: "Manage salary advance limits, expense categories, and ID proofs.",
            icon: Landmark,
            href: "/settings/account-settings",
            adminOnly: true,
        },
        {
            title: "Documents",
            description: "Manage shared company documents like catalogues and price lists.",
            icon: FileText,
            href: "/settings/documents",
            adminOnly: true,
        },
    ];

    const visibleModules = settingsModules.filter(module => {
        if (module.adminOnly) {
            return isAdmin;
        }
        return isManagerOrAdmin || !module.adminOnly;
    });

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title="Settings" description="Manage your application settings." />

                {visibleModules.map((module) => (
                    <Card key={module.title}>
                        <CardHeader>
                            <CardTitle>{module.title}</CardTitle>
                            <CardDescription>
                                {module.description}
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Link href={module.href} className="block" onClick={() => setIsNavigating(true)}>
                                <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 h-full">
                                    <div className="flex items-center gap-4">
                                        <module.icon className="h-6 w-6 text-primary" />
                                        <div>
                                            <p className="font-semibold">Manage {module.title}</p>
                                            <p className="text-sm text-muted-foreground">Customize your settings</p>
                                        </div>
                                    </div>
                                    <Button variant="ghost" size="icon">
                                        <ChevronRight className="h-5 w-5" />
                                    </Button>
                                </div>
                            </Link>
                        </CardContent>
                    </Card>
                ))}

                {isAdmin && <DataMigrationCard />}
            </div>
        </MainLayout>
    );
}
