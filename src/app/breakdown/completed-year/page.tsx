
"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { startOfYear, endOfYear, isWithinInterval, getYear, setYear } from "date-fns";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Order } from "@/lib/types";
import { getOrdersFirebase } from "@/data/firebase-data";
import { MainLayout } from "@/components/layout/main-layout";


type BreakdownRow = {
    boardType: string;
    thickness: number;
    size: string;
    quantity: number;
}


export default function CompletedYearBreakdownPage() {
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [selectedYear, setSelectedYear] = React.useState(getYear(new Date()));
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        const fetchOrders = async () => {
            const firebaseOrders = await getOrdersFirebase();
            setOrders(firebaseOrders);
            setLoading(false);
        }
        fetchOrders();
    }, []);

    const availableYears = React.useMemo(() => {
        if (!orders) return [];
        return Array.from(new Set(
            orders
                .filter(o => o.status === 'completed' && o.createdAt)
                .map(o => getYear(new Date(o.createdAt)))
        )).sort((a, b) => b - a);
    }, [orders]);


    const handleYearChange = (value: string) => {
        setSelectedYear(Number(value));
    };

    const yearDate = setYear(new Date(), selectedYear);
    const yearStart = startOfYear(yearDate);
    const yearEnd = endOfYear(yearDate);

    const completedThisYearItems = orders
        .filter((o) => o.status === "completed" && o.createdAt && isWithinInterval(new Date(o.createdAt), { start: yearStart, end: yearEnd }))
        .flatMap((o) => o.items);

    const breakdown = completedThisYearItems.reduce<Record<string, BreakdownRow>>((acc, item) => {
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

     if (loading) {
        return <MainLayout><div>Loading breakdown...</div></MainLayout>;
    }

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                     <PageHeader
                        title="Completed Orders by Year"
                        description="A summary of all items from orders completed in the selected year."
                    />
                     <Button asChild variant="outline">
                        <Link href="/">
                            <ArrowLeft />
                            <span>Back to Dashboard</span>
                        </Link>
                    </Button>
                </div>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle>Item Summary for {selectedYear}</CardTitle>
                        <div className="w-full sm:w-auto">
                             <Select
                                onValueChange={handleYearChange}
                                defaultValue={String(selectedYear)}
                            >
                                <SelectTrigger className="w-full sm:w-[180px]">
                                    <SelectValue placeholder="Select a year" />
                                </SelectTrigger>
                                <SelectContent>
                                    {availableYears.map(year => (
                                        <SelectItem key={year} value={String(year)}>
                                            {year}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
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
                                        if (lastBoardType && row.boardType !== lastBoardType) {
                                            rows.push(
                                                <TableRow key={`subtotal-${lastBoardType}`} className="bg-muted/50 font-semibold">
                                                    <TableCell colSpan={3} className="text-right">Subtotal for {lastBoardType}</TableCell>
                                                    <TableCell className="text-right">{subtotal.toLocaleString()}</TableCell>
                                                </TableRow>
                                            );
                                            subtotal = 0;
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
                                        if (index === breakdownData.length - 1) {
                                            rows.push(
                                                <TableRow key={`subtotal-final-${lastBoardType}`} className="bg-muted/50 font-semibold">
                                                    <TableCell colSpan={3} className="text-right">Subtotal for {lastBoardType}</TableCell>
                                                    <TableCell className="text-right">{subtotal.toLocaleString()}</TableCell>
                                                </TableRow>
                                            );
                                        }
                                        return rows;
                                    })
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={4} className="text-center">No completed orders found for this year.</TableCell>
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
