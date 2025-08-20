
import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getOrdersFirebase } from "@/data/firebase-data";
import { MainLayout } from "@/components/layout/main-layout";

type BreakdownRow = {
    boardType: string;
    thickness: number;
    size: string;
    quantity: number;
}

export default async function ActiveOrdersBreakdownPage() {
    const orders = await getOrdersFirebase();

    const activeOrderItems = orders
        .filter((o) => o.status === "active")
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

    const grandTotal = breakdownData.reduce((sum, row) => sum + row.quantity, 0);

    let lastBoardType: string | null = null;
    let subtotal = 0;

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Active Orders Breakdown"
                        description="A summary of all items from active orders."
                    />
                    <Button asChild variant="outline">
                        <Link href="/">
                            <ArrowLeft />
                            <span>Back to Dashboard</span>
                        </Link>
                    </Button>
                </div>
                <Card>
                    <CardHeader>
                        <CardTitle>Item Summary</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Board Type</TableHead>
                                    <TableHead>Thickness (mm)</TableHead>
                                    <TableHead>Size (ft)</TableHead>
                                    <TableHead className="text-right">Total Quantity (pcs)</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                 {breakdownData.length > 0 ? (
                                    breakdownData.flatMap((row, index) => {
                                        const rows = [];
                                        // Check if board type has changed
                                        if (lastBoardType && row.boardType !== lastBoardType) {
                                            rows.push(
                                                <TableRow key={`subtotal-${lastBoardType}`} className="bg-muted/50 font-semibold">
                                                    <TableCell colSpan={3} className="text-right">Subtotal for {lastBoardType}</TableCell>
                                                    <TableCell className="text-right">{subtotal.toLocaleString()}</TableCell>
                                                </TableRow>
                                            );
                                            subtotal = 0; // Reset subtotal for new board type
                                        }

                                        if (row.boardType !== lastBoardType) {
                                            lastBoardType = row.boardType;
                                        }
                                        subtotal += row.quantity;
                                        
                                        rows.push(
                                            <TableRow key={`${row.boardType}-${row.thickness}-${row.size}`}>
                                                <TableCell>{row.boardType}</TableCell>
                                                <TableCell>{row.thickness}</TableCell>
                                                <TableCell>{row.size}</TableCell>
                                                <TableCell className="text-right font-medium">{row.quantity.toLocaleString()}</TableCell>
                                            </TableRow>
                                        );
                                        
                                        // After the last row, add the final subtotal
                                        if (index === breakdownData.length - 1) {
                                            rows.push(
                                                <TableRow key={`subtotal-${lastBoardType}`} className="bg-muted/50 font-semibold">
                                                    <TableCell colSpan={3} className="text-right">Subtotal for {lastBoardType}</TableCell>
                                                    <TableCell className="text-right">{subtotal.toLocaleString()}</TableCell>
                                                </TableRow>
                                            );
                                        }

                                        return rows;
                                    })
                                 ) : (
                                    <TableRow>
                                        <TableCell colSpan={4} className="text-center">No active orders found.</TableCell>
                                    </TableRow>
                                 )}
                            </TableBody>
                             {grandTotal > 0 && (
                                <TableFooter>
                                    <TableRow className="bg-primary/10 text-primary hover:bg-primary/20">
                                        <TableCell colSpan={3} className="text-right font-bold text-lg">Grand Total</TableCell>
                                        <TableCell className="text-right font-bold text-lg">{grandTotal.toLocaleString()}</TableCell>
                                    </TableRow>
                                </TableFooter>
                            )}
                        </Table>
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
