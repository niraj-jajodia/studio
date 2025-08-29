
"use client";

import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ChevronsUpDown, Check, Loader2, Trash2, Pencil } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Order, Press1PlanEntry, ProductConfig, OrderItem, ProductionShift } from "@/lib/types";
import { getOrdersFirebase, getProductConfig, updateOrderFirebase, getOrderByIdFirebase } from "@/data/firebase-data";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { ItemSelectionCard } from "@/components/production/press/item-selection-card";
import { addPress1PlanEntry, getPress1PlanEntries, deletePress1PlanEntry, getPress2PlanEntries, updatePress1PlanEntry, getPackingPlanEntries } from "@/data/production-plan-data";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/context/auth-context";
import { EditPressPlanEntryModal } from "@/components/production/press/edit-press-plan-entry-modal";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShiftSelectionModal } from "@/components/production/press/shift-selection-modal";


export function Press1PlanClientPage() {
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
    const [plannedItems, setPlannedItems] = React.useState<Press1PlanEntry[]>([]);
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [editingEntry, setEditingEntry] = React.useState<Press1PlanEntry | null>(null);


    const fetchPlannedItems = React.useCallback(async () => {
        if (!dateParam) return;
        setLoading(true);
        try {
            const [press1Items, press2Items, packingItems, allOrders, config] = await Promise.all([
                getPress1PlanEntries(dateParam),
                getPress2PlanEntries(dateParam),
                getPackingPlanEntries(dateParam),
                getOrdersFirebase(),
                getProductConfig()
            ]);
            
            setPlannedItems(press1Items);
            setProductConfig(config);

            const allPressItems = [...press1Items, ...press2Items, ...packingItems];
            const newPlannedQtyMap = allPressItems.reduce((acc, entry) => {
                acc[entry.item.id] = (acc[entry.item.id] || 0) + entry.plannedQuantity;
                return acc;
            }, {} as Record<string, number>);

            const activeOrders = allOrders
                .filter(o => o.status === 'active' || o.status === 'completed')
                .map(order => ({
                    ...order,
                    items: order.items.map(item => ({
                        ...item,
                        remainingqty: item.quantity - (newPlannedQtyMap[item.id] || 0)
                    }))
                }));
            
            setOrders(activeOrders);

        } catch (error) {
            toast({ title: "Error", description: "Could not load existing plan for production.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [dateParam, toast]);
    
    React.useEffect(() => {
        fetchPlannedItems();
    }, [fetchPlannedItems]);
    
    const handleOrderSelection = (order: Order | null) => {
        if (!order) {
            setSelectedOrder(null);
            return;
        }

        // Re-fetch everything to ensure remaining quantities are accurate
        setLoading(true);
        fetchPlannedItems().then(() => {
            // After fetching, find the most up-to-date version of the selected order
            setOrders(currentOrders => {
                 const refreshedOrder = currentOrders.find(o => o.id === order.id);
                 setSelectedOrder(refreshedOrder || null);
                 return currentOrders;
            });
            setLoading(false);
        });
    }
    
    const handleAddItemToPlan = async (itemData: { orderId: string; customerName: string; item: OrderItem; plannedQuantity: number; plannedLamination: string; shift: ProductionShift; }) => {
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
            await fetchPlannedItems(); // This will refresh all data including the selected order
        } catch(error) {
            toast({ title: "Error", description: "Could not add item to plan.", variant: "destructive" });
        }
    };
    
     const handleDeleteEntry = async (entryToDelete: Press1PlanEntry) => {
        if (!dateParam) return;
        
        try {
            await deletePress1PlanEntry(dateParam, entryToDelete.id);
            toast({ title: "Entry Deleted", description: "The item has been removed from the plan." });

            const [press1Items, press2Items, packingItems] = await Promise.all([
                getPress1PlanEntries(dateParam),
                getPress2PlanEntries(dateParam),
                getPackingPlanEntries(dateParam)
            ]);
            
            const allPlanned = [...press1Items, ...press2Items, ...packingItems];

            const itemStillPlanned = allPlanned.some(p => p.item.id === entryToDelete.item.id);

            if (!itemStillPlanned) {
                const order = await getOrderByIdFirebase(entryToDelete.orderId);
                if (order) {
                    const updatedItems = order.items.map(i => 
                        i.id === entryToDelete.item.id ? { ...i, orderItemStatus: 'Draft' } : i
                    );
                    await updateOrderFirebase(order.id, { items: updatedItems }, order);
                    toast({ title: "Status Updated", description: "Item status reverted to Draft as it's no longer in any plan." });
                }
            }
            await fetchPlannedItems(); // Refetch to update UI
        } catch (error) {
            console.error(error);
            toast({ title: "Error", description: "Failed to delete the plan entry.", variant: "destructive" });
        }
    };

    const handleUpdateEntry = async (entry: Press1PlanEntry, updates: { plannedQuantity: number; plannedLamination: string; shift?: ProductionShift }) => {
         if (!dateParam) return;
        try {
            await updatePress1PlanEntry(dateParam, entry.id, updates);
            toast({ title: "Entry Updated", description: "The plan item has been updated." });
            setEditingEntry(null);
            await fetchPlannedItems();
        } catch (error) {
            toast({ title: "Error", description: "Failed to update the plan entry.", variant: "destructive" });
        }
    }

    const itemsForSelectedOrder = React.useMemo(() => {
        if (!selectedOrder) return [];
        return selectedOrder.items
            .filter(item => 
                item.lamination !== 'Plain' && 
                item.orderItemStatus !== 'Fulfilled from Ready Stock' && 
                (item.remainingqty ?? item.quantity) > 0
            );
    }, [selectedOrder]);
    
    const dayShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Day'), [plannedItems]);
    const nightShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Night'), [plannedItems]);

    const renderPlannedItemsTable = (items: Press1PlanEntry[]) => (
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
                                <Button variant="ghost" size="icon" onClick={() => setEditingEntry(entry)}>
                                    <Pencil className="h-4 w-4" />
                                </Button>
                                <Button variant="ghost" size="icon" onClick={() => handleDeleteEntry(entry)}>
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                            </div>
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );


    return (
        <MainLayout>
            <EditPressPlanEntryModal
                entry={editingEntry}
                isOpen={!!editingEntry}
                onClose={() => setEditingEntry(null)}
                onSave={handleUpdateEntry}
                laminationOptions={productConfig?.laminationOptions.filter(opt => opt.value !== 'Plain') || []}
                maxQuantity={(editingEntry?.item.quantity || 0)}
            />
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
                                                        handleOrderSelection(order);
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
                            {itemsForSelectedOrder.length > 0 ? (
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
                       <Tabs defaultValue="day">
                           <TabsList className="grid w-full grid-cols-2">
                               <TabsTrigger value="day">Day Shift</TabsTrigger>
                               <TabsTrigger value="night">Night Shift</TabsTrigger>
                           </TabsList>
                           <TabsContent value="day">
                                {loading ? (
                                    <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                                ) : dayShiftItems.length > 0 ? (
                                    renderPlannedItemsTable(dayShiftItems)
                                ) : (
                                    <div className="text-center text-muted-foreground py-8">No items planned for Day Shift.</div>
                                )}
                           </TabsContent>
                           <TabsContent value="night">
                                 {loading ? (
                                    <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                                ) : nightShiftItems.length > 0 ? (
                                    renderPlannedItemsTable(nightShiftItems)
                                ) : (
                                    <div className="text-center text-muted-foreground py-8">No items planned for Night Shift.</div>
                                )}
                           </TabsContent>
                       </Tabs>
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
