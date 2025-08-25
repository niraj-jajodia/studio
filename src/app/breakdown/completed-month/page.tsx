
"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { startOfMonth, endOfMonth, isWithinInterval, format, getMonth, getYear, setMonth, setYear } from "date-fns";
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
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

type BreakdownRow = {
    boardType: string;
    thickness: number;
    size: string;
    quantity: number;
}

export default function CompletedMonthBreakdownPage() {
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [selectedDate, setSelectedDate] = React.useState(new Date());
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
       const fetchOrders = async () => {
            const firebaseOrders = await getOrdersFirebase();
            setOrders(firebaseOrders);
            setLoading(false);
        }
        fetchOrders();
    }, []);

    const availableMonths = React.useMemo(() => {
        if (!orders) return [];
        const monthMap = orders.reduce((acc, order) => {
            if (order.status === 'dispatched' && order.createdAt) {
                const orderDate = new Date(order.createdAt);
                const year = getYear(orderDate);
                const month = getMonth(orderDate);
                const key = `${year}-${month}`;
                if (!acc.has(key)) {
                    acc.set(key, { year, month });
                }
            }
            return acc;
        }, new Map<string, { year: number, month: number }>());

        return Array.from(monthMap.values()).sort((a, b) => {
            if (a.year !== b.year) return b.year - a.year;
            return b.month - a.month;
        });
    }, [orders]);

    const handleMonthChange = (value: string) => {
        const [year, month] = value.split('-').map(Number);
        setSelectedDate(setMonth(setYear(new Date(), year), month));
    };
    
    const monthStart = startOfMonth(selectedDate);
    const monthEnd = endOfMonth(selectedDate);

    const completedThisMonthItems = orders
        .filter((o) => o.status === "dispatched" && o.createdAt && isWithinInterval(new Date(o.createdAt), { start: monthStart, end: monthEnd }))
        .flatMap((o) => o.items);

    const breakdown = completedThisMonthItems.reduce<Record<string, BreakdownRow>>((acc, item) => {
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

    if (loading) {
        return <MainLayout><div>Loading breakdown...</div></MainLayout>;
    }

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                     <PageHeader
                        title="Dispatched Orders by Month"
                        description="A summary of all items from orders dispatched in the selected month."
                    />
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button asChild variant="outline" size="icon">
                                    <Link href="/orders/dashboard" aria-label="Back to Dashboard">
                                        <ArrowLeft />
                                    </Link>
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>Back to Dashboard</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                </div>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle>Item Summary for {format(selectedDate, "MMMM yyyy")}</CardTitle>
                        <div className="w-full sm:w-auto">
                             <Select
                                onValueChange={handleMonthChange}
                                defaultValue={`${getYear(selectedDate)}-${getMonth(selectedDate)}`}
                            >
                                <SelectTrigger className="w-full sm:w-[200px]">
                                    <SelectValue placeholder="Select a month" />
                                </SelectTrigger>
                                <SelectContent>
                                    {availableMonths.map(({ year, month }) => {
                                        const date = setMonth(setYear(new Date(), year), month);
                                        const value = `${year}-${month}`;
                                        return (
                                            <SelectItem key={value} value={value}>
                                                {format(date, "MMMM yyyy")}
                                            </SelectItem>
                                        );
                                    })}
                                </SelectContent>
                            </Select>
                        </div>
                    </CardHeader>
                    <CardContent>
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
                                        <AccordionTrigger className="flex w-full items-center justify-between p-2 font-bold hover:no-underline text-xs bg-primary/5 hover:bg-primary/10">
                                            <div className="flex-1 text-left">{boardType}</div>
                                            <div className="w-1/4 text-right pr-12 font-bold">{subtotal.toLocaleString()}</div>
                                        </AccordionTrigger>
                                        <AccordionContent>
                                            <Table className="bg-muted/30">
                                                <TableBody>
                                                    {rows.map(row => (
                                                        <TableRow key={`${row.boardType}-${row.thickness}-${row.size}`}>
                                                            <TableCell className="w-1/3">{row.boardType}</TableCell>
                                                            <TableCell className="w-1/3">{row.thickness}</TableCell>
                                                            <TableCell className="w-1/3">{row.size}</TableCell>
                                                            <TableCell className="w-1/4 text-right font-medium">{row.quantity.toLocaleString()}</TableCell>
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
                                        <TableCell colSpan={4} className="text-center">No dispatched orders found for this month.</TableCell>
                                    </TableRow>
                                </TableBody>
                            </Table>
                         )}

                         {grandTotal > 0 && (
                            <Table>
                                <TableFooter>
                                    <TableRow className="bg-primary/10 text-primary hover:bg-primary/20 text-xs font-bold">
                                        <TableCell colSpan={3} className="text-right">Grand Total</TableCell>
                                        <TableCell className="text-right">{grandTotal.toLocaleString()}</TableCell>
                                    </TableRow>
                                </TableFooter>
                            </Table>
                        )}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
