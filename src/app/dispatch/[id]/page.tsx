
"use client";

import * as React from "react";
import { useSearchParams, useParams } from "next/navigation";
import { MainLayout } from "@/components/layout/main-layout";
import { getDispatchPlanById } from "@/data/dispatch-data";
import { Order, DispatchPlan } from "@/lib/types";
import { Loader2, ArrowLeft, Truck, FileText } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { format } from "date-fns";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { OrderDetailsModal } from "@/components/orders/order-details-modal";
import { getOrderByIdFirebase } from "@/data/firebase-data";
import { useToast } from "@/hooks/use-toast";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export default function ViewDispatchPage() {
    const params = useParams();
    const searchParams = useSearchParams();
    const { toast } = useToast();
    const id = params.id as string;
    const date = searchParams.get('date');
    const [plan, setPlan] = React.useState<DispatchPlan | null>(null);
    const [loading, setLoading] = React.useState(true);
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);

    React.useEffect(() => {
        if (!id || !date) return;
        const fetchPlan = async () => {
            const formattedDate = format(new Date(date), 'yyyy-MM-dd');
            const fetchedPlan = await getDispatchPlanById(formattedDate, id);
            setPlan(fetchedPlan);
            setLoading(false);
        }
        fetchPlan();
    }, [id, date]);
    
    const handleOrderIdClick = async (orderId: string) => {
        try {
            const order = await getOrderByIdFirebase(orderId);
            if (order) {
                setSelectedOrder(order);
                setIsModalOpen(true);
            } else {
                toast({ title: "Error", description: "Could not find the order details.", variant: "destructive" });
            }
        } catch (error) {
            toast({ title: "Error", description: "Failed to fetch order details.", variant: "destructive" });
        }
    };
    
    if (loading) {
        return <MainLayout><div className="flex justify-center items-center h-full"><Loader2 className="h-8 w-8 animate-spin" /></div></MainLayout>;
    }

    if (!plan) {
        return <MainLayout><div>Dispatch plan not found.</div></MainLayout>;
    }

    const totalQuantity = plan.items.reduce((sum, current) => sum + current.item.quantity, 0);


    return (
        <MainLayout>
             {selectedOrder && (
                 <OrderDetailsModal 
                    order={selectedOrder}
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                />
            )}
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader 
                        title={`Dispatch Plan #${plan.id.substring(0,6)}...`}
                        description={`Details for dispatch on ${format(new Date(plan.dispatchDate), 'PPP')}`}
                    />
                    <Button asChild variant="outline">
                        <Link href="/dispatch/dashboard">
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Dashboard
                        </Link>
                    </Button>
                </div>

                 <Card>
                    <CardHeader>
                        <CardTitle>Invoice & Documents</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold">Invoice Number(s):</span>
                            {plan.invoiceNumbers && plan.invoiceNumbers.length > 0 ? (
                                plan.invoiceNumbers.map((num, i) => <Badge key={i} variant="secondary">{num}</Badge>)
                            ) : <Badge variant="destructive">N/A</Badge>}
                        </div>
                        <div className="space-y-2">
                             <h4 className="text-sm font-semibold">Loading Slips</h4>
                            {plan.loadingSlips && plan.loadingSlips.length > 0 ? (
                                <ul className="list-disc list-inside">
                                    {plan.loadingSlips.map((slip, i) => (
                                        <li key={i}>
                                            <TooltipProvider>
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <Button asChild variant="link" className="p-0 h-auto truncate max-w-xs">
                                                            <a href={slip.url} target="_blank" rel="noopener noreferrer">{slip.name}</a>
                                                        </Button>
                                                    </TooltipTrigger>
                                                    <TooltipContent><p>{slip.name}</p></TooltipContent>
                                                </Tooltip>
                                            </TooltipProvider>
                                        </li>
                                    ))}
                                </ul>
                            ): <p className="text-xs text-muted-foreground">No loading slips uploaded.</p>}
                        </div>
                         <div className="space-y-2">
                             <h4 className="text-sm font-semibold">Invoices</h4>
                            {plan.invoices && plan.invoices.length > 0 ? (
                                <ul className="list-disc list-inside">
                                    {plan.invoices.map((inv, i) => (
                                         <li key={i}>
                                            <TooltipProvider>
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <Button asChild variant="link" className="p-0 h-auto truncate max-w-xs">
                                                            <a href={inv.url} target="_blank" rel="noopener noreferrer">{inv.name}</a>
                                                        </Button>
                                                    </TooltipTrigger>
                                                    <TooltipContent><p>{inv.name}</p></TooltipContent>
                                                </Tooltip>
                                            </TooltipProvider>
                                        </li>
                                    ))}
                                </ul>
                            ): <p className="text-xs text-muted-foreground">No invoices uploaded.</p>}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Vehicle & Owner Details</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableBody>
                                <TableRow>
                                    <TableCell className="font-semibold">Vehicle Number</TableCell>
                                    <TableCell>{plan.vehicleNumber}</TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell className="font-semibold">Vehicle Type</TableCell>
                                    <TableCell>{plan.vehicleType}</TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell className="font-semibold">Owner/Transport</TableCell>
                                    <TableCell>{plan.ownerName} ({plan.ownerType})</TableCell>
                                </TableRow>
                                 <TableRow>
                                    <TableCell className="font-semibold">Contact</TableCell>
                                    <TableCell>{plan.ownerContactNumber || 'N/A'}</TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell className="font-semibold">Total Fare</TableCell>
                                    <TableCell>₹{plan.totalFare?.toLocaleString() || 'N/A'}</TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell className="font-semibold">Advance Paid</TableCell>
                                    <TableCell>₹{plan.advancePaid?.toLocaleString() || 'N/A'}</TableCell>
                                </TableRow>
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Items in Plan</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Customer</TableHead>
                                    <TableHead>Item Details</TableHead>
                                    <TableHead className="text-right">Qty</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {plan.items.map((dispatchItem, index) => {
                                    const { item } = dispatchItem;
                                    const details = [
                                        item.lamination,
                                        item.laminateFinish,
                                        item.pvc
                                    ].filter(Boolean).join(' | ');

                                    return (
                                        <TableRow key={index}>
                                            <TableCell>
                                                {dispatchItem.customerName}
                                                <br />
                                                <Button variant="link" className="p-0 h-auto text-xs" onClick={() => handleOrderIdClick(item.orderId)}>
                                                    Order #{item.orderId.substring(0, 6)}...
                                                </Button>
                                            </TableCell>
                                            <TableCell>
                                                <div className="font-medium">{item.boardType} {item.thickness}mm {item.size}ft</div>
                                                <div className="text-muted-foreground text-xs">{details}</div>
                                                <div className="text-muted-foreground text-xs">{item.side1Design}{item.side2Design && ` / ${item.side2Design}`}</div>
                                            </TableCell>
                                            <TableCell className="text-right">{item.quantity}</TableCell>
                                        </TableRow>
                                    )
                                })}
                            </TableBody>
                            <TableFooter>
                                <TableRow>
                                    <TableCell colSpan={2} className="text-right font-bold">Total Quantity</TableCell>
                                    <TableCell className="text-right font-bold">{totalQuantity.toLocaleString()} pcs</TableCell>
                                </TableRow>
                            </TableFooter>
                        </Table>
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    )
}
