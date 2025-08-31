

"use client";

import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ChevronsUpDown, Check, Loader2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { Order, PackingPlanEntry, OrderItem, ProductVariable } from "@/lib/types";
import { getOrdersFirebase } from "@/data/firebase-data";
import { addPackingPlanEntry, getPackingPlanEntries, deletePackingPlanEntry, getPress1PlanEntries, getPress2PlanEntries } from "@/data/production-plan-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { useOrderFormData } from "@/hooks/use-order-form-data";


type SelectedItemValue = {
    quantity?: number;
    side1Pvc?: string;
    side2Pvc?: string;
};

interface PackingItemSelectionCardProps {
    item: OrderItem;
    pvcTypeOptions: ProductVariable[];
    onValueChange: (itemId: string, values: SelectedItemValue) => void;
}

function PackingItemSelectionCard({ item, pvcTypeOptions, onValueChange }: PackingItemSelectionCardProps) {
    const [isSelected, setIsSelected] = React.useState(false);
    const [values, setValues] = React.useState<SelectedItemValue>({});
    
    const shouldShowSide2 = item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design);

    const handleSelect = () => {
        const nextSelectedState = !isSelected;
        setIsSelected(nextSelectedState);

        if (nextSelectedState) {
            const newValues = { 
                quantity: item.quantity, 
                side1Pvc: item.pvc || pvcTypeOptions[0]?.value, 
                side2Pvc: item.pvc || pvcTypeOptions[0]?.value 
            };
            setValues(newValues);
            onValueChange(item.id, newValues);
        } else {
            setValues({});
            onValueChange(item.id, {});
        }
    };
    
    const handleValueChange = <K extends keyof SelectedItemValue>(key: K, value: SelectedItemValue[K]) => {
        const newValues = { ...values, [key]: value };
        setValues(newValues);
        onValueChange(item.id, newValues);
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
                         <div className="flex items-center gap-2 pt-1">
                            <p className="text-xs font-bold text-primary">Order Qty: {item.quantity} pcs</p>
                            {item.pvc && <p className="text-xs font-semibold text-purple-600">({item.pvc})</p>}
                        </div>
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
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor={`quantity-${item.id}`} className="text-xs">Packing Quantity</Label>
                            <Input
                                id={`quantity-${item.id}`}
                                type="number"
                                placeholder="Enter quantity"
                                value={values.quantity ?? ''}
                                onChange={(e) => handleValueChange('quantity', e.target.value === '' ? undefined : Number(e.target.value))}
                                max={item.quantity}
                            />
                            {values.quantity !== undefined && values.quantity > item.quantity && (
                                <p className="text-xs text-destructive">Cannot exceed order quantity.</p>
                            )}
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor={`s1-pvc-${item.id}`} className="text-xs">Side 1 PVC</Label>
                            <Select 
                                value={values.side1Pvc}
                                onValueChange={(val) => handleValueChange('side1Pvc', val)}
                            >
                                <SelectTrigger><SelectValue placeholder="Select PVC" /></SelectTrigger>
                                <SelectContent>
                                    {pvcTypeOptions.map(pvc => <SelectItem key={pvc.id} value={pvc.value}>{pvc.value}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                         <div className="grid gap-2">
                            <Label htmlFor={`s2-pvc-${item.id}`} className="text-xs">Side 2 PVC</Label>
                             <Select
                                value={values.side2Pvc}
                                onValueChange={(val) => handleValueChange('side2Pvc', val)}
                             >
                                <SelectTrigger><SelectValue placeholder="Select PVC" /></SelectTrigger>
                                <SelectContent>
                                    {pvcTypeOptions.map(pvc => <SelectItem key={pvc.id} value={pvc.value}>{pvc.value}</SelectItem>)}
                                </SelectContent>
                            </Select>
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
    const { productConfig } = useOrderFormData();
    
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
            const packingItems = await getPackingPlanEntries(dateParam);
            setPlannedItems(packingItems);
        } catch (error) {
            toast({ title: "Error", description: "Could not load existing packing plan.", variant: "destructive" });
        }
    }, [dateParam, toast]);
    
    React.useEffect(() => {
        const fetchInitialData = async () => {
            setLoading(true);
            try {
                const allOrders = await getOrdersFirebase();
                const packingItems = dateParam ? await getPackingPlanEntries(dateParam) : [];
                const plannedItemIds = new Set(packingItems.map(p => p.item.id));

                const ordersForPacking = allOrders.filter(o => 
                    o.items.some(item => 
                        item.orderItemStatus === 'Pending Packing' && !plannedItemIds.has(item.id)
                    )
                );

                setOrders(ordersForPacking);
                setPlannedItems(packingItems);
            } catch (error) {
                toast({ title: "Error", description: "Could not load initial data.", variant: "destructive" });
            } finally {
                setLoading(false);
            }
        };
        fetchInitialData();
    }, [dateParam, toast]);
    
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
                    side1Pvc: value.side1Pvc,
                    side2Pvc: value.side2Pvc,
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
            
            // Refetch orders to update the dropdown list
            const allOrders = await getOrdersFirebase();
            const packingItems = await getPackingPlanEntries(dateParam);
            const plannedItemIds = new Set(packingItems.map(p => p.item.id));
            const ordersForPacking = allOrders.filter(o => 
                o.items.some(item => 
                    item.orderItemStatus === 'Pending Packing' && !plannedItemIds.has(item.id)
                )
            );
            setOrders(ordersForPacking);
            setPlannedItems(packingItems);

        } catch (error) {
            toast({ title: "Error", description: "Failed to save plan.", variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };
    
     const handleDeleteEntry = async (entryId: string) => {
        if (!dateParam) return;

        try {
            await deletePackingPlanEntry(dateParam, entryId);
            toast({ title: "Entry Deleted", description: "The item has been removed from the plan." });
            
            // Refetch all data to ensure consistency
             const allOrders = await getOrdersFirebase();
            const packingItems = await getPackingPlanEntries(dateParam);
            const plannedItemIds = new Set(packingItems.map(p => p.item.id));
            const ordersForPacking = allOrders.filter(o => 
                o.items.some(item => 
                    item.orderItemStatus === 'Pending Packing' && !plannedItemIds.has(item.id)
                )
            );
            setOrders(ordersForPacking);
            setPlannedItems(packingItems);

        } catch (error) {
            toast({ title: "Error", description: "Failed to delete the plan entry.", variant: "destructive" });
        }
    };


    const itemsForSelectedOrder = React.useMemo(() => {
        if (!selectedOrder) return [];
        const plannedItemIds = new Set(plannedItems.map(p => p.item.id));
        return selectedOrder.items.filter(item => 
            item.orderItemStatus === 'Pending Packing' && !plannedItemIds.has(item.id)
        );
    }, [selectedOrder, plannedItems]);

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
                        <CardDescription>Choose an order with items pending for packing.</CardDescription>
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
                                            <CommandEmpty>No orders waiting for packing.</CommandEmpty>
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
                            <CardDescription>Only items with status 'Pending Packing' are shown.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {itemsForSelectedOrder.length > 0 ? (
                                itemsForSelectedOrder.map((item) => (
                                    <PackingItemSelectionCard 
                                        key={item.id}
                                        item={item}
                                        pvcTypeOptions={productConfig?.pvcTypeOptions || []}
                                        onValueChange={handleItemValueChange}
                                    />
                                ))
                            ) : (
                                <div className="text-center text-muted-foreground py-4">
                                    No more items from this order are waiting for packing.
                                </div>
                            )}
                        </CardContent>
                         {itemsForSelectedOrder.length > 0 && (
                            <div className="p-6 pt-0 flex justify-end">
                                <Button onClick={handleSavePlan} disabled={isSaving}>
                                    {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Add to Packing Plan
                                </Button>
                            </div>
                         )}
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
                                                <div className="text-muted-foreground text-xs">{entry.item.lamination} - {entry.item.side1Design}{entry.item.side2Design && ` / ${entry.item.side2Design}`}</div>
                                                <div className="text-purple-600 text-xs font-semibold">S1: {entry.side1Pvc || 'N/A'} | S2: {entry.side2Pvc || 'N/A'}</div>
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
