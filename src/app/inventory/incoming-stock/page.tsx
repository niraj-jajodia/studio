
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Warehouse, ScrollText, Beaker, Layers } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";

export default function IncomingStockPage() {
    const { setIsNavigating } = useAuth();
    
    const supplyTypes = [
        { name: "Raw Board", description: "Log new supplies of raw boards.", link: "/inventory/incoming-stock/raw-board", icon: Warehouse, disabled: false },
        { name: "Paper Roll", description: "Track new consignments of paper rolls.", link: "/inventory/incoming-stock/paper-roll", icon: ScrollText, disabled: false },
        { name: "Chemicals", description: "Record incoming chemical supplies.", link: "/inventory/incoming-stock/chemical", icon: Beaker, disabled: false },
        { name: "PVC", description: "Manage new supplies of PVC materials.", link: "/inventory/incoming-stock/pvc", icon: Layers, disabled: false },
    ];

    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                 <div className="flex items-start justify-between flex-wrap gap-4">
                    <PageHeader
                        title="Incoming Stock"
                        description="Select a category to log new supplies."
                    />
                    <div className="flex gap-2">
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href="/inventory">
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back to Inventory
                            </Link>
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                     {supplyTypes.map(supply => (
                         <Link href={supply.link} key={supply.name} onClick={() => setIsNavigating(true)} className={supply.disabled ? 'pointer-events-none' : ''}>
                             <Card className="hover:border-primary transition-colors h-full">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <supply.icon className="h-5 w-5 text-primary" />
                                        {supply.name}
                                    </CardTitle>
                                    <CardDescription>{supply.description}</CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <p className="text-sm text-muted-foreground">{supply.disabled ? "Coming soon." : "Manage supplies."}</p>
                                </CardContent>
                             </Card>
                         </Link>
                     ))}
                </div>
            </div>
        </MainLayout>
    );
}
