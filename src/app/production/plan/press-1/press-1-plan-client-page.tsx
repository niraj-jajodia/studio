
"use client";

import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ChevronsUpDown, Check, Loader2, Trash2 } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Order, Press1PlanEntry, ProductConfig } from "@/lib/types";
import { getOrdersFirebase, getProductConfig } from "@/data/firebase-data";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { ItemSelectionCard } from "@/components/production/press/item-selection-card";
import { addPress1PlanEntry, getPress1PlanEntries, deletePress1PlanEntry, getPress2PlanEntries } from "@/data/production-plan-data";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/context/auth-context";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";


type SelectedItemValue = {
    quantity?: number;
    lamination?: string;
};

export function Press1PlanClientPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { toast } = useToast();
    const { setIsNavigating } = useAuth();
    
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [loading, setLoading] = React.useState(true);
    const [isSaving, setIsSaving] = React.useState(false);
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
    const [isOrderPopoverOpen, setOrderPopoverOpen] = React.useState(false);
    const [selectedItems, setSelectedItems] = React.useState<Record<string, SelectedItemValue>>({});
    const [plannedItems, setPlannedItems] = React.useState<Press1PlanEntry[]>([]);
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);


    const fetchPlannedItems = React.useCallback(async () => {
        if (!dateParam) return;
        try {
            // Fetch plans for both presses to calculate remaining quantities accurately
            const [press1Items, press2Items] = await Promise.all([
                getPress1PlanEntries(dateParam),
                getPress2PlanEntries(dateParam)
            ]);
            
            const allPlanned = [...press1Items, ...press2Items];
            
            const plannedQtyMap = allPlanned.reduce((acc, entry) => {
                acc[entry.item.id] = (acc[entry.item.id] || 0) + entry.plannedQuantity;
                return acc;
            }, {} as Record<string, number>);

            setPlannedItems(press1Items); // Only set press 1 items for display on this page
            
            // Update remaining quantities for all orders
            setOrders(prevOrders => prevOrders.map(order => ({
                ...order,
                items: order.items.map(item => ({
                    ...item,
                    remainingqty: item.quantity - (plannedQtyMap[item.id] || 0)
                }))
            })));
            
        } catch (error) {
            toast({ title: "Error", description: "Could not load existing plan for production.", variant: "destructive" });
        }
    }, [dateParam, toast]);
    
    React.useEffect(() => {
        const fetchInitialData = async () => {
            setLoading(true);
            try {
                const [allOrders, config] = await Promise.all([
                    getOrdersFirebase(),
                    getProductConfig()
                ]);
                const activeOrders = allOrders.filter(o => o.status === 'active');
                setOrders(activeOrders);
                setProductConfig(config);
                await fetchPlannedItems();
            } catch (error) {
                toast({ title: "Error", description: "Could not load initial data.", variant: "destructive" });
            } finally {
                setLoading(false);
            }
        };
        fetchInitialData();
    }, [toast, fetchPlannedItems]);
    
    const handleItemValueChange = (itemId: string, values: SelectedItemValue) => {
        setSelectedItems(prev => ({
            ...prev,
            [itemId]: { ...prev[itemId], ...values }
        }));
    }

    const handleSavePlan = async () => {
        if (!dateParam || !selectedOrder) return;
        
        const itemsToSave = Object.entries(selectedItems)
            .filter(([, value]) => value.quantity !== undefined && value.quantity > 0 && value.lamination)
            .map(([itemId, value]) => {
                const originalItem = selectedOrder.items.find(i => i.id === itemId);
                if (!originalItem) return null;
                return {
                    orderId: selectedOrder.id,
                    customerName: selectedOrder.customerName,
                    item: originalItem,
                    plannedQuantity: value.quantity!,
                    plannedLamination: value.lamination!,
                }
            }).filter(Boolean);

        if (itemsToSave.length === 0) {
            toast({ title: "No Items to Save", description: "Please select items and enter a quantity and lamination.", variant: "destructive" });
            return;
        }
        
        setIsSaving(true);
        try {
            for (const entry of itemsToSave) {
                if (entry) {
                    await addPress1PlanEntry(dateParam, entry);
                }
            }
            toast({ title: "Plan Saved", description: "Press 1 production plan has been updated." });
            // Reset selection
            setSelectedOrder(null);
            setSelectedItems({});
            // Refresh the list of planned items
            await fetchPlannedItems();
        } catch (error) {
            toast({ title: "Error", description: "Failed to save plan.", variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };
    
     const handleDeleteEntry = async (entryId: string) => {
        if (!dateParam) return;
        try {
            await deletePress1PlanEntry(dateParam, entryId);
            toast({ title: "Entry Deleted", description: "The item has been removed from the plan." });
            await fetchPlannedItems();
        } catch (error) {
            toast({ title: "Error", description: "Failed to delete the plan entry.", variant: "destructive" });
        }
    };


    return (
        <MainLayout>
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
                            <div className="flex items-center justify-center p-8">
                                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                            </div>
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
                                                        setSelectedOrder(order);
                                                        setSelectedItems({});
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
                            {selectedOrder.items.filter(item => item.lamination !== 'Plain' && item.orderItemStatus !== 'Fulfilled from Ready Stock' && (item.remainingqty ?? item.quantity) > 0).map((item) => (
                                <ItemSelectionCard 
                                    key={item.id}
                                    item={item}
                                    remainingQuantity={item.remainingqty ?? item.quantity}
                                    onValueChange={handleItemValueChange}
                                    laminationOptions={productConfig?.laminationOptions || []}
                                />
                            ))}
                        </CardContent>
                         <div className="p-6 pt-0 flex justify-end">
                            <Button onClick={handleSavePlan} disabled={isSaving}>
                                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Save Press 1 Plan
                            </Button>
                        </div>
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
                        ) : plannedItems.length > 0 ? (
                             <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Customer</TableHead>
                                        <TableHead>Item Details</TableHead>
                                        <TableHead>Lamination</TableHead>
                                        <TableHead className="text-right">Planned Qty</TableHead>
                                        <TableHead className="w-[50px]"></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {plannedItems.map(entry => (
                                        <TableRow key={entry.id}>
                                            <TableCell className="font-medium">{entry.customerName}</TableCell>
                                            <TableCell>
                                                <div className="font-medium">{entry.item.boardType} {entry.item.thickness}mm {entry.item.size}ft</div>
                                                <div className="text-muted-foreground text-xs">{entry.item.lamination} - {entry.item.side1Design} {entry.item.side2Design && ` / ${entry.item.side2Design}`}</div>
                                            </TableCell>
                                            <TableCell className="font-medium">{entry.plannedLamination}</TableCell>
                                            <TableCell className="text-right font-bold">{entry.plannedQuantity.toLocaleString()}</TableCell>
                                            <TableCell>
                                                 <Button variant="ghost" size="icon" onClick={() => handleDeleteEntry(entry.id)}>
                                                    <Trash2 className="h-4 w-4 text-destructive" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        ) : (
                             <div className="text-center text-muted-foreground py-8">No items planned for Press 1 on this date.</div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
