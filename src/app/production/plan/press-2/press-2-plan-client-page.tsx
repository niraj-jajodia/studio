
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
import { Order, Press2PlanEntry, ProductConfig, OrderItem, ProductionShift } from "@/lib/types";
import { getOrdersFirebase, getProductConfig, updateOrderFirebase, getOrderByIdFirebase } from "@/data/firebase-data";
import { getProductionReports } from "@/data/production-reports-data";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { ItemSelectionCard } from "@/components/production/press/item-selection-card";
import { addPress2PlanEntry, getPress2PlanEntries, deletePress2PlanEntry, getPress1PlanEntries, updatePress2PlanEntry, getPackingPlanEntries } from "@/data/production-plan-data";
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
import autoTable from "jspdf-autotable";

function ErrorDetailModal({ error, onClose }: { error: string | null, onClose: () => void }) {
    if (!error) return null;
    return (
        <Dialog open={!!error} onOpenChange={(open) => !open && onClose()}>
            <AlertDialogHeader>
                <DialogTitle className="flex items-center gap-2">
                    <AlertTriangle className="text-destructive" />
                    An Error Occurred
                </DialogTitle>
                <DialogDescription>
                    The following error was encountered during the operation. This might be due to incomplete data or a problem connecting to the database.
                    If a report was created before inventory mapping was implemented, it may need to be deleted and recreated.
                </DialogDescription>
            </AlertDialogHeader>
            <div className="py-4 my-4 bg-muted text-muted-foreground p-4 rounded-lg text-sm font-mono overflow-y-auto max-h-60">
                <p className="font-bold text-foreground">Error Details:</p>
                <p>{error}</p>
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={onClose}>Close</Button>
            </DialogFooter>
        </Dialog>
    )
}

export function Press2PlanClientPage() {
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
    const [plannedItems, setPlannedItems] = React.useState<Press2PlanEntry[]>([]);
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [error, setError] = React.useState<string | null>(null);
    const [isFrozen, setIsFrozen] = React.useState(false);


    const fetchAllData = React.useCallback(async () => {
        if (!dateParam) {
            toast({ title: "Error", description: "Date not specified.", variant: "destructive" });
            router.push("/production/plan");
            return;
        }
        setLoading(true);
        try {
            const [press1Data, press2Data, packingData, allOrders, config, allReports] = await Promise.all([
                getPress1PlanEntries(dateParam),
                getPress2PlanEntries(dateParam),
                getPackingPlanEntries(dateParam),
                getOrdersFirebase(),
                getProductConfig(),
                getProductionReports()
            ]);

            setIsFrozen(!!allReports[dateParam]?.isFrozen);
            
            const press2Items = Object.values(press2Data) as Press2PlanEntry[];
            setPlannedItems(press2Items);
            setProductConfig(config);

            const press1Items = Object.values(press1Data) as Press2PlanEntry[];
            const packingItems = Object.values(packingData) as PackingPlanEntry[];

            const allPlannedItems = [...press1Items, ...press2Items, ...packingItems];
            const plannedQtyMap = allPlannedItems.reduce((acc, entry) => {
                if (entry.item.id) {
                    acc[entry.item.id] = (acc[entry.item.id] || 0) + entry.plannedQuantity;
                }
                return acc;
            }, {} as Record<string, number>);

            const activeOrders = allOrders
                .filter(o => o.status === 'active' || o.status === 'completed')
                .map(order => ({
                    ...order,
                    items: order.items.map(item => ({
                        ...item,
                         // This is the "true remaining quantity" for the purpose of planning on THIS page.
                        remainingqty: (item.remainingqty ?? item.quantity) - (plannedQtyMap[item.id!] || 0)
                    }))
                }))
                .filter(order => // Filter out orders that have no plannable items left for today
                    order.items.some(item => 
                        item.lamination !== 'Plain' && 
                        item.orderItemStatus !== 'Fulfilled from Ready Stock' && 
                        (item.remainingqty ?? 0) > 0
                    )
                );
            
            setOrders(activeOrders);
        } catch (error: any) {
            console.error("Failed to load production plan data", error);
            setError(error.message || "An unknown error occurred while loading data.");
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
            await addPress2PlanEntry(dateParam, itemData);
            
            // Update order item status
            const orderToUpdate = await getOrderByIdFirebase(itemData.orderId);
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
            await deletePress2PlanEntry(dateParam, entryId);
            toast({ title: "Entry Deleted", description: "The item has been removed from the plan." });
            await fetchAllData();
        } catch (error: any) {
            console.error(error);
            setError(error.message || "An unknown error occurred during deletion.");
        }
    };

    const itemsForSelectedOrder = React.useMemo(() => {
        if (!selectedOrder) return [];
        const refreshedOrder = orders.find(o => o.id === selectedOrder.id);
        if (!refreshedOrder) return [];
        
        return refreshedOrder.items
            .filter(item => 
                item.lamination !== 'Plain' && 
                item.orderItemStatus !== 'Fulfilled from Ready Stock' && 
                (item.remainingqty ?? 0) > 0
            );
    }, [selectedOrder, orders]);

    const dayShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Day'), [plannedItems]);
    const nightShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Night'), [plannedItems]);
    
    const handleGeneratePdf = () => {
        const doc = new jsPDF({ orientation: "landscape" });
        
        const generateShiftPage = (shiftName: 'Day' | 'Night', items: Press2PlanEntry[], isFirstPage: boolean) => {
            if (!isFirstPage) {
                doc.addPage();
            }

            doc.setFontSize(16);
            doc.text("Press 2 Production Plan", 14, 15);
            doc.setFontSize(10);
            doc.text(`Date: ${format(selectedDate, 'PPP')} | Shift: ${shiftName}`, 14, 22);

            const tableColumn = ["Customer Name", "Order Date", "Item", "Lamination", "Finish", "Planned Qty"];
            const tableRows: any[][] = [];
            
            let totalQuantity = 0;

            items.forEach(entry => {
                totalQuantity += entry.plannedQuantity;

                 const designString = [
                    entry.item.side1Design,
                    (entry.item.side2Design && !(entry.item.lamination === 'BSL' && entry.item.side1Design === entry.item.side2Design)) ? entry.item.side2Design : null
                ].filter(Boolean).join(' / ');

                const itemDescription = `${entry.item.boardType} ${entry.item.thickness}mm ${entry.item.size}ft - ${designString}`;

                tableRows.push([
                    entry.customerName,
                    format(new Date(entry.order?.createdAt || Date.now()), 'PP'),
                    itemDescription,
                    entry.plannedLamination,
                    entry.item.laminateFinish || 'N/A',
                    { content: entry.plannedQuantity.toLocaleString(), styles: { halign: 'right' } }
                ]);
            });

            autoTable(doc, {
                head: [tableColumn],
                body: tableRows,
                startY: 30,
                foot: [['Total', '', '', '', '', { content: totalQuantity.toLocaleString(), styles: { halign: 'right' } }]],
                footStyles: { fontStyle: 'bold', fillColor: [230, 230, 230], textColor: 20 },
                headStyles: { fillColor: [41, 128, 185] },
                columnStyles: {
                    2: { cellWidth: 100 }, // Item column
                    5: { cellWidth: 20 }, // Planned Qty
                }
            });
        };
        
        if (dayShiftItems.length > 0) {
            generateShiftPage('Day', dayShiftItems, true);
        }
        if (nightShiftItems.length > 0) {
            generateShiftPage('Night', nightShiftItems, dayShiftItems.length === 0);
        }
        
        if(dayShiftItems.length === 0 && nightShiftItems.length === 0) {
            toast({title: "No Data", description: "There is no planned production data to generate a PDF for."});
            return;
        }

        doc.save(`Press2_Plan_${dateParam}.pdf`);
    };

    const renderPlannedItemsTable = (items: Press2PlanEntry[]) => (
         <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Item Details</TableHead>
                    <TableHead>Lamination</TableHead>
                    <TableHead>Finish</TableHead>
                    <TableHead className="text-right">Planned Qty</TableHead>
                    {!isFrozen && <TableHead className="w-[100px] text-right">Actions</TableHead>}
                </TableRow>
            </TableHeader>
            <TableBody>
                {items.map(entry => (
                    <TableRow key={entry.id}>
                        <TableCell className="font-medium">{entry.customerName}</TableCell>
                        <TableCell>
                            <div className="font-medium">{entry.item.boardType} ${entry.item.thickness}mm ${entry.item.size}ft</div>
                            <div className="text-muted-foreground text-xs">{entry.item.side1Design}{entry.item.side2Design && !(entry.item.lamination === 'BSL' && entry.item.side1Design === entry.item.side2Design) ? ` / ${entry.item.side2Design}` : ''}</div>
                        </TableCell>
                        <TableCell className="font-medium">{entry.plannedLamination}</TableCell>
                        <TableCell className="font-medium">{entry.item.laminateFinish || 'N/A'}</TableCell>
                        <TableCell className="text-right font-bold">{entry.plannedQuantity.toLocaleString()}</TableCell>
                        {!isFrozen &&
                            <TableCell>
                                    <div className="flex items-center justify-end gap-2">
                                    <Button variant="ghost" size="icon" onClick={() => handleDeleteEntry(entry.id)}>
                                        <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                </div>
                            </TableCell>
                        }
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );


    return (
        <MainLayout>
             <ErrorDetailModal error={error} onClose={() => setError(null)} />
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                    <PageHeader 
                        title="Press 2 Production Plan"
                        description={`Planning for ${format(selectedDate, 'PPP')}`}
                    />
                    <div className="flex gap-2">
                         <Button size="sm" variant="outline" onClick={handleGeneratePdf}>
                            <FileText className="mr-2 h-4 w-4" />
                            Generate PDF
                        </Button>
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href={`/production/plan?date=${dateParam}`}>
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back to Plan
                            </Link>
                        </Button>
                    </div>
                </div>
                
                {!isFrozen && (
                    <>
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
                                                    <CommandEmpty>No orders with plannable items found for today.</CommandEmpty>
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
                    </>
                )}


                <Card>
                    <CardHeader>
                        <CardTitle>Planned for Today</CardTitle>
                        <CardDescription>Items already scheduled for Press 2 on {format(selectedDate, 'PPP')}.</CardDescription>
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
                               <TabsContent value="day">
                                    {dayShiftItems.length > 0 ? (
                                        renderPlannedItemsTable(dayShiftItems)
                                    ) : (
                                        <div className="text-center text-muted-foreground py-8">No items planned for Day Shift.</div>
                                    )}
                               </TabsContent>
                               <TabsContent value="night">
                                    {nightShiftItems.length > 0 ? (
                                        renderPlannedItemsTable(nightShiftItems)
                                    ) : (
                                        <div className="text-center text-muted-foreground py-8">No items planned for Night Shift.</div>
                                    )}
                               </TabsContent>
                           </Tabs>
                       )}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
