

"use client";

import * as React from "react";
import * as z from "zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, ChevronsUpDown, Check, Undo2, Pencil, Trash2, Upload, Eye, FileSpreadsheet, Filter, Save, RefreshCw, Download, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { Order, OrderItem, GoodsReturn, PackingPlanEntry, ProductVariable, ReportInfo } from "@/lib/types";
import { getOrdersFirebase, getProductionReports } from "@/data/firebase-data";
import { addPackingPlanEntry, getPackingPlanEntries, deletePackingPlanEntry } from "@/data/production-plan-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useOrderFormData } from "@/hooks/use-order-form-data";
import { useRouter } from "next/navigation";


const getItemDisplayString = (item: OrderItem) => {
    const designs = (item.side1Design && item.side1Design === item.side2Design) 
        ? [item.side1Design] 
        : [item.side1Design, item.side2Design];

    const designsString = designs.filter(Boolean).join(' / ');

    return [
        item.lamination,
        designsString,
        item.laminateFinish,
        item.pvc,
    ].filter(Boolean).join(' - ');
};

type SelectedItemValue = {
    quantity?: number;
    side1Pvc?: string;
    side2Pvc?: string;
};

interface PackingItemSelectionCardProps {
    item: OrderItem;
    pvcTypeOptions: ProductVariable[];
    onValueChange: (itemId: string, values: SelectedItemValue) => void;
    isSelected: boolean;
    onSelectToggle: (itemId: string) => void;
}

function PackingItemSelectionCard({ item, pvcTypeOptions, onValueChange, isSelected, onSelectToggle }: PackingItemSelectionCardProps) {
    const [values, setValues] = React.useState<SelectedItemValue>({ quantity: item.quantity });
    
    const shouldShowSide2 = item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design);
    const orderQuantity = item.quantity;
    
    React.useEffect(() => {
        if(isSelected) {
            const newValues: SelectedItemValue = { 
                quantity: orderQuantity,
            };
            if (item.pvc === 'One Side PVC' || item.pvc === 'Both Side PVC') {
                 newValues.side1Pvc = item.side1Pvc;
            }
             if (item.pvc === 'Both Side PVC') {
                newValues.side2Pvc = item.side2Pvc;
            }
            setValues(newValues);
            onValueChange(item.id, newValues);
        } else {
            // When deselecting, we need to signal a removal
            onValueChange(item.id, {});
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isSelected, item, orderQuantity]);
    
    const handleValueChange = <K extends keyof SelectedItemValue>(key: K, value: SelectedItemValue[K]) => {
        const newValues = { ...values, [key]: value };
        setValues(newValues);
        onValueChange(item.id, newValues);
    }
    
    const showSide1Pvc = item.pvc === 'One Side PVC' || item.pvc === 'Both Side PVC';
    const showSide2Pvc = item.pvc === 'Both Side PVC';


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
                        onClick={() => onSelectToggle(item.id)}
                    >
                        {isSelected ? 'Selected' : 'Select'}
                    </Button>
                </div>

                {isSelected && (
                     <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                         {showSide1Pvc && (
                            <div className="grid gap-2">
                                <Label htmlFor={`s1-pvc-${item.id}`} className="text-xs">Side 1 PVC</Label>
                                <Select 
                                    value={values.side1Pvc}
                                    onValueChange={(val) => handleValueChange('side1Pvc', val)}
                                    disabled={!!item.side1Pvc}
                                >
                                    <SelectTrigger><SelectValue placeholder="Select PVC" /></SelectTrigger>
                                    <SelectContent>
                                        {pvcTypeOptions.map(pvc => <SelectItem key={pvc.id} value={pvc.value}>{pvc.value}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                         )}
                         {showSide2Pvc && (
                             <div className="grid gap-2">
                                <Label htmlFor={`s2-pvc-${item.id}`} className="text-xs">Side 2 PVC</Label>
                                 <Select
                                    value={values.side2Pvc}
                                    onValueChange={(val) => handleValueChange('side2Pvc', val)}
                                    disabled={!!item.side2Pvc}
                                 >
                                    <SelectTrigger><SelectValue placeholder="Select PVC" /></SelectTrigger>
                                    <SelectContent>
                                        {pvcTypeOptions.map(pvc => <SelectItem key={pvc.id} value={pvc.value}>{pvc.value}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                         )}
                          <div className="grid gap-2">
                            <Label htmlFor={`qty-${item.id}`} className="text-xs">Planned Quantity</Label>
                            <Input 
                                id={`qty-${item.id}`}
                                type="number" 
                                value={values.quantity || ''}
                                onChange={(e) => handleValueChange('quantity', Number(e.target.value))}
                                max={orderQuantity}
                                min={1}
                            />
                          </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function ErrorModal({ error, onClose }: { error: string | null; onClose: () => void }) {
    if (!error) return null;
    return (
        <Dialog open={!!error} onOpenChange={(isOpen) => !isOpen && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><AlertTriangle className="text-destructive"/> Error Occurred</DialogTitle>
                    <DialogDescription>
                       There was an error while trying to perform the last action. Please see the details below.
                    </DialogDescription>
                </DialogHeader>
                <div className="p-4 bg-muted text-destructive rounded-md text-sm overflow-y-auto max-h-60">
                    {error}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function PackingPlanClientPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const { productConfig } = useOrderFormData();
    
    const [returns, setReturns] = React.useState<GoodsReturn[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [isSaving, setIsSaving] = React.useState(false);
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
    const [selectedItems, setSelectedItems] = React.useState<Record<string, SelectedItemValue>>({});
    const [isOrderPopoverOpen, setOrderPopoverOpen] = React.useState(false);
    const [plannedItems, setPlannedItems] = React.useState<PackingPlanEntry[]>([]);
    const [fetchError, setFetchError] = React.useState<string | null>(null);
    const [isFrozen, setIsFrozen] = React.useState(false);
    
    const dateParam = React.useMemo(() => new URLSearchParams(window.location.search).get('date'), []);
    
    const fetchInitialData = React.useCallback(async () => {
        setLoading(true);
        setFetchError(null);
        try {
            const [allOrders, packingItems, allReports] = await Promise.all([
                getOrdersFirebase(),
                getPackingPlanEntries(dateParam || format(new Date(), "yyyy-MM-dd")),
                getProductionReports(),
            ]);

            const plannedItemIds = new Set(packingItems.map(p => p.item.id));
            
             const ordersForPacking = allOrders.filter(order => {
                if (order.status !== 'active') return false;
                if (!Array.isArray(order.items)) return false;

                return order.items.some(item => 
                    item.orderItemStatus === 'Pending Packing' &&
                    !plannedItemIds.has(item.id)
                );
            });


            setOrders(ordersForPacking);
            setPlannedItems(packingItems);
            setIsFrozen(!!allReports[dateParam!]?.isFrozen);
        } catch (error: any) {
             setFetchError(error.message || "An unknown error occurred while fetching data.");
             toast({ title: "Error", description: "Failed to load data.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast, dateParam]);

    const selectedDate = dateParam ? new Date(dateParam) : new Date();

    React.useEffect(() => {
        fetchInitialData();
    }, [fetchInitialData]);

    const handleSelectToggle = (itemId: string) => {
        setSelectedItems(prev => {
            const newSelected = { ...prev };
            if (newSelected[itemId]) {
                delete newSelected[itemId];
            } else {
                const item = itemsForSelectedOrder.find(i => i.id === itemId);
                if (item) {
                     newSelected[itemId] = { quantity: item.quantity };
                }
            }
            return newSelected;
        });
    }

    const handleItemValueChange = (itemId: string, values: SelectedItemValue) => {
        setSelectedItems(prev => {
            const newSelectedItems = { ...prev };
            if (Object.keys(values).length === 0 || !values.quantity) {
                 if(newSelectedItems[itemId]) delete newSelectedItems[itemId];
            } else {
                newSelectedItems[itemId] = { ...newSelectedItems[itemId], ...values };
            }
            return newSelectedItems;
        });
    }

    const handleSavePlan = async () => {
        if (!dateParam || !selectedOrder) return;
        
        const itemsToSave = Object.keys(selectedItems)
            .map(itemId => {
                const value = selectedItems[itemId];
                const originalItem = selectedOrder.items.find(i => i.id === itemId);
                if (!originalItem || !value?.quantity || value.quantity <= 0) return null;
                return {
                    orderId: selectedOrder.id,
                    customerName: selectedOrder.customerName,
                    item: originalItem,
                    plannedQuantity: value.quantity,
                    side1Pvc: value.side1Pvc,
                    side2Pvc: value.side2Pvc,
                }
            }).filter(Boolean);

        if (itemsToSave.length === 0) {
            toast({ title: "No Items to Save", description: "Please select items and ensure their quantities are greater than zero.", variant: "destructive" });
            return;
        }
        
        setIsSaving(true);
        setFetchError(null);
        try {
            for (const entry of itemsToSave) {
                if (entry) {
                    await addPackingPlanEntry(dateParam, entry);
                }
            }
            toast({ title: "Plan Saved", description: "Packing plan has been updated." });
            setSelectedOrder(null);
            setSelectedItems({});
            
            await fetchInitialData();

        } catch (error: any) {
            setFetchError(error.message || "An unknown error occurred while saving the plan.");
            toast({ title: "Error", description: `Failed to save plan.`, variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };
    
    const handleDeleteEntry = async (entryId: string) => {
        if (!dateParam) return;
        setFetchError(null);
        try {
            await deletePackingPlanEntry(dateParam, entryId);
            toast({ title: "Entry Deleted", description: "The item has been removed from the plan." });
            
            await fetchInitialData();

        } catch (error: any) {
            setFetchError(error.message || "An unknown error occurred while deleting.");
            toast({ title: "Error", description: "Failed to delete the plan entry.", variant: "destructive" });
        }
    };


    const itemsForSelectedOrder = React.useMemo(() => {
        if (!selectedOrder || !Array.isArray(selectedOrder.items)) return [];
        return selectedOrder.items
            .filter(item =>
                item.orderItemStatus === 'Pending Packing' &&
                (item.pvc === 'One Side PVC' || item.pvc === 'Both Side PVC')
            );
    }, [selectedOrder]);

  return (
    <MainLayout>
      <ErrorModal error={fetchError} onClose={() => setFetchError(null)} />
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <PageHeader
            title="Packing Machine Plan"
            description={`Planning for ${format(selectedDate, 'PPP')}`}
          />
          <div className="flex gap-2">
            <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
              <Link href={`/production/plan?date=${dateParam}`}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Link>
            </Button>
          </div>
        </div>

        {!isFrozen && (
        <>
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
                        <CardDescription>Only items with status 'Pending Packing' and requiring PVC are shown.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {itemsForSelectedOrder.length > 0 ? (
                            itemsForSelectedOrder.map((item) => (
                                <PackingItemSelectionCard 
                                    key={item.id}
                                    item={item}
                                    pvcTypeOptions={productConfig?.pvcTypeOptions || []}
                                    onValueChange={handleItemValueChange}
                                    isSelected={!!selectedItems[item.id]}
                                    onSelectToggle={handleSelectToggle}
                                />
                            ))
                        ) : (
                            <div className="text-center text-muted-foreground py-4">
                                No remaining items from this order are waiting for packing.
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
        </>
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
                                {!isFrozen && <TableHead className="w-[50px]"></TableHead>}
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
                                    {!isFrozen && (
                                    <TableCell>
                                         <Button variant="ghost" size="icon" onClick={() => handleDeleteEntry(entry.id)}>
                                            <Trash2 className="h-4 w-4 text-destructive" />
                                        </Button>
                                    </TableCell>
                                    )}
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
