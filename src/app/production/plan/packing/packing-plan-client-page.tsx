
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, ChevronsUpDown, Check, Undo2, Pencil, Trash2, Upload, Eye, FileSpreadsheet, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { Order, OrderItem, PackingPlanEntry, ProductConfig } from "@/lib/types";
import { getOrdersFirebase, getProductConfig } from "@/data/firebase-data";
import { addPackingPlanEntry, getPackingPlanEntries, deletePackingPlanEntry, getPress1PlanEntries, getPress2PlanEntries } from "@/data/production-plan-data";
import { getProductionReports } from "@/data/production-reports-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format, parseISO } from "date-fns";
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
import { OrderDetailsModal } from "@/components/orders/order-details-modal";
import { getOrderByIdFirebase } from "@/data/firebase-data";
import { useRouter, useSearchParams } from "next/navigation";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ImportProgressBar } from "@/components/orders/import-progress-bar";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { OrderItemForm } from "@/components/orders/order-item-form";
import { orderItemSchema } from "@/components/orders/order-form";
import { PackingItemSelectionCard } from "@/components/production/packing/packing-item-selection-card";
import { getReadyBoardStock } from "@/data/inventory-data";


function ErrorDetailModal({ error, onClose }: { error: string | null; onClose: () => void }) {
    if (!error) return null;
    return (
        <Dialog open={!!error} onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <AlertTriangle className="text-destructive" />
                        An Error Occurred
                    </DialogTitle>
                    <DialogDescription>
                        There was an issue loading the data for the packing plan. Please see the technical details below.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 my-4 bg-muted text-muted-foreground p-4 rounded-lg text-sm font-mono overflow-y-auto max-h-60">
                    <p className="font-bold text-foreground">Error Details:</p>
                    <p>{error}</p>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export default function PackingPlanClientPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const router = useRouter();
    const searchParams = useSearchParams();

    const [loading, setLoading] = React.useState(true);
    const [error, setError] = React.useState<string | null>(null);
    const [isFrozen, setIsFrozen] = React.useState(false);
    const [plannedItems, setPlannedItems] = React.useState<PackingPlanEntry[]>([]);
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
    const [isOrderPopoverOpen, setOrderPopoverOpen] = React.useState(false);
    
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const fetchInitialData = React.useCallback(async () => {
        if (!dateParam) {
            toast({ title: "Error", description: "Date not specified.", variant: "destructive" });
            router.push("/production/plan");
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const [allOrders, allReports, pConfig, packingItems, press1ItemsData, press2ItemsData, readyStock] = await Promise.all([
                getOrdersFirebase(),
                getProductionReports(),
                getProductConfig(),
                getPackingPlanEntries(dateParam),
                getPress1PlanEntries(dateParam),
                getPress2PlanEntries(dateParam),
                getReadyBoardStock(),
            ]);

            setIsFrozen(!!allReports[dateParam]?.isFrozen);
            setPlannedItems(packingItems);
            setProductConfig(pConfig);

            const allPressItems = [...Object.values(press1ItemsData), ...Object.values(press2ItemsData)];
            const allPlannedItems = [...allPressItems, ...packingItems];
            
            const plannedQtyMap = allPlannedItems.reduce((acc, entry) => {
                acc[entry.item.id!] = (acc[entry.item.id!] || 0) + entry.plannedQuantity;
                return acc;
            }, {} as Record<string, number>);

            const readyStockMap = readyStock.reduce((acc, stockItem) => {
                if(stockItem.orderItemId) {
                    acc[stockItem.orderItemId] = (acc[stockItem.orderItemId] || 0) + stockItem.readyQuantity;
                }
                return acc;
            }, {} as Record<string, number>);

            const activeOrders = allOrders
                .filter(o => o.status === 'active' || o.status === 'completed')
                .map(order => ({
                    ...order,
                    items: order.items.map(item => ({
                        ...item,
                        remainingqty: (readyStockMap[item.id!] || 0) - (plannedQtyMap[item.id!] || 0)
                    }))
                }));
            
            setOrders(activeOrders);

        } catch (error: any) {
            console.error("Failed to load data.", error);
            setError(error.message || "An unknown error occurred while loading data.");
        } finally {
            setLoading(false);
        }
    }, [toast, router, dateParam]);

    React.useEffect(() => {
        fetchInitialData();
    }, [fetchInitialData]);
    
    const handleOrderSelection = (orderId: string | null) => {
        if (orderId === null) {
            setSelectedOrder(null);
            return;
        }
        const order = orders.find(o => o.id === orderId);
        setSelectedOrder(order || null);
    };

    const handleAddItemToPlan = async (data: any) => {
        if (!dateParam) return;
        try {
            await addPackingPlanEntry(dateParam, data);
            toast({ title: "Item Added", description: "Item added to the packing plan." });
            fetchInitialData();
        } catch (e: any) {
            setError(e.message || "Failed to add item.");
        }
    };
    
    const handleDeleteEntry = async (entryId: string) => {
        if (!dateParam) return;
        try {
            await deletePackingPlanEntry(dateParam, entryId);
            toast({ title: "Entry Deleted", description: "The item has been removed from the plan." });
            fetchInitialData();
        } catch (error: any) {
            setError(error.message || "Could not delete plan entry.");
        }
    };
    
     const itemsForSelectedOrder = React.useMemo(() => {
        if (!selectedOrder) return [];
        const refreshedOrder = orders.find(o => o.id === selectedOrder.id);
        if (!refreshedOrder) return [];

        return refreshedOrder.items
            .filter(item => 
                (item.remainingqty ?? 0) > 0 &&
                (item.orderItemStatus === 'Completed' || (item.pvc && item.pvc !== 'No PVC'))
            );
    }, [selectedOrder, orders]);

    
    const handleGeneratePdf = () => {
        const doc = new jsPDF({ orientation: "landscape" });
        doc.setFontSize(16);
        doc.text("Packing Production Plan", 14, 15);
        doc.setFontSize(10);
        doc.text(`Date: ${format(selectedDate, 'PPP')}`, 14, 22);

        const tableColumn = ["Customer Name", "Order Date", "Item", "Side 1 PVC", "Side 2 PVC", "Planned Qty"];
        const tableRows: any[][] = [];
        let totalQuantity = 0;

        plannedItems.forEach(entry => {
            totalQuantity += entry.plannedQuantity;
            const itemDescription = `${entry.item.boardType} ${entry.item.thickness}mm ${entry.item.size}ft`;

            tableRows.push([
                entry.customerName,
                format(new Date(entry.order?.createdAt || Date.now()), 'PP'),
                itemDescription,
                entry.side1Pvc || 'N/A',
                entry.side2Pvc || 'N/A',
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
        });

        doc.save(`Packing_Plan_${dateParam}.pdf`);
    };

  return (
    <MainLayout>
        <ErrorDetailModal error={error} onClose={() => setError(null)} />

      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <PageHeader
            title="Packing Production Plan"
            description={`Manage items planned for packing on ${format(selectedDate, 'PPP')}.`}
          />
          <div className="flex gap-2">
            <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
              <Link href={`/production/plan?date=${dateParam}`}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Link>
            </Button>
            <Button size="sm" variant="outline" onClick={handleGeneratePdf} disabled={plannedItems.length === 0}>
                <FileSpreadsheet className="mr-2 h-4 w-4" />
                Generate PDF
            </Button>
          </div>
        </div>

        {!isFrozen && (
            <>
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

                {selectedOrder && productConfig && (
                    <Card>
                        <CardHeader>
                            <CardTitle>Select Items for Packing</CardTitle>
                            <CardDescription>Choose items from order #{selectedOrder.id.substring(0,6)}...</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {loading ? (
                                <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                            ) : itemsForSelectedOrder.length > 0 ? (
                                itemsForSelectedOrder.map((item) => (
                                    <PackingItemSelectionCard
                                        key={item.id}
                                        order={selectedOrder}
                                        item={item}
                                        pvcTypeOptions={productConfig.pvcTypeOptions}
                                        onAddItem={handleAddItemToPlan}
                                        disabled={loading || isFrozen}
                                    />
                                ))
                            ) : (
                                <div className="text-center text-muted-foreground p-4">No remaining items to plan for packing in this order.</div>
                            )}
                        </CardContent>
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
                                <TableHead>Side 1 PVC</TableHead>
                                <TableHead>Side 2 PVC</TableHead>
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
                                    </TableCell>
                                    <TableCell>{entry.side1Pvc || 'N/A'}</TableCell>
                                    <TableCell>{entry.side2Pvc || 'N/A'}</TableCell>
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
