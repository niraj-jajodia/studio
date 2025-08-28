
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Loader2, ArrowLeft, Flame, HardHat, Droplets } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ContractVendor, FirewoodSupply } from "@/lib/types";
import { getContractVendors, getFirewoodSupplies } from "@/data/contract-vendor-data";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type VendorWithPendingPayments<T> = {
    vendor: ContractVendor;
    payments: T[];
    totalPending: number;
}

export default function VendorPaymentsPage() {
    const { setIsNavigating } = useAuth();
    const [firewoodVendors, setFirewoodVendors] = React.useState<VendorWithPendingPayments<FirewoodSupply>[]>([]);
    const [loading, setLoading] = React.useState(true);
    const { toast } = useToast();

    React.useEffect(() => {
        const fetchVendorData = async () => {
            setLoading(true);
            try {
                const [allVendors, allFirewoodSupplies] = await Promise.all([
                    getContractVendors(),
                    getFirewoodSupplies()
                ]);

                // Process Firewood Vendors
                const firewoodVendorData = allVendors
                    .filter(v => v.vendorType === 'Firewood')
                    .map(vendor => {
                        const payments = allFirewoodSupplies.filter(s => s.vendorId === vendor.id && s.paymentStatus === 'Pending');
                        const totalPending = payments.reduce((sum, p) => sum + p.pendingPayment, 0);
                        return { vendor, payments, totalPending };
                    })
                    .filter(v => v.totalPending > 0);
                
                setFirewoodVendors(firewoodVendorData);

                // Placeholder for other vendor types
                // setLoadingVendors(...)
                // setWaterCanVendors(...)

            } catch (error) {
                toast({
                    title: "Error fetching data",
                    description: "Could not load vendor payment information.",
                    variant: "destructive"
                });
            } finally {
                setLoading(false);
            }
        };
        fetchVendorData();
    }, [toast]);

    const renderFirewoodList = () => (
        <Accordion type="multiple" className="w-full space-y-2">
            {firewoodVendors.map(({ vendor, payments, totalPending }) => (
                <AccordionItem value={vendor.id} key={vendor.id} className="border rounded-md px-4">
                    <AccordionTrigger className="hover:no-underline">
                        <div className="flex justify-between items-center w-full">
                            <span className="font-semibold text-primary">{vendor.name}</span>
                            <span className="font-bold text-destructive pr-4 text-right w-32">₹{totalPending.toLocaleString()}</span>
                        </div>
                    </AccordionTrigger>
                    <AccordionContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Total Cost</TableHead>
                                    <TableHead className="text-right">Pending Amount</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {payments.map(payment => (
                                    <TableRow key={payment.id}>
                                        <TableCell>{format(new Date(payment.date), 'PPP')}</TableCell>
                                        <TableCell>₹{payment.totalCost.toLocaleString()}</TableCell>
                                        <TableCell className="text-right font-medium">₹{payment.pendingPayment.toLocaleString()}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </AccordionContent>
                </AccordionItem>
            ))}
        </Accordion>
    );
    
    const renderComingSoon = (vendorType: string) => (
         <div className="text-center p-8 text-muted-foreground">
            Payment tracking for {vendorType} is coming soon.
        </div>
    )

    if (loading) {
        return (
            <MainLayout>
                <div className="flex items-center justify-center p-8 h-full">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            </MainLayout>
        );
    }
    
    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Contract Vendor Payments"
                        description="Manage outstanding payments for vendors."
                    />
                    <Button asChild variant="outline">
                        <Link href="/accounts/dashboard">
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Dashboard
                        </Link>
                    </Button>
                </div>

                 <Card>
                    <CardHeader>
                        <CardTitle>Pending Payments</CardTitle>
                        <CardDescription>
                            List of all vendors with payments that are not yet marked as 'Paid'.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Tabs defaultValue="firewood">
                            <TabsList className="grid w-full grid-cols-3">
                                <TabsTrigger value="firewood"><Flame className="mr-2 h-4 w-4"/>Firewood</TabsTrigger>
                                <TabsTrigger value="loading"><HardHat className="mr-2 h-4 w-4"/>Loading/Unloading</TabsTrigger>
                                <TabsTrigger value="water"><Droplets className="mr-2 h-4 w-4"/>Water Can</TabsTrigger>
                            </TabsList>
                            <TabsContent value="firewood" className="pt-4">
                                {firewoodVendors.length === 0 ? (
                                    <div className="text-center p-8 text-muted-foreground">No pending firewood payments found.</div>
                                ) : renderFirewoodList()}
                            </TabsContent>
                             <TabsContent value="loading" className="pt-4">
                                {renderComingSoon("Loading/Unloading")}
                            </TabsContent>
                             <TabsContent value="water" className="pt-4">
                                {renderComingSoon("Water Can Supply")}
                            </TabsContent>
                        </Tabs>
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    )
}
