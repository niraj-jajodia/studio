
"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { getOrdersFirebase } from "@/data/firebase-data";
import { MainLayout } from "@/components/layout/main-layout";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Order } from "@/lib/types";

type BreakdownRow = {
    boardType: string;
    thickness: number;
    size: string;
    quantity: number;
}

export default function ActiveOrdersBreakdownPage() {
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        const fetchOrders = async () => {
            setLoading(true);
            const firebaseOrders = await getOrdersFirebase();
            setOrders(firebaseOrders);
            setLoading(false);
        }
        fetchOrders();
    }, []);

    const activeOrderItems = orders
        .filter((o) => o.status === "active" || o.status === "completed")
        .flatMap((o) => o.items);

    const breakdown = activeOrderItems.reduce<Record<string, BreakdownRow>>((acc, item) => {
        const key = `${item.boardType}-${item.thickness}-${item.size}`;
        if (!acc[key]) {
            acc[key] = {
                boardType: item.boardType,
                thickness: item.thickness,
                size: item.size,
                quantity: 0,
            };
        }
        acc[key].quantity += item.quantity;
        return acc;
    }, {});

    const breakdownData = Object.values(breakdown).sort((a, b) => {
        if (a.boardType !== b.boardType) return a.boardType.localeCompare(b.boardType);
        if (a.thickness !== b.thickness) return a.thickness - b.thickness;
        return a.size.localeCompare(b.size);
    });

    const groupedData = breakdownData.reduce<Record<string, { subtotal: number, rows: BreakdownRow[] }>>((acc, row) => {
        if (!acc[row.boardType]) {
            acc[row.boardType] = { subtotal: 0, rows: [] };
        }
        acc[row.boardType].rows.push(row);
        acc[row.boardType].subtotal += row.quantity;
        return acc;
    }, {});

    const grandTotal = breakdownData.reduce((sum, row) => sum + row.quantity, 0);

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Active Orders Breakdown"
                        description="A summary of all items from active & completed orders."
                    />
                    <Button asChild variant="outline">
                        <Link href="/orders/dashboard">
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Dashboard
                        </Link>
                    </Button>
                </div>
                <Card>
                    <CardHeader>
                        <CardTitle>Item Summary</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {loading ? (
                             <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        ) : (
                            <>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="w-1/3">Board Type</TableHead>
                                            <TableHead className="w-1/3">Thickness (mm)</TableHead>
                                            <TableHead className="w-1/3">Size (ft)</TableHead>
                                            <TableHead className="text-right">Total Quantity (pcs)</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                </Table>
                                {Object.keys(groupedData).length > 0 ? (
                                    <Accordion type="multiple" defaultValue={Object.keys(groupedData)} className="w-full">
                                        {Object.entries(groupedData).map(([boardType, { subtotal, rows }]) => (
                                            <AccordionItem value={boardType} key={boardType}>
                                                <AccordionTrigger className="flex w-full items-center justify-between p-2 font-bold hover:no-underline text-xs bg-muted/80 hover:bg-muted">
                                                    <div className="flex-1 text-left">{boardType}</div>
                                                    <div className="w-1/4 text-right pr-12 font-bold">{subtotal.toLocaleString('en-IN')}</div>
                                                </AccordionTrigger>
                                                <AccordionContent>
                                                    <Table className="bg-muted/30">
                                                        <TableBody>
                                                            {rows.map(row => (
                                                                <TableRow key={`${row.boardType}-${row.thickness}-${row.size}`}>
                                                                    <TableCell className="w-1/3">{row.boardType}</TableCell>
                                                                    <TableCell className="w-1/3">{row.thickness}</TableCell>
                                                                    <TableCell className="w-1/3">{row.size}</TableCell>
                                                                    <TableCell className="w-1/4 text-right font-medium">{row.quantity.toLocaleString('en-IN')}</TableCell>
                                                                </TableRow>
                                                            ))}
                                                        </TableBody>
                                                    </Table>
                                                </AccordionContent>
                                            </AccordionItem>
                                        ))}
                                    </Accordion>
                                ) : (
                                    <Table>
                                        <TableBody>
                                            <TableRow>
                                                <TableCell colSpan={4} className="text-center">No active orders found.</TableCell>
                                            </TableRow>
                                        </TableBody>
                                    </Table>
                                )}

                                {grandTotal > 0 && (
                                    <Table>
                                        <TableFooter>
                                            <TableRow className="bg-primary/10 text-primary hover:bg-primary/20 text-xs font-bold">
                                                <TableCell colSpan={3} className="text-right">Grand Total</TableCell>
                                                <TableCell className="text-right">{grandTotal.toLocaleString('en-IN')}</TableCell>
                                            </TableRow>
                                        </TableFooter>
                                    </Table>
                                )}
                            </>
                        )}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
