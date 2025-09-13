
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Loader2, ArrowLeft, ChevronsUpDown, Info, CheckCircle, IndianRupee, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Vehicle, PendingPayment, DispatchPlan } from "@/lib/types";
import { getVehicles, updatePendingPaymentStatus, batchUpdatePendingPaymentStatus } from "@/data/vehicle-data";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { cn } from "@/lib/utils";
import { getDispatchPlanById } from "@/data/dispatch-data";
import { format } from "date-fns";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";

const statusColors: Record<PendingPayment['status'], string> = {
    'Pending': "border-yellow-500 text-yellow-500",
    'Approved': "border-blue-500 text-blue-500",
    'Paid': "border-green-500 text-green-500",
};

export default function VehiclePaymentPage() {
    const { setIsNavigating, userDetails } = useAuth();
    const [vehicles, setVehicles] = React.useState<Vehicle[]>([]);
    const [loading, setLoading] = React.useState(true);
    const { toast } = useToast();
    const [selectedVehicle, setSelectedVehicle] = React.useState<Vehicle | null>(null);
    const [selectedDispatch, setSelectedDispatch] = React.useState<DispatchPlan | null>(null);
    const [selectedPayments, setSelectedPayments] = React.useState<Record<string, boolean>>({}); // { dispatchId: true }
    
    const isAdmin = userDetails?.role === 'Admin';

    const fetchVehicleData = React.useCallback(async () => {
        setLoading(true);
        try {
            const allVehicles = await getVehicles();
            const vehiclesWithPending = allVehicles.filter(v => v.pendingPayments && Object.values(v.pendingPayments).some(p => p.status !== 'Paid'));
            setVehicles(vehiclesWithPending);
        } catch (error) {
            toast({
                title: "Error fetching vehicles",
                description: "Could not load the vehicle list. Please try again.",
                variant: "destructive"
            });
        } finally {
            setLoading(false);
        }
    }, [toast]);


    React.useEffect(() => {
        fetchVehicleData();
    }, [fetchVehicleData]);

    const handleDispatchIdClick = async (dispatchId: string) => {
        const vehicleForDispatch = vehicles.find(v => v.pendingPayments && v.pendingPayments[dispatchId]);
        if (!vehicleForDispatch) return;

        const dispatchDate = Object.values(vehicleForDispatch.pendingPayments!)[0].dispatchDate;
        if (!dispatchDate) {
             toast({ title: "Error", description: "Dispatch date not found for this payment.", variant: "destructive"});
            return;
        }

        const plan = await getDispatchPlanById(dispatchDate, dispatchId);
        if (plan) {
            setSelectedDispatch(plan);
        } else {
             toast({ title: "Error", description: "Could not fetch dispatch details.", variant: "destructive"});
        }
    };
    
    const handleStatusUpdate = async (vehicle: Vehicle, dispatchId: string, status: 'Approved' | 'Paid') => {
        try {
            await updatePendingPaymentStatus(vehicle.vehicleNumber, dispatchId, status);
            toast({ title: "Success", description: `Payment status updated to ${status}.` });
            fetchVehicleData();
        } catch (error) {
            toast({ title: "Error", description: "Failed to update payment status.", variant: "destructive" });
        }
    };

    const handleBulkDisburse = async (vehicle: Vehicle) => {
        const paymentsToUpdate = Object.keys(selectedPayments).filter(id => selectedPayments[id]);
        if (paymentsToUpdate.length === 0) {
            toast({ title: "No payments selected", description: "Please select approved payments to disburse.", variant: "destructive" });
            return;
        }
        
        try {
            await batchUpdatePendingPaymentStatus(vehicle.vehicleNumber, paymentsToUpdate, 'Paid');
            toast({ title: "Success", description: `${paymentsToUpdate.length} payment(s) marked as Paid.` });
            setSelectedPayments({});
            fetchVehicleData();
        } catch (error) {
             toast({ title: "Error", description: "Failed to disburse selected payments.", variant: "destructive" });
        }
    };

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
             {selectedVehicle && (
                <Dialog open={!!selectedVehicle} onOpenChange={() => setSelectedVehicle(null)}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>{selectedVehicle.vehicleNumber}</DialogTitle>
                            <DialogDescription>{selectedVehicle.ownerName} ({selectedVehicle.ownerType})</DialogDescription>
                        </DialogHeader>
                        <div className="text-sm">
                            <p><strong>Contact:</strong> {selectedVehicle.ownerContactNumber || 'N/A'}</p>
                            <p><strong>Vehicle Type:</strong> {selectedVehicle.vehicleType}</p>
                            <h4 className="font-semibold mt-4 mb-2">Bank Details</h4>
                            <p><strong>A/C Holder:</strong> {selectedVehicle.ownerBankDetails?.accountHolderName || 'N/A'}</p>
                            <p><strong>Bank:</strong> {selectedVehicle.ownerBankDetails?.bankName || 'N/A'}</p>
                            <p><strong>A/C No:</strong> {selectedVehicle.ownerBankDetails?.accountNumber || 'N/A'}</p>
                            <p><strong>IFSC:</strong> {selectedVehicle.ownerBankDetails?.ifscCode || 'N/A'}</p>
                        </div>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setSelectedVehicle(null)}>Close</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
            {selectedDispatch && (
                <Dialog open={!!selectedDispatch} onOpenChange={() => setSelectedDispatch(null)}>
                    <DialogContent className="max-w-2xl">
                         <DialogHeader>
                            <DialogTitle>Dispatch Plan #{selectedDispatch.id.substring(0,6)}...</DialogTitle>
                            <DialogDescription>Details for dispatch on {format(new Date(selectedDispatch.dispatchDate), 'PPP')}</DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-4">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-sm">Invoice Number(s):</span>
                                {selectedDispatch.invoiceNumbers && selectedDispatch.invoiceNumbers.length > 0 ? (
                                    selectedDispatch.invoiceNumbers.map((num, i) => <Badge key={i} variant="secondary">{num}</Badge>)
                                ) : <Badge variant="destructive">N/A</Badge>}
                            </div>
                             <div className="space-y-2 text-sm">
                                 <h4 className="font-semibold">Loading Slips & Invoices</h4>
                                {selectedDispatch.loadingSlips?.map(s => <div key={s.name}><a href={s.url} className="text-primary underline" target="_blank" rel="noopener noreferrer">{s.name}</a></div>)}
                                {selectedDispatch.invoices?.map(i => <div key={i.name}><a href={i.url} className="text-primary underline" target="_blank" rel="noopener noreferrer">{i.name}</a></div>)}
                             </div>
                            <Table>
                                <TableHeader><TableRow><TableHead>Customer</TableHead><TableHead>Item</TableHead><TableHead className="text-right">Qty</TableHead></TableRow></TableHeader>
                                <TableBody>
                                    {selectedDispatch.items.map(item => (
                                        <TableRow key={item.item.id}>
                                            <TableCell>{item.customerName}</TableCell>
                                            <TableCell>{item.item.boardType} {item.item.thickness}mm {item.item.size}ft</TableCell>
                                            <TableCell className="text-right">{item.item.quantity.toLocaleString('en-IN')}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                         <DialogFooter>
                            <Button variant="outline" onClick={() => setSelectedDispatch(null)}>Close</Button>
                         </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Vehicle Payments"
                        description="Manage outstanding payments for vehicles."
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
                            List of all vehicles with payments that are not yet marked as 'Paid'.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                       {vehicles.length === 0 ? (
                            <div className="text-center p-8 text-muted-foreground">
                                No pending vehicle payments found.
                            </div>
                       ) : (
                           <Accordion type="multiple" className="w-full space-y-2">
                                {vehicles.map(vehicle => {
                                    const pendingPayments = Object.entries(vehicle.pendingPayments || {}).map(([id, payment]) => ({id, ...payment})).filter(p => p.status !== 'Paid');
                                    const totalPending = pendingPayments.reduce((sum, payment) => sum + (payment.amount || 0), 0);
                                    
                                    if(totalPending <= 0) return null;

                                    return (
                                         <AccordionItem value={vehicle.vehicleNumber} key={vehicle.vehicleNumber} className="border rounded-md px-4">
                                            <AccordionTrigger className="hover:no-underline">
                                                <div className="flex justify-between items-center w-full">
                                                    <div className="flex items-center gap-2 flex-1">
                                                         <span 
                                                            className={cn("p-0 h-auto font-semibold text-primary underline-offset-4 hover:underline")}
                                                            onClick={(e) => { e.stopPropagation(); setSelectedVehicle(vehicle);}}
                                                          >
                                                            {vehicle.vehicleNumber}
                                                         </span>
                                                        <span className="text-sm text-muted-foreground">{vehicle.ownerName}</span>
                                                    </div>
                                                    <span className="font-bold text-destructive pr-4 text-right w-32">₹{totalPending.toLocaleString('en-IN')}</span>
                                                </div>
                                            </AccordionTrigger>
                                            <AccordionContent>
                                                {isAdmin && <div className="flex justify-end mb-2">
                                                    <Button size="sm" onClick={() => handleBulkDisburse(vehicle)}>
                                                        <IndianRupee className="mr-2 h-4 w-4"/>
                                                        Pay Selected
                                                    </Button>
                                                </div>}
                                                <Table>
                                                    <TableHeader>
                                                        <TableRow>
                                                            {isAdmin && <TableHead className="w-12"></TableHead>}
                                                            <TableHead>Dispatch ID</TableHead>
                                                            <TableHead>Status</TableHead>
                                                            <TableHead className="text-right">Pending Amount</TableHead>
                                                            {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody>
                                                        {pendingPayments.map(payment => (
                                                            <TableRow key={payment.id}>
                                                                {isAdmin && <TableCell>
                                                                    <Checkbox 
                                                                        disabled={payment.status !== 'Approved'}
                                                                        checked={selectedPayments[payment.id]}
                                                                        onCheckedChange={(checked) => setSelectedPayments(prev => ({ ...prev, [payment.id]: !!checked }))}
                                                                    />
                                                                </TableCell>}
                                                                <TableCell>
                                                                    <Button variant="link" className="p-0 h-auto font-mono text-xs" onClick={() => handleDispatchIdClick(payment.id)}>{payment.id.substring(0, 8)}...</Button>
                                                                </TableCell>
                                                                <TableCell>
                                                                     <Badge variant="outline" className={cn("capitalize text-xs", statusColors[payment.status])}>
                                                                        {payment.status}
                                                                    </Badge>
                                                                </TableCell>
                                                                <TableCell className="text-right font-medium">₹{(payment.amount || 0).toLocaleString('en-IN')}</TableCell>
                                                                {isAdmin && <TableCell className="text-right space-x-1">
                                                                     {payment.status === 'Pending' && (
                                                                        <Button size="icon" variant="ghost" onClick={() => handleStatusUpdate(vehicle, payment.id, 'Approved')}>
                                                                            <CheckCircle className="h-4 w-4 text-green-600"/>
                                                                        </Button>
                                                                     )}
                                                                     {payment.status === 'Approved' && (
                                                                         <Button size="icon" variant="ghost" onClick={() => handleStatusUpdate(vehicle, payment.id, 'Paid')}>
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
                                    );
                                })}
                           </Accordion>
                       )}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
