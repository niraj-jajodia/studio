

"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import { getReadyBoardStock } from "@/data/inventory-data";
import { ReadyBoardStockItem, Order } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OrderDetailsModal } from "@/components/orders/order-details-modal";
import { getOrderByIdFirebase } from "@/data/firebase-data";


export default function ReadyBoardStockPage() {
    const { toast } = useToast();
    const [stockData, setStockData] = React.useState<ReadyBoardStockItem[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
    const [isModalOpen, setIsModalOpen] = React.useState(false);

    const fetchStockData = React.useCallback(async () => {
        setLoading(true);
        try {
            const data = await getReadyBoardStock();
            setStockData(data);
        } catch (error) {
            toast({ title: "Error", description: "Could not load ready board stock data.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        fetchStockData();
    }, [fetchStockData]);
    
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
        return (
            <MainLayout>
                <div className="flex justify-center items-center h-full">
                    <Loader2 className="h-8 w-8 animate-spin" />
                </div>
            </MainLayout>
        );
    }
    
    return (
        <MainLayout>
            {selectedOrder && (
                 <OrderDetailsModal 
                    order={selectedOrder}
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                />
            )}
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between flex-wrap gap-2">
                    <PageHeader
                        title="Ready Board Stock"
                        description="Inventory of finished goods ready for dispatch."
                    />
                    <div className="flex gap-2">
                        <Button asChild variant="outline">
                            <Link href="/inventory">
                                <ArrowLeft />
                                <span>Back</span>
                            </Link>
                        </Button>
                    </div>
                </div>
                <Card>
                    <CardHeader>
                        <CardTitle>Stock Levels</CardTitle>
                        <CardDescription>
                            Finished boards from production, linked to their original sales order.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="max-h-[70vh] overflow-y-auto border rounded-md">
                            <Table>
                                <TableHeader className="sticky top-0 bg-background z-10">
                                    <TableRow>
                                        <TableHead>Order ID</TableHead>
                                        <TableHead>Board Type</TableHead>
                                        <TableHead>Thickness</TableHead>
                                        <TableHead>Size</TableHead>
                                        <TableHead>Design 1</TableHead>
                                        <TableHead>Design 2</TableHead>
                                        <TableHead>Lamination</TableHead>
                                        <TableHead>Finish</TableHead>
                                        <TableHead>PVC</TableHead>
                                        <TableHead>Ready Qty</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {stockData.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={10} className="text-center text-muted-foreground py-8">
                                                No ready boards in stock.
                                            </TableCell>
                                        </TableRow>
                                    ) : stockData.map(item => (
                                        <TableRow key={item.id}>
                                            <TableCell>
                                                <Button variant="link" className="p-0 h-auto" onClick={() => handleOrderIdClick(item.orderId)}>
                                                    #{item.orderId.substring(0, 6)}...
                                                </Button>
                                            </TableCell>
                                            <TableCell>{item.boardType}</TableCell>
                                            <TableCell>{item.thickness}mm</TableCell>
                                            <TableCell>{item.size}ft</TableCell>
                                            <TableCell>{item.side1Design || 'N/A'}</TableCell>
                                            <TableCell>{item.side2Design || 'N/A'}</TableCell>
                                            <TableCell>{item.lamination}</TableCell>
                                            <TableCell>{item.laminateFinish || 'N/A'}</TableCell>
                                            <TableCell>{item.pvc || 'N/A'}</TableCell>
                                            <TableCell className="font-semibold">{item.readyQuantity}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}

