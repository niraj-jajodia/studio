
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { PlusCircle, Loader2, ArrowLeft, HardHat } from "lucide-react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { ContractVendor } from "@/lib/types";
import { getContractVendors } from "@/data/contract-vendor-data";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/context/auth-context";

const typeColors: Record<ContractVendor['vendorType'], string> = {
    'Firewood': 'border-orange-500 text-orange-500',
    'Loading/Unloading': 'border-blue-500 text-blue-500',
    'Water Can': 'border-cyan-500 text-cyan-500',
};

export default function ManageContractVendorsPage() {
    const { setIsNavigating } = useAuth();
    const [vendors, setVendors] = React.useState<ContractVendor[]>([]);
    const [loading, setLoading] = React.useState(true);
    const { toast } = useToast();

    React.useEffect(() => {
        const fetchVendors = async () => {
            try {
                const data = await getContractVendors();
                setVendors(data);
            } catch (error) {
                 toast({
                    title: "Error fetching vendors",
                    description: "Could not load the vendor list. Please try again.",
                    variant: "destructive"
                });
            } finally {
                setLoading(false);
            }
        };
        fetchVendors();
    }, [toast]);

    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                 <div className="flex items-center justify-between">
                    <PageHeader
                        title="Manage Contract Vendors"
                        description={`You have ${vendors.length} vendors.`}
                    />
                    <div className="flex gap-2">
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href="/accounts/contract-vendors">
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back
                            </Link>
                        </Button>
                         <Button asChild onClick={() => setIsNavigating(true)}>
                            <Link href="/accounts/contract-vendors/manage/add">
                                <PlusCircle className="mr-2 h-4 w-4" />
                                Add Vendor
                            </Link>
                        </Button>
                    </div>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center p-8">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : (
                    <Card>
                        <CardContent className="p-0">
                             {vendors.length > 0 ? (
                                <div className="space-y-2 p-4">
                                    {vendors.map(vendor => (
                                        <Link
                                            href={`/accounts/contract-vendors/manage/${vendor.id}`}
                                            key={vendor.id}
                                            className="block"
                                            onClick={() => setIsNavigating(true)}
                                        >
                                            <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50">
                                                <div>
                                                    <p className="font-semibold">{vendor.name}</p>
                                                    <p className="text-sm text-muted-foreground">{vendor.contactNumber}</p>
                                                </div>
                                                <Badge variant="outline" className={typeColors[vendor.vendorType]}>
                                                    {vendor.vendorType}
                                                </Badge>
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                             ) : (
                                <div className="text-center p-8 text-muted-foreground">
                                    No vendors found. Click "Add Vendor" to get started.
                                </div>
                            )}
                        </CardContent>
                    </Card>
                )}
            </div>
        </MainLayout>
    );
}
