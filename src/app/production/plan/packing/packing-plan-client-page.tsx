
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
import { Order, PackingPlanEntry, OrderItem } from "@/lib/types";
import { getOrdersFirebase, getProductConfig, updateOrderFirebase } from "@/data/firebase-data";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { addPackingPlanEntry, getPackingPlanEntries, deletePackingPlanEntry, getPress1PlanEntries, getPress2PlanEntries } from "@/data/production-plan-data";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/context/auth-context";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";


type SelectedItemValue = {
    quantity?: number;
};

interface PackingItemSelectionCardProps {
    item: OrderItem;
    remainingQuantity: number;
    onValueChange: (itemId: string, values: SelectedItemValue) => void;
}

function PackingItemSelectionCard({ item, remainingQuantity, onValueChange }: PackingItemSelectionCardProps) {
    const [isSelected, setIsSelected] = React.useState(false);
    const [quantity, setQuantity] = React.useState<number | undefined>(undefined);
    
    const shouldShowSide2 = item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design);

    const handleSelect = () => {
        const nextSelectedState = !isSelected;
        setIsSelected(nextSelectedState);

        if (nextSelectedState) {
            setQuantity(remainingQuantity);
            onValueChange(item.id, { quantity: remainingQuantity });
        } else {
            setQuantity(undefined);
            onValueChange(item.id, { quantity: undefined });
        }
    };
    
    const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value === '' ? undefined : Number(e.target.value);
        setQuantity(value);
        onValueChange(item.id, { quantity: value });
    }

    return (
        <Card className={isSelected ? 'border-primary' : ''}>
            <CardContent className="p-4 flex flex-col gap-4">
                <div className="flex justify-between items-start">
                    <div className="space-y-1">
                        <p className="font-semibold">{item.boardType} {item.thickness}mm {item.size}ft</p>
                        <p className="text-sm text-muted-foreground">
                            {item.lamination}{item.lamination !== 'Plain' ? ` - ${item.laminateFinish}` : ''}
                        </p>
                        {item.lamination !== 'Plain' && (
                            <p className="text-xs text-muted-foreground">
                                {item.side1Design} {shouldShowSide2 ? `/ ${item.side2Design}` : ''}
                            </p>
                        )}
                        <p className="text-xs font-bold text-primary">Order Qty: {item.quantity} pcs / Rem: {remainingQuantity} pcs</p>
                    </div>
                    <Button 
                        type="button" 
                        variant={isSelected ? 'default' : 'outline'}
                        onClick={handleSelect}
                    >
                        {isSelected ? 'Selected' : 'Select'}
                    </Button>
                </div>

                {isSelected && (
                    <div className="grid grid-cols-1 gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor={`quantity-${item.id}`} className="text-xs">Packing Quantity</Label>
                            <Input
                                id={`quantity-${item.id}`}
                                type="number"
                                placeholder="Enter quantity"
                                value={quantity ?? ''}
                                onChange={handleQuantityChange}
                                max={remainingQuantity}
                            />
                            {quantity !== undefined && quantity > remainingQuantity && (
                                <p className="text-xs text-destructive">Cannot exceed remaining quantity.</p>
                            )}
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

export function PackingPlanClientPage() {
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
    const [plannedItems, setPlannedItems] = React.useState<PackingPlanEntry[]>([]);

    const fetchPlannedItems = React.useCallback(async () => {
        if (!dateParam) return;
        try {
            const press1Items = await getPress1PlanEntries(dateParam);
            const press2Items = await getPress2PlanEntries(dateParam);
            const packingItems = await getPackingPlanEntries(dateParam);
            
            const allPlanned = [...press1Items, ...press2Items, ...packingItems];
            
            const plannedQtyMap = allPlanned.reduce((acc, entry) => {
                acc[entry.item.id] = (acc[entry.item.id] || 0) + entry.plannedQuantity;
                return acc;
            }, {} as Record<string, number>);

            setPlannedItems(packingItems);
            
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
                const allOrders = await getOrdersFirebase();
                const activeOrders = allOrders.filter(o => o.status === 'active');
                setOrders(activeOrders);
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
            .filter(([, value]) => value.quantity !== undefined && value.quantity > 0)
            .map(([itemId, value]) => {
                const originalItem = selectedOrder.items.find(i => i.id === itemId);
                if (!originalItem) return null;
                return {
                    orderId: selectedOrder.id,
                    customerName: selectedOrder.customerName,
                    item: originalItem,
                    plannedQuantity: value.quantity!,
                }
            }).filter(Boolean);

        if (itemsToSave.length === 0) {
            toast({ title: "No Items to Save", description: "Please select items and enter a quantity.", variant: "destructive" });
            return;
        }
        
        setIsSaving(true);
        try {
            for (const entry of itemsToSave) {
                if (entry) {
                    await addPackingPlanEntry(dateParam, entry);
                }
            }
            toast({ title: "Plan Saved", description: "Packing plan has been updated." });
            setSelectedOrder(null);
            setSelectedItems({});
            await fetchPlannedItems();
        } catch (error) {
            toast({ title: "Error", description: "Failed to save plan.", variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };
    
     const handleDeleteEntry = async (entryId: string) => {
        if (!dateParam) return;

        const entryToDelete = plannedItems.find(p => p.id === entryId);
        if (!entryToDelete) {
            toast({ title: "Error", description: "Could not find the plan entry to delete.", variant: "destructive" });
            return;
        }
        try {
            await deletePackingPlanEntry(dateParam, entryId);
            toast({ title: "Entry Deleted", description: "The item has been removed from the plan." });
            
            const [press1Items, press2Items, packingItems] = await Promise.all([
                getPress1PlanEntries(dateParam),
                getPress2PlanEntries(dateParam),
                getPackingPlanEntries(dateParam)
            ]);
            const allPlanned = [...press1Items, ...press2Items, ...packingItems];
            const plannedQtyMap = allPlanned.reduce((acc, entry) => {
                acc[entry.item.id] = (acc[entry.item.id] || 0) + entry.plannedQuantity;
                return acc;
            }, {} as Record<string, number>);

            const order = await getOrderByIdFirebase(entryToDelete.orderId);
            if (!order) return;

            const itemToUpdate = order.items.find(i => i.id === entryToDelete.item.id);
            if (itemToUpdate) {
                const newRemainingQty = itemToUpdate.quantity - (plannedQtyMap[itemToUpdate.id] || 0);
                
                if (newRemainingQty === itemToUpdate.quantity) {
                    const updatedItems = order.items.map(i => 
                        i.id === itemToUpdate.id ? { ...i, orderItemStatus: 'Draft' } : i
                    );
                    await updateOrderFirebase(order.id, { items: updatedItems });
                    toast({ title: "Status Updated", description: "Item status reverted to Draft as it's no longer in any plan." });
                }
            }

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
                        title="Packing Machine Plan"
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
                        <CardDescription>Choose an active order to plan for packing.</CardDescription>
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
                            <CardTitle>Select Items for Packing</CardTitle>
                            <CardDescription>Only items requiring PVC are shown.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {selectedOrder.items.filter(item => item.pvc && item.pvc !== 'No PVC' && (item.remainingqty ?? item.quantity) > 0).map((item) => (
                                <PackingItemSelectionCard 
                                    key={item.id}
                                    item={item}
                                    remainingQuantity={item.remainingqty ?? item.quantity}
                                    onValueChange={handleItemValueChange}
                                />
                            ))}
                        </CardContent>
                         <div className="p-6 pt-0 flex justify-end">
                            <Button onClick={handleSavePlan} disabled={isSaving}>
                                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Save Packing Plan
                            </Button>
                        </div>
                    </Card>
                )}

                <Card>
                    <CardHeader>
                        <CardTitle>Planned for Today</CardTitle>
                        <CardDescription>Items already scheduled for Packing on {format(selectedDate, 'PPP')}.</CardDescription>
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
                             <div className="text-center text-muted-foreground py-8">No items planned for Packing on this date.</div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
