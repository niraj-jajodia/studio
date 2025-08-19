
"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Order } from "@/lib/types";
import { getOrdersFirebase } from "@/data/firebase-data";
import { MainLayout } from "@/components/layout/main-layout";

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
            const firebaseOrders = await getOrdersFirebase();
            setOrders(firebaseOrders);
            setLoading(false);
        }
        fetchOrders();
    }, []);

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

    if (loading) {
        return <MainLayout><div>Loading breakdown...</div></MainLayout>;
    }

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
                                    <TableHead>Thickness</TableHead>
                                    <TableHead>Size</TableHead>
                                    <TableHead className="text-right">Total Quantity</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                 {breakdownData.length > 0 ? (
                                    breakdownData.map((row) => (
                                        <TableRow key={`${row.boardType}-${row.thickness}-${row.size}`}>
                                            <TableCell>{row.boardType}</TableCell>
                                            <TableCell>{row.thickness}mm</TableCell>
                                            <TableCell>{row.size} ft</TableCell>
                                            <TableCell className="text-right font-medium">{row.quantity.toLocaleString()}</TableCell>
                                        </TableRow>
                                    ))
                                 ) : (
                                    <TableRow>
                                        <TableCell colSpan={4} className="text-center">No active orders found.</TableCell>
                                    </TableRow>
                                 )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
