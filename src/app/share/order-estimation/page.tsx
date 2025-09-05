
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { Order, OrderItem } from "@/lib/types";
import { getOrdersFirebase } from "@/data/firebase-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";

type GroupedItem = {
    key: string;
    boardType: string;
    thickness: number;
    size: string;
    pvc?: string;
    totalQuantity: number;
    subItems: OrderItem[];
};

const getItemDisplayString = (item: OrderItem) => {
    const designs = (item.side1Design && item.side1Design === item.side2Design) 
        ? [item.side1Design] 
        : [item.side1Design, item.side2Design];

    const designsString = designs.filter(Boolean).join(' / ');

    return [
        item.lamination,
        designsString,
        item.laminateFinish,
        // item.pvc, // PVC is now part of the group title
    ].filter(Boolean).join(' - ');
};

export default function OrderEstimationPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [selectedOrderId, setSelectedOrderId] = React.useState<string | null>(null);
    const [isModalOpen, setIsModalOpen] = React.useState(false);

    React.useEffect(() => {
        const fetchOrders = async () => {
            setLoading(true);
            try {
                const allOrders = await getOrdersFirebase();
                const relevantOrders = allOrders.filter(o => o.status === 'active' || o.status === 'draft');
                setOrders(relevantOrders);
            } catch (error) {
                toast({ title: "Error", description: "Failed to load orders.", variant: "destructive" });
            } finally {
                setLoading(false);
            }
        };
        fetchOrders();
    }, [toast]);

    const selectedOrder = orders.find(o => o.id === selectedOrderId);
    
    const groupedItems = React.useMemo(() => {
        if (!selectedOrder) return [];
        
        const groups: Record<string, GroupedItem> = {};

        selectedOrder.items.forEach(item => {
            const pvcValue = item.pvc || 'No PVC';
            const key = `${item.boardType}-${item.thickness}-${item.size}-${pvcValue}`;
            if (!groups[key]) {
                groups[key] = {
                    key,
                    boardType: item.boardType,
                    thickness: item.thickness,
                    size: item.size,
                    pvc: item.pvc,
                    totalQuantity: 0,
                    subItems: [],
                };
            }
            groups[key].totalQuantity += item.quantity;
            groups[key].subItems.push(item);
        });

        return Object.values(groups);

    }, [selectedOrder]);

    return (
        <MainLayout>
            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent className="max-w-4xl">
                    <DialogHeader>
                        <DialogTitle>Generate Estimate</DialogTitle>
                        <DialogDescription>
                            Enter pricing details for order #{selectedOrder?.id.substring(0,6)}...
                        </DialogDescription>
                    </DialogHeader>
                    <div className="max-h-[60vh] overflow-y-auto pr-4">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Item Details</TableHead>
                                    <TableHead className="w-24">Total Qty</TableHead>
                                    <TableHead className="w-32">Selling Price (incl. GST)</TableHead>
                                    <TableHead className="w-32">Billing Price</TableHead>
                                    <TableHead className="w-24">GST %</TableHead>
                                </TableRow>
                            </TableHeader>
                             <TableBody>
                                {groupedItems.map(group => (
                                    <TableRow key={group.key}>
                                        <TableCell>
                                            <div className="font-bold">{group.boardType} {group.thickness}mm {group.size}ft ({group.pvc || 'No PVC'})</div>
                                            <ul className="list-disc list-inside pl-2 text-muted-foreground text-xs mt-1">
                                                {group.subItems.map(subItem => (
                                                    <li key={subItem.id}>
                                                        {getItemDisplayString(subItem)} ({subItem.quantity} pcs)
                                                    </li>
                                                ))}
                                            </ul>
                                        </TableCell>
                                        <TableCell className="font-bold text-center">{group.totalQuantity}</TableCell>
                                        <TableCell><Input type="number" placeholder="0.00" /></TableCell>
                                        <TableCell><Input type="number" placeholder="0.00" /></TableCell>
                                        <TableCell><Input type="number" placeholder="0" /></TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                        <Button>Generate & Share</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Order Estimation"
                        description="Select an order to generate a price estimate."
                    />
                    <div className="flex gap-2">
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href="/share">
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back
                            </Link>
                        </Button>
                        <Button disabled={!selectedOrderId} onClick={() => setIsModalOpen(true)}>
                            <FileSpreadsheet className="mr-2 h-4 w-4" />
                            Generate Estimate
                        </Button>
                    </div>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>Select an Order</CardTitle>
                        <CardDescription>Choose from active or draft orders.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {loading ? (
                            <div className="flex justify-center p-8">
                                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                            </div>
                        ) : orders.length === 0 ? (
                            <div className="text-center p-8 text-muted-foreground">
                                No active or draft orders found.
                            </div>
                        ) : (
                            <RadioGroup value={selectedOrderId || ""} onValueChange={setSelectedOrderId}>
                                <div className="space-y-2">
                                    {orders.map(order => (
                                        <Label key={order.id} htmlFor={order.id} className="block cursor-pointer">
                                            <Card className="hover:border-primary has-[:checked]:border-primary has-[:checked]:bg-muted/50">
                                                <CardContent className="p-4 flex items-center gap-4">
                                                    <RadioGroupItem value={order.id} id={order.id} />
                                                    <div className="flex-1">
                                                        <p className="font-semibold">{order.customerName}</p>
                                                        <p className="text-sm text-muted-foreground">
                                                            #{order.id.substring(0, 6)}... on {format(new Date(order.createdAt), 'PPP')}
                                                        </p>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        </Label>
                                    ))}
                                </div>
                            </RadioGroup>
                        )}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
