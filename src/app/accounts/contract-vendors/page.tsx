
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, HardHat, Flame, Droplets } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";

export default function ContractVendorsPage() {
    const { setIsNavigating } = useAuth();
    
    const vendorTypes = [
        { name: "Firewood", description: "Manage all firewood supply entries.", link: "/accounts/contract-vendors/firewood", icon: Flame },
        { name: "Loading/Unloading", description: "Track all labor-related job entries.", link: "/accounts/contract-vendors/loading-unloading", icon: HardHat },
        { name: "Water Can Supply", description: "Log all water can supply records.", link: "/accounts/contract-vendors/water-can", icon: Droplets },
    ];

    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                 <div className="flex items-start justify-between flex-wrap gap-4">
                    <PageHeader
                        title="Contract Vendors"
                        description="Manage jobs and supplies from contract vendors."
                    />
                    <div className="flex gap-2">
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href="/accounts/dashboard">
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back to Dashboard
                            </Link>
                        </Button>
                        <Button asChild onClick={() => setIsNavigating(true)}>
                            <Link href="/accounts/contract-vendors/manage">
                                <HardHat className="mr-2 h-4 w-4" />
                                Manage Vendors
                            </Link>
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                     {vendorTypes.map(vendor => (
                         <Link href={vendor.link} key={vendor.name} onClick={() => setIsNavigating(true)} className={vendor.link === '#' ? 'pointer-events-none' : ''}>
                             <Card className="hover:border-primary transition-colors h-full">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <vendor.icon className="h-5 w-5 text-primary" />
                                        {vendor.name}
                                    </CardTitle>
                                    <CardDescription>{vendor.description}</CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <p className="text-sm text-muted-foreground">{vendor.link === '#' ? "Coming soon." : "No entries found."}</p>
                                </CardContent>
                             </Card>
                         </Link>
                     ))}
                </div>
            </div>
        </MainLayout>
    );
}
