

"use client";

import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ChevronsUpDown, Check, Loader2, Trash2, Pencil, AlertTriangle, FileText } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Order, Press1PlanEntry, ProductConfig, OrderItem, ProductionShift, ProductionReportEntry } from "@/lib/types";
import { getOrdersFirebase, getProductConfig, updateOrderFirebase, getOrderByIdFirebase } from "@/data/firebase-data";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { ItemSelectionCard } from "@/components/production/press/item-selection-card";
import { addPress1PlanEntry, getPress1PlanEntries, deletePress1PlanEntry, getPress2PlanEntries, updatePress1PlanEntry, getPackingPlanEntries, getProductionReportsForMachine } from "@/data/production-plan-data";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/context/auth-context";
import { EditPressPlanEntryModal } from "@/components/production/press/edit-press-plan-entry-modal";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShiftSelectionModal } from "@/components/production/press/shift-selection-modal";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import jsPDF from "jspdf";
import 'jspdf-autotable';
import { letterheadDataUri } from "@/lib/letterhead";
import { ProductionReportCard } from "@/components/production/report/production-report-card";

interface ExtendedPress1PlanEntry extends Press1PlanEntry {
    report?: ProductionReportEntry;
}


function ErrorDetailModal({ error, onClose }: { error: string | null, onClose: () => void }) {
    if (!error) return null;
    return (
        <Dialog open={!!error} onOpenChange={onClose}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <AlertTriangle className="text-destructive" />
                        An Error Occurred
                    </DialogTitle>
                    <DialogDescription>
                        The following error was encountered during the operation.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 my-4 bg-muted text-muted-foreground p-4 rounded-lg text-sm overflow-y-auto max-h-60">
                    {error}
                </div>
                <DialogFooter>
                    <Button onClick={onClose}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export function Press1ReportClientPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { toast } = useToast();
    const { setIsNavigating } = useAuth();
    
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [loading, setLoading] = React.useState(true);
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
    const [isOrderPopoverOpen, setOrderPopoverOpen] = React.useState(false);
    const [plannedItems, setPlannedItems] = React.useState<ExtendedPress1PlanEntry[]>([]);
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [error, setError] = React.useState<string | null>(null);


    const fetchAllData = React.useCallback(async () => {
        if (!dateParam) {
            toast({ title: "Error", description: "Date not specified.", variant: "destructive" });
            router.push("/production/plan");
            return;
        }
        setLoading(true);
        try {
            const [press1Data, press2Data, packingData, allOrders, config, reports] = await Promise.all([
                getPress1PlanEntries(dateParam),
                getPress2PlanEntries(dateParam),
                getPackingPlanEntries(dateParam),
                getOrdersFirebase(),
                getProductConfig(),
                getProductionReportsForMachine(dateParam, 'press1')
            ]);
            
            const press1Items = Object.values(press1Data) as Press1PlanEntry[];
            const press2Items = Object.values(press2Data) as Press1PlanEntry[];
            const packingItems = Object.values(packingData) as PackingPlanEntry[];

            const reportsMap = new Map(reports.map(r => [r.planId, r]));

            const extendedPress1Items: ExtendedPress1PlanEntry[] = press1Items.map(item => ({
                ...item,
                report: reportsMap.get(item.id)
            }));


            setPlannedItems(extendedPress1Items);
            setProductConfig(config);

            const allPlannedItems = [...press1Items, ...press2Items, ...packingItems];
            const plannedQtyMap = allPlannedItems.reduce((acc, entry) => {
                acc[entry.item.id] = (acc[entry.item.id] || 0) + entry.plannedQuantity;
                return acc;
            }, {} as Record<string, number>);

            const activeOrders = allOrders
                .filter(o => o.status === 'active' || o.status === 'completed')
                .map(order => ({
                    ...order,
                    items: order.items.map(item => ({
                        ...item,
                        remainingqty: item.quantity - (plannedQtyMap[item.id] || 0)
                    }))
                }));
            
            setOrders(activeOrders);
        } catch (error) {
            toast({ title: "Error", description: "Could not load production plan data.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [dateParam, toast, router]);

    React.useEffect(() => {
        fetchAllData();
    }, [fetchAllData]);
    
    const handleOrderSelection = (orderId: string | null) => {
        if (orderId === null) {
            setSelectedOrder(null);
            return;
        }
        const order = orders.find(o => o.id === orderId);
        setSelectedOrder(order || null);
    };
    
    const handleAddItemToPlan = async (itemData: { orderId: string; customerName: string; item: OrderItem; plannedQuantity: number; plannedLamination: string; shift: ProductionShift; selectedPaper: Record<string, Record<string, number>>; }) => {
        if (!dateParam) return;
        try {
            await addPress1PlanEntry(dateParam, itemData);

            // Update order item status
            const orderToUpdate = orders.find(o => o.id === itemData.orderId);
            if (orderToUpdate) {
                const updatedItems = orderToUpdate.items.map(item =>
                    item.id === itemData.item.id
                        ? { ...item, orderItemStatus: 'In Production' }
                        : item
                );
                await updateOrderFirebase(itemData.orderId, { items: updatedItems }, orderToUpdate);
            }

            toast({ title: "Item Added", description: `Added ${itemData.item.boardType} to the plan.` });
            await fetchAllData();
        } catch(error: any) {
            console.error("Failed to add item to plan", error);
            setError(error.message || "An unknown error occurred.");
        }
    };
    
     const handleDeleteEntry = async (entryId: string) => {
        if (!dateParam) return;
        
        try {
            await deletePress1PlanEntry(dateParam, entryId);
            toast({ title: "Entry Deleted", description: "The item has been removed from the plan." });
            await fetchAllData();
        } catch (error: any) {
            console.error(error);
            setError(error.message || "An unknown error occurred during deletion.");
        }
    };

    const itemsForSelectedOrder = React.useMemo(() => {
        if (!selectedOrder) return [];
        // After fetching, find the most up-to-date version of the selected order from the state
        const refreshedOrder = orders.find(o => o.id === selectedOrder.id);
        if (!refreshedOrder) return [];

        return refreshedOrder.items
            .filter(item => 
                item.lamination !== 'Plain' && 
                item.orderItemStatus !== 'Fulfilled from Ready Stock' && 
                (item.remainingqty ?? item.quantity) > 0
            );
    }, [selectedOrder, orders]);
    
    const dayShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Day'), [plannedItems]);
    const nightShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Night'), [plannedItems]);

    const handleGeneratePdf = (shift: 'Day' | 'Night', shiftItems: ExtendedPress1PlanEntry[]) => {
        const doc = new jsPDF({ orientation: 'landscape', compress: true });
        
        // Add letterhead
        doc.addImage(letterheadDataUri, 'PNG', 0, 0, 297, 210);

        // Add title and date
        doc.setFontSize(16);
        doc.setFont('helvetica', 'bold');
        doc.text("Press 1 Production Report", 148.5, 30, { align: 'center' });
        doc.setFontSize(12);
        doc.setFont('helvetica', 'normal');
        doc.text(`Date: ${format(selectedDate, 'PPP')} | Shift: ${shift}`, 148.5, 38, { align: 'center'});

        // Table
        const tableColumn = ["Customer", "Order Date", "Item", "Produced", "B-Grade", "Notes"];
        const tableRows: any[][] = [];

        let totalProduced = 0;
        let totalBGrade = 0;

        shiftItems.forEach(entry => {
            const shouldShowSide2 = entry.item.side2Design && !(entry.item.lamination === 'BSL' && entry.item.side1Design === entry.item.side2Design);
            const itemDescription = [
                `${entry.item.boardType} ${entry.item.thickness}mm ${entry.item.size}ft`,
                `${entry.plannedLamination}`,
                `${entry.item.laminateFinish}`,
                `${entry.item.side1Design}${shouldShowSide2 ? ` / ${entry.item.side2Design}` : ''}`
            ].filter(Boolean).join(' | ');

            const produced = entry.report?.producedQty || 0;
            const bGrade = entry.report?.bGradeQty || 0;
            totalProduced += produced;
            totalBGrade += bGrade;
            
            const itemRow = [
                entry.customerName,
                format(new Date(entry.item.orderId ? entry.orderId : entry.createdAt), 'dd-MMM'),
                itemDescription,
                produced,
                bGrade,
                entry.report?.notes || '',
            ];
            tableRows.push(itemRow);
        });
        
         const footerRow = [
            { content: 'Total', colSpan: 3, styles: { halign: 'right', fontStyle: 'bold' } },
            { content: totalProduced.toLocaleString(), styles: { fontStyle: 'bold' } },
            { content: totalBGrade.toLocaleString(), styles: { fontStyle: 'bold' } },
            ''
        ];
        tableRows.push(footerRow as any);

        (doc as any).autoTable({
            head: [tableColumn],
            body: tableRows,
            startY: 50,
            headStyles: { fillColor: [48, 107, 172] },
            columnStyles: {
                0: { cellWidth: 35 },
                1: { cellWidth: 20 },
                2: { cellWidth: 'auto' },
                3: { cellWidth: 20, halign: 'right' },
                4: { cellWidth: 20, halign: 'right' },
                5: { cellWidth: 40 },
            },
        });
        
        doc.save(`Press1_Report_${dateParam}_${shift}.pdf`);
    };

    const renderPlannedItemsTable = (items: ExtendedPress1PlanEntry[], shift: 'Day' | 'Night') => (
         <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <CardTitle>{shift} Shift</CardTitle>
                     <Button onClick={() => handleGeneratePdf(shift, items)} disabled={items.length === 0}>
                        <FileText className="mr-2 h-4 w-4"/>
                        Generate PDF
                    </Button>
                </div>
            </CardHeader>
            <CardContent>
                {items.length === 0 ? (
                    <div className="text-center text-muted-foreground py-8">No items planned for this shift.</div>
                ) : (
                     <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Customer</TableHead>
                                <TableHead>Item Details</TableHead>
                                <TableHead>Lamination</TableHead>
                                <TableHead>Finish</TableHead>
                                <TableHead className="text-right">Planned Qty</TableHead>
                                <TableHead className="w-[100px] text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {items.map(entry => (
                                <TableRow key={entry.id}>
                                    <TableCell className="font-medium">{entry.customerName}</TableCell>
                                    <TableCell>
                                        <div className="font-medium">{entry.item.boardType} {entry.item.thickness}mm {entry.item.size}ft</div>
                                        <div className="text-muted-foreground text-xs">{entry.item.side1Design}{entry.item.side2Design && !(entry.item.lamination === 'BSL' && entry.item.side1Design === entry.item.side2Design) ? ` / ${entry.item.side2Design}` : ''}</div>
                                    </TableCell>
                                    <TableCell className="font-medium">{entry.plannedLamination}</TableCell>
                                    <TableCell className="font-medium">{entry.item.laminateFinish || 'N/A'}</TableCell>
                                    <TableCell className="text-right font-bold">{entry.plannedQuantity.toLocaleString()}</TableCell>
                                    <TableCell>
                                            <div className="flex items-center justify-end gap-2">
                                            <Button variant="ghost" size="icon" onClick={() => handleDeleteEntry(entry.id)}>
                                                <Trash2 className="h-4 w-4 text-destructive" />
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </CardContent>
        </Card>
    );


    return (
        <MainLayout>
             <ErrorDetailModal error={error} onClose={() => setError(null)} />
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                    <PageHeader 
                        title="Press 1 Production Plan"
                        description={`Planning for ${format(selectedDate, 'PPP')}`}
                    />
                    <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                        <Link href={`/production/plan?date=${dateParam}`}>
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Plan
                        </Link>
                    </Button>
                </div>
                
                <Card>
                    <CardHeader>
                        <CardTitle>Select an Order</CardTitle>
                        <CardDescription>Choose an active order to plan for production.</CardDescription>
                    </CardHeader>
                    <CardContent>
                         {loading ? (
                            <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        ) : (
                             <Popover open={isOrderPopoverOpen} onOpenChange={setOrderPopoverOpen}>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" role="combobox" className={cn("w-full justify-between", !selectedOrder && "text-muted-foreground")}>
                                        {selectedOrder ? `Order #${selectedOrder.id.substring(0,6)}... (${selectedOrder.customerName})` : "Select an order"}
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <Command>
                                        <CommandInput placeholder="Search by Order ID or Customer..." />
                                        <CommandList>
                                            <CommandEmpty>No active orders found.</CommandEmpty>
                                            <CommandGroup>
                                                {orders.map((order) => (
                                                    <CommandItem value={`${order.id} ${order.customerName}`} key={order.id} onSelect={() => {
                                                        handleOrderSelection(order.id);
                                                        setOrderPopoverOpen(false);
                                                    }}>
                                                        <Check className={cn("mr-2 h-4 w-4", order.id === selectedOrder?.id ? "opacity-100" : "opacity-0")} />
                                                        <span>#{order.id.substring(0,6)}... - <strong>{order.customerName}</strong></span>
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                        )}
                    </CardContent>
                </Card>

                {selectedOrder && (
                    <Card>
                        <CardHeader>
                            <CardTitle>Select Items for Production</CardTitle>
                            <CardDescription>Choose items from order #{selectedOrder.id.substring(0,6)}... and specify the quantity to produce.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {loading ? (
                                <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                            ) : itemsForSelectedOrder.length > 0 ? (
                                itemsForSelectedOrder.map((item, index) => (
                                    <ItemSelectionCard 
                                        key={`${item.id}-${index}`}
                                        orderId={selectedOrder.id}
                                        customerName={selectedOrder.customerName}
                                        item={item}
                                        remainingQuantity={item.remainingqty ?? item.quantity}
                                        laminationOptions={productConfig?.laminationOptions || []}
                                        onAddItemToPlan={handleAddItemToPlan}
                                    />
                                ))
                            ) : (
                                <div className="text-center text-muted-foreground p-4">No remaining laminated items to plan for this order.</div>
                            )}
                        </CardContent>
                    </Card>
                )}

                <Card>
                    <CardHeader>
                        <CardTitle>Planned for Today</CardTitle>
                        <CardDescription>Items already scheduled for Press 1 on {format(selectedDate, 'PPP')}.</CardDescription>
                    </CardHeader>
                    <CardContent>
                       {loading ? (
                           <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                       ) : (
                           <Tabs defaultValue="day">
                               <TabsList className="grid w-full grid-cols-2">
                                   <TabsTrigger value="day">Day Shift</TabsTrigger>
                                   <TabsTrigger value="night">Night Shift</TabsTrigger>
                               </TabsList>
                               <TabsContent value="day" className="pt-4">
                                    {renderPlannedItemsTable(dayShiftItems, 'Day')}
                               </TabsContent>
                               <TabsContent value="night" className="pt-4">
                                    {renderPlannedItemsTable(nightShiftItems, 'Night')}
                               </TabsContent>
                           </Tabs>
                       )}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
