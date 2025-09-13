
"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowLeft, Loader2, Filter } from "lucide-react";
import { getOrdersFirebase, getOrderByIdFirebase } from "@/data/firebase-data";
import { MainLayout } from "@/components/layout/main-layout";
import { Order, OrderItem } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { OrderDetailsModal } from "@/components/orders/order-details-modal";
import { useToast } from "@/hooks/use-toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type BreakdownRow = OrderItem & {
    customerName: string;
    orderId: string;
}

type GroupingOption = "boardType" | "customerName" | "boardType-thickness" | "boardType-thickness-size";

export default function ActiveOrdersBreakdownPage() {
    const { toast } = useToast();
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [isFilterVisible, setIsFilterVisible] = React.useState(false);
    const [filters, setFilters] = React.useState({
        customerName: "",
        boardType: "",
        thickness: "",
        size: "",
        design: "",
    });
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
    const [grouping, setGrouping] = React.useState<GroupingOption>("boardType");

    React.useEffect(() => {
        const fetchOrders = async () => {
            setLoading(true);
            const firebaseOrders = await getOrdersFirebase();
            setOrders(firebaseOrders);
            setLoading(false);
        }
        fetchOrders();
    }, []);

    const handleFilterChange = (field: keyof typeof filters, value: string) => {
        setFilters(prev => ({...prev, [field]: value}));
    }
    
    const handleToggleFilter = () => {
        const newVisibility = !isFilterVisible;
        if (!newVisibility) { // When hiding the filters
            setFilters({
                customerName: "",
                boardType: "",
                thickness: "",
                size: "",
                design: "",
            });
        }
        setIsFilterVisible(newVisibility);
    };

    const filteredItems = React.useMemo(() => {
        const activeItems: BreakdownRow[] = orders
            .filter((o) => o.status === "active" || o.status === "completed")
            .flatMap((o) => o.items.map(item => ({
                ...item,
                customerName: o.customerName,
                orderId: o.id,
            })));

        if (Object.values(filters).every(f => f === "")) {
            return activeItems;
        }

        return activeItems.filter(item => {
            const customerMatch = !filters.customerName || item.customerName.toLowerCase().includes(filters.customerName.toLowerCase());
            const boardTypeMatch = !filters.boardType || item.boardType.toLowerCase().includes(filters.boardType.toLowerCase());
            const thicknessMatch = !filters.thickness || String(item.thickness).includes(filters.thickness);
            const sizeMatch = !filters.size || item.size.toLowerCase().includes(filters.size.toLowerCase());
            const designMatch = !filters.design || 
                (item.side1Design || '').toLowerCase().includes(filters.design.toLowerCase()) ||
                (item.side2Design || '').toLowerCase().includes(filters.design.toLowerCase());
            
            return customerMatch && boardTypeMatch && thicknessMatch && sizeMatch && designMatch;
        });

    }, [orders, filters]);


    const groupedData = React.useMemo(() => {
        return filteredItems.reduce<Record<string, { subtotal: number, rows: BreakdownRow[] }>>((acc, row) => {
            let key: string;
            switch (grouping) {
                case "customerName":
                    key = row.customerName;
                    break;
                case "boardType-thickness":
                    key = `${row.boardType}-${row.thickness}mm`;
                    break;
                case "boardType-thickness-size":
                    key = `${row.boardType}-${row.thickness}mm-${row.size}ft`;
                    break;
                case "boardType":
                default:
                    key = row.boardType;
            }

            if (!acc[key]) {
                acc[key] = { subtotal: 0, rows: [] };
            }
            acc[key].rows.push(row);
            acc[key].subtotal += row.quantity;
            return acc;
        }, {});
    }, [filteredItems, grouping]);


    const grandTotal = filteredItems.reduce((sum, row) => sum + row.quantity, 0);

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
                        <div className="flex items-center justify-between">
                            <CardTitle>Item Summary</CardTitle>
                             <div className="flex items-center gap-2">
                                <Select value={grouping} onValueChange={(value) => setGrouping(value as GroupingOption)}>
                                    <SelectTrigger className="w-[180px]">
                                        <SelectValue placeholder="Group by..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="boardType">Board Type</SelectItem>
                                        <SelectItem value="customerName">Customer Name</SelectItem>
                                        <SelectItem value="boardType-thickness">Board Type + Thickness</SelectItem>
                                        <SelectItem value="boardType-thickness-size">Board Type + Thickness + Size</SelectItem>
                                    </SelectContent>
                                </Select>
                                <Button variant="outline" size="icon" onClick={handleToggleFilter}>
                                    <Filter className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                         {isFilterVisible && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 pt-4">
                                <Input placeholder="Filter by Customer..." value={filters.customerName} onChange={e => handleFilterChange('customerName', e.target.value)} />
                                <Input placeholder="Filter by Board Type..." value={filters.boardType} onChange={e => handleFilterChange('boardType', e.target.value)} />
                                <Input placeholder="Filter by Thickness..." value={filters.thickness} onChange={e => handleFilterChange('thickness', e.target.value)} />
                                <Input placeholder="Filter by Size..." value={filters.size} onChange={e => handleFilterChange('size', e.target.value)} />
                                <Input placeholder="Filter by Design..." value={filters.design} onChange={e => handleFilterChange('design', e.target.value)} />
                            </div>
                        )}
                    </CardHeader>
                    <CardContent>
                        {loading ? (
                             <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        ) : (
                            <>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="w-[150px]">Customer</TableHead>
                                            <TableHead className="w-[100px]">Order ID</TableHead>
                                            <TableHead>Item Details</TableHead>
                                            <TableHead className="text-right">Qty (pcs)</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                </Table>
                                {Object.keys(groupedData).length > 0 ? (
                                    <Accordion type="multiple" defaultValue={Object.keys(groupedData)} className="w-full">
                                        {Object.entries(groupedData).sort((a,b) => a[0].localeCompare(b[0])).map(([groupTitle, { subtotal, rows }]) => (
                                            <AccordionItem value={groupTitle} key={groupTitle}>
                                                <AccordionTrigger className="flex w-full items-center justify-between p-2 font-bold hover:no-underline text-xs bg-muted/80 hover:bg-muted">
                                                    <div className="flex-1 text-left">{groupTitle}</div>
                                                    <div className="w-24 text-right pr-12 font-bold">{subtotal.toLocaleString('en-IN')}</div>
                                                </AccordionTrigger>
                                                <AccordionContent>
                                                    <Table className="bg-muted/30">
                                                        <TableBody>
                                                            {rows.map(row => {
                                                                const designString = [
                                                                    row.side1Design,
                                                                    (row.side2Design && row.side1Design !== row.side2Design) ? row.side2Design : null
                                                                ].filter(Boolean).join(' / ');

                                                                const details = [
                                                                    `${row.boardType} ${row.thickness}mm ${row.size}ft`,
                                                                    row.lamination,
                                                                    designString,
                                                                    row.laminateFinish,
                                                                    row.pvc
                                                                ].filter(Boolean).join(' - ');

                                                                return (
                                                                <TableRow key={`${row.orderId}-${row.id}`}>
                                                                    <TableCell className="w-[150px]">{row.customerName}</TableCell>
                                                                     <TableCell className="w-[100px] text-xs">
                                                                        <Button variant="link" className="p-0 h-auto text-xs" onClick={() => handleOrderIdClick(row.orderId)}>
                                                                            #{row.orderId.substring(0, 6)}...
                                                                        </Button>
                                                                    </TableCell>
                                                                    <TableCell>
                                                                        <div className="font-medium">{details}</div>
                                                                    </TableCell>
                                                                    <TableCell className="text-right font-medium">{row.quantity.toLocaleString('en-IN')}</TableCell>
                                                                </TableRow>
                                                            )})}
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
                                                <TableCell colSpan={6} className="text-center">No items found for the current filters.</TableCell>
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
