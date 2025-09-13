
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Loader2, ArrowLeft, Flame, HardHat, Droplets, CheckCircle, IndianRupee } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ContractVendor, FirewoodSupply, WaterCanSupply, LoadingUnloadingJob } from "@/lib/types";
import { getContractVendors, getFirewoodSupplies, updateFirewoodPaymentStatus, batchUpdateFirewoodPaymentStatus, getWaterCanSupplies, updateWaterCanPaymentStatus, batchUpdateWaterCanPaymentStatus, getLoadingUnloadingJobs, updateLoadingUnloadingPaymentStatus, batchUpdateLoadingUnloadingPaymentStatus } from "@/data/contract-vendor-data";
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
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

type VendorWithPendingPayments<T> = {
    vendor: ContractVendor;
    payments: T[];
    totalPending: number;
}

const paymentStatusColors: Record<string, string> = {
    'Pending': "border-yellow-500 text-yellow-500",
    'Approved': "border-blue-500 text-blue-500",
    'Paid': "border-green-500 text-green-500",
};


export default function VendorPaymentsPage() {
    const { userDetails, setIsNavigating } = useAuth();
    const [firewoodVendors, setFirewoodVendors] = React.useState<VendorWithPendingPayments<FirewoodSupply>[]>([]);
    const [waterCanVendors, setWaterCanVendors] = React.useState<VendorWithPendingPayments<WaterCanSupply>[]>([]);
    const [loadingUnloadingVendors, setLoadingUnloadingVendors] = React.useState<VendorWithPendingPayments<LoadingUnloadingJob>[]>([]);
    
    const [loading, setLoading] = React.useState(true);
    const [selectedFirewoodPayments, setSelectedFirewoodPayments] = React.useState<Record<string, boolean>>({});
    const [selectedWaterCanPayments, setSelectedWaterCanPayments] = React.useState<Record<string, boolean>>({});
    const [selectedLoadingUnloadingPayments, setSelectedLoadingUnloadingPayments] = React.useState<Record<string, boolean>>({});
    const { toast } = useToast();
    
    const isAdmin = userDetails?.role === 'Admin';


    const fetchVendorData = React.useCallback(async () => {
        setLoading(true);
        try {
            const [allVendors, allFirewoodSupplies, allWaterCanSupplies, allLoadingUnloadingJobs] = await Promise.all([
                getContractVendors(),
                getFirewoodSupplies(),
                getWaterCanSupplies(),
                getLoadingUnloadingJobs(),
            ]);

            const firewoodVendorData = allVendors
                .filter(v => v.vendorType === 'Firewood')
                .map(vendor => {
                    const payments = allFirewoodSupplies.filter(s => s.vendorId === vendor.id && s.paymentStatus !== 'Paid');
                    const totalPending = payments.reduce((sum, p) => sum + p.pendingPayment, 0);
                    return { vendor, payments, totalPending };
                })
                .filter(v => v.totalPending > 0);
            
            setFirewoodVendors(firewoodVendorData);

            const waterCanVendorData = allVendors
                .filter(v => v.vendorType === 'Water Can')
                .map(vendor => {
                    const payments = allWaterCanSupplies.filter(s => s.vendorId === vendor.id && s.paymentStatus !== 'Paid');
                    const totalPending = payments.reduce((sum, p) => sum + p.pendingPayment, 0);
                    return { vendor, payments, totalPending };
                })
                .filter(v => v.totalPending > 0);

            setWaterCanVendors(waterCanVendorData);
            
             const loadingUnloadingVendorData = allVendors
                .filter(v => v.vendorType === 'Loading/Unloading')
                .map(vendor => {
                    const payments = allLoadingUnloadingJobs.filter(s => s.vendorId === vendor.id && s.paymentStatus !== 'Paid');
                    const totalPending = payments.reduce((sum, p) => sum + p.pendingPayment, 0);
                    return { vendor, payments, totalPending };
                })
                .filter(v => v.totalPending > 0);

            setLoadingUnloadingVendors(loadingUnloadingVendorData);

        } catch (error) {
            toast({
                title: "Error fetching data",
                description: "Could not load vendor payment information.",
                variant: "destructive"
            });
        } finally {
            setLoading(false);
        }
    }, [toast]);
    
    React.useEffect(() => {
        fetchVendorData();
    }, [fetchVendorData]);
    
    const handleFirewoodStatusUpdate = async (supplyId: string, status: 'Approved' | 'Paid') => {
        try {
            await updateFirewoodPaymentStatus(supplyId, status);
            toast({ title: "Success", description: `Payment status updated to ${status}.`});
            fetchVendorData();
        } catch (error) {
             toast({ title: "Error", description: "Failed to update status.", variant: "destructive" });
        }
    };
    
    const handleBulkFirewoodDisburse = async () => {
        const paymentsToUpdate = Object.keys(selectedFirewoodPayments).filter(id => selectedFirewoodPayments[id]);
        if (paymentsToUpdate.length === 0) {
            toast({ title: "No payments selected", description: "Please select approved payments to disburse.", variant: "destructive" });
            return;
        }

        try {
            await batchUpdateFirewoodPaymentStatus(paymentsToUpdate, 'Paid');
            toast({ title: "Success", description: `${paymentsToUpdate.length} payment(s) marked as Paid.` });
            setSelectedFirewoodPayments({});
            fetchVendorData();
        } catch (error) {
            toast({ title: "Error", description: "Failed to disburse selected payments.", variant: "destructive" });
        }
    };

    const handleWaterCanStatusUpdate = async (supplyId: string, status: 'Approved' | 'Paid') => {
        try {
            await updateWaterCanPaymentStatus(supplyId, status);
            toast({ title: "Success", description: `Payment status updated to ${status}.`});
            fetchVendorData();
        } catch (error) {
             toast({ title: "Error", description: "Failed to update status.", variant: "destructive" });
        }
    };
    
    const handleBulkWaterCanDisburse = async () => {
        const paymentsToUpdate = Object.keys(selectedWaterCanPayments).filter(id => selectedWaterCanPayments[id]);
        if (paymentsToUpdate.length === 0) {
            toast({ title: "No payments selected", description: "Please select approved payments to disburse.", variant: "destructive" });
            return;
        }

        try {
            await batchUpdateWaterCanPaymentStatus(paymentsToUpdate, 'Paid');
            toast({ title: "Success", description: `${paymentsToUpdate.length} payment(s) marked as Paid.` });
            setSelectedWaterCanPayments({});
            fetchVendorData();
        } catch (error) {
            toast({ title: "Error", description: "Failed to disburse selected payments.", variant: "destructive" });
        }
    };
    
    const handleLoadingUnloadingStatusUpdate = async (jobId: string, status: 'Approved' | 'Paid') => {
        try {
            await updateLoadingUnloadingPaymentStatus(jobId, status);
            toast({ title: "Success", description: `Payment status updated to ${status}.`});
            fetchVendorData();
        } catch (error) {
             toast({ title: "Error", description: "Failed to update status.", variant: "destructive" });
        }
    };

    const handleBulkLoadingUnloadingDisburse = async () => {
        const paymentsToUpdate = Object.keys(selectedLoadingUnloadingPayments).filter(id => selectedLoadingUnloadingPayments[id]);
        if (paymentsToUpdate.length === 0) {
            toast({ title: "No payments selected", description: "Please select approved payments to disburse.", variant: "destructive" });
            return;
        }

        try {
            await batchUpdateLoadingUnloadingPaymentStatus(paymentsToUpdate, 'Paid');
            toast({ title: "Success", description: `${paymentsToUpdate.length} payment(s) marked as Paid.` });
            setSelectedLoadingUnloadingPayments({});
            fetchVendorData();
        } catch (error) {
            toast({ title: "Error", description: "Failed to disburse selected payments.", variant: "destructive" });
        }
    };


    const renderFirewoodList = () => (
        <Accordion type="multiple" className="w-full space-y-2">
            {firewoodVendors.map(({ vendor, payments, totalPending }) => (
                <AccordionItem value={vendor.id} key={vendor.id} className="border rounded-md px-4">
                    <AccordionTrigger className="hover:no-underline">
                        <div className="flex justify-between items-center w-full">
                            <span className="font-semibold text-primary">{vendor.name}</span>
                            <span className="font-bold text-destructive pr-4 text-right w-32">₹{totalPending.toLocaleString('en-IN')}</span>
                        </div>
                    </AccordionTrigger>
                    <AccordionContent>
                        {isAdmin && <div className="flex justify-end mb-2">
                            <Button size="sm" onClick={handleBulkFirewoodDisburse}>
                                <IndianRupee className="mr-2 h-4 w-4"/>
                                Pay Selected
                            </Button>
                        </div>}
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    {isAdmin && <TableHead className="w-12"></TableHead>}
                                    <TableHead>Date</TableHead>
                                    <TableHead>Total Cost</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Pending Amount</TableHead>
                                    {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {payments.map(payment => (
                                    <TableRow key={payment.id}>
                                         {isAdmin && <TableCell>
                                            <Checkbox 
                                                disabled={payment.paymentStatus !== 'Approved'}
                                                checked={selectedFirewoodPayments[payment.id]}
                                                onCheckedChange={(checked) => setSelectedFirewoodPayments(prev => ({ ...prev, [payment.id]: !!checked }))}
                                            />
                                        </TableCell>}
                                        <TableCell>{format(new Date(payment.date), 'PPP')}</TableCell>
                                        <TableCell>₹{payment.totalCost.toLocaleString('en-IN')}</TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className={cn("capitalize text-xs", paymentStatusColors[payment.paymentStatus])}>
                                                {payment.paymentStatus}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right font-medium">₹{payment.pendingPayment.toLocaleString('en-IN')}</TableCell>
                                        {isAdmin && <TableCell className="text-right space-x-1">
                                            {payment.paymentStatus === 'Pending' && (
                                                <Button size="icon" variant="ghost" onClick={() => handleFirewoodStatusUpdate(payment.id, 'Approved')}>
                                                    <CheckCircle className="h-4 w-4 text-green-600"/>
                                                </Button>
                                            )}
                                            {payment.paymentStatus === 'Approved' && (
                                                <Button size="icon" variant="ghost" onClick={() => handleFirewoodStatusUpdate(payment.id, 'Paid')}>
                                                    <IndianRupee className="h-4 w-4 text-blue-600"/>
                                                </Button>
                                            )}
                                        </TableCell>}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </AccordionContent>
                </AccordionItem>
            ))}
        </Accordion>
    );

    const renderWaterCanList = () => (
        <Accordion type="multiple" className="w-full space-y-2">
            {waterCanVendors.map(({ vendor, payments, totalPending }) => (
                <AccordionItem value={vendor.id} key={vendor.id} className="border rounded-md px-4">
                    <AccordionTrigger className="hover:no-underline">
                        <div className="flex justify-between items-center w-full">
                            <span className="font-semibold text-primary">{vendor.name}</span>
                            <span className="font-bold text-destructive pr-4 text-right w-32">₹{totalPending.toLocaleString('en-IN')}</span>
                        </div>
                    </AccordionTrigger>
                    <AccordionContent>
                        {isAdmin && <div className="flex justify-end mb-2">
                            <Button size="sm" onClick={handleBulkWaterCanDisburse}>
                                <IndianRupee className="mr-2 h-4 w-4"/>
                                Pay Selected
                            </Button>
                        </div>}
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    {isAdmin && <TableHead className="w-12"></TableHead>}
                                    <TableHead>Date</TableHead>
                                    <TableHead>Total Cost</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Pending Amount</TableHead>
                                    {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {payments.map(payment => (
                                    <TableRow key={payment.id}>
                                         {isAdmin && <TableCell>
                                            <Checkbox 
                                                disabled={payment.paymentStatus !== 'Approved'}
                                                checked={selectedWaterCanPayments[payment.id]}
                                                onCheckedChange={(checked) => setSelectedWaterCanPayments(prev => ({ ...prev, [payment.id]: !!checked }))}
                                            />
                                        </TableCell>}
                                        <TableCell>{format(new Date(payment.date), 'PPP')}</TableCell>
                                        <TableCell>₹{payment.totalCost.toLocaleString('en-IN')}</TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className={cn("capitalize text-xs", paymentStatusColors[payment.paymentStatus])}>
                                                {payment.paymentStatus}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right font-medium">₹{payment.pendingPayment.toLocaleString('en-IN')}</TableCell>
                                        {isAdmin && <TableCell className="text-right space-x-1">
                                            {payment.paymentStatus === 'Pending' && (
                                                <Button size="icon" variant="ghost" onClick={() => handleWaterCanStatusUpdate(payment.id, 'Approved')}>
                                                    <CheckCircle className="h-4 w-4 text-green-600"/>
                                                </Button>
                                            )}
                                            {payment.paymentStatus === 'Approved' && (
                                                <Button size="icon" variant="ghost" onClick={() => handleWaterCanStatusUpdate(payment.id, 'Paid')}>
                                                    <IndianRupee className="h-4 w-4 text-blue-600"/>
                                                </Button>
                                            )}
                                        </TableCell>}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </AccordionContent>
                </AccordionItem>
            ))}
        </Accordion>
    );
    
    const renderLoadingUnloadingList = () => (
        <Accordion type="multiple" className="w-full space-y-2">
            {loadingUnloadingVendors.map(({ vendor, payments, totalPending }) => (
                <AccordionItem value={vendor.id} key={vendor.id} className="border rounded-md px-4">
                    <AccordionTrigger className="hover:no-underline">
                        <div className="flex justify-between items-center w-full">
                            <span className="font-semibold text-primary">{vendor.name}</span>
                            <span className="font-bold text-destructive pr-4 text-right w-32">₹{totalPending.toLocaleString('en-IN')}</span>
                        </div>
                    </AccordionTrigger>
                    <AccordionContent>
                        {isAdmin && <div className="flex justify-end mb-2">
                            <Button size="sm" onClick={handleBulkLoadingUnloadingDisburse}>
                                <IndianRupee className="mr-2 h-4 w-4"/>
                                Pay Selected
                            </Button>
                        </div>}
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    {isAdmin && <TableHead className="w-12"></TableHead>}
                                    <TableHead>Date</TableHead>
                                    <TableHead>Total Cost</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Pending Amount</TableHead>
                                    {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {payments.map(payment => (
                                    <TableRow key={payment.id}>
                                         {isAdmin && <TableCell>
                                            <Checkbox 
                                                disabled={payment.paymentStatus !== 'Approved'}
                                                checked={selectedLoadingUnloadingPayments[payment.id]}
                                                onCheckedChange={(checked) => setSelectedLoadingUnloadingPayments(prev => ({ ...prev, [payment.id]: !!checked }))}
                                            />
                                        </TableCell>}
                                        <TableCell>{format(new Date(payment.date), 'PPP')}</TableCell>
                                        <TableCell>₹{payment.totalCost.toLocaleString('en-IN')}</TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className={cn("capitalize text-xs", paymentStatusColors[payment.paymentStatus])}>
                                                {payment.paymentStatus}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right font-medium">₹{payment.pendingPayment.toLocaleString('en-IN')}</TableCell>
                                        {isAdmin && <TableCell className="text-right space-x-1">
                                            {payment.paymentStatus === 'Pending' && (
                                                <Button size="icon" variant="ghost" onClick={() => handleLoadingUnloadingStatusUpdate(payment.id, 'Approved')}>
                                                    <CheckCircle className="h-4 w-4 text-green-600"/>
                                                </Button>
                                            )}
                                            {payment.paymentStatus === 'Approved' && (
                                                <Button size="icon" variant="ghost" onClick={() => handleLoadingUnloadingStatusUpdate(payment.id, 'Paid')}>
                                                    <IndianRupee className="h-4 w-4 text-blue-600"/>
                                                </Button>
                                            )}
                                        </TableCell>}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </AccordionContent>
                </AccordionItem>
            ))}
        </Accordion>
    );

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
                                {loadingUnloadingVendors.length === 0 ? (
                                    <div className="text-center p-8 text-muted-foreground">No pending Loading/Unloading payments found.</div>
                                ) : renderLoadingUnloadingList()}
                            </TabsContent>
                             <TabsContent value="water" className="pt-4">
                                {waterCanVendors.length === 0 ? (
                                    <div className="text-center p-8 text-muted-foreground">No pending water can payments found.</div>
                                ) : renderWaterCanList()}
                            </TabsContent>
                        </Tabs>
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    )
}
