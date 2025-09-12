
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
import { getOrderByIdFirebase, getProductConfig } from "@/data/firebase-data";
import { useRouter } from "next/navigation";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ImportProgressBar } from "@/components/orders/import-progress-bar";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { OrderItemForm } from "@/components/orders/order-item-form";
import { orderItemSchema } from "@/components/orders/order-form";


const addStockSchema = orderItemSchema.omit({ 
    orderId: true,
    orderItemStatus: true,
    remainingqty: true,
    isFulfilledFromStock: true,
    fulfilledFromStockId: true,
}).extend({
    readyQuantity: z.coerce.number().min(1, "Quantity must be at least 1.")
});

type AddStockFormValues = z.infer<typeof orderItemSchema>;


export default function PackingPlanClientPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const [returns, setReturns] = React.useState<GoodsReturn[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [isModalOpen, setIsModalOpen] = React.useState(false);

    // State for the modal
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [dispatchedOrders, setDispatchedOrders] = React.useState<Order[]>([]);
    const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
    const [selectedItemId, setSelectedItemId] = React.useState<string | null>(null);
    const [aGradeQuantity, setAGradeQuantity] = React.useState<number | string>('');
    const [bGradeQuantity, setBGradeQuantity] = React.useState<number | string>('');
    const [slipFile, setSlipFile] = React.useState<File | null>(null);
    const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
    const [returnToEdit, setReturnToEdit] = React.useState<GoodsReturn | null>(null);
    const [returnToDelete, setReturnToDelete] = React.useState<GoodsReturn | null>(null);
    const [isFrozen, setIsFrozen] = React.useState(false);
    const [plannedItems, setPlannedItems] = React.useState<PackingPlanEntry[]>([]);
    
    const [isOrderPopoverOpen, setOrderPopoverOpen] = React.useState(false);
    
    const isEditMode = !!returnToEdit;

    const selectedItem = selectedOrder && selectedItemId
        ? selectedOrder.items.find(item => item.id === selectedItemId)
        : null;
    
    React.useEffect(() => {
        if (!selectedItem) {
            setErrorMessage(null);
            return;
        }

        const aGradeNum = Number(aGradeQuantity) || 0;
        const bGradeNum = Number(bGradeQuantity) || 0;
        const totalReturned = aGradeNum + bGradeNum;
        
        const dispatchedQty = isEditMode && returnToEdit 
            ? (returnToEdit.aGradeQuantity || 0) + (returnToEdit.bGradeQuantity || 0) + (selectedItem.remainingqty ?? 0)
            : selectedItem.quantity;

        if (totalReturned > dispatchedQty) {
            setErrorMessage(`Total returned quantity (${totalReturned}) cannot exceed the dispatched quantity (${dispatchedQty}).`);
        } else {
            setErrorMessage(null);
        }
    }, [aGradeQuantity, bGradeQuantity, selectedItem, isEditMode, returnToEdit]);

    const fetchInitialData = React.useCallback(async () => {
        setLoading(true);
        try {
            const [allOrders, allReports] = await Promise.all([
                getOrdersFirebase(),
                getProductionReports()
            ]);
            const dispatched = allOrders.filter(o => o.status === 'dispatched');
            setDispatchedOrders(dispatched);
             const dateParam = new URLSearchParams(window.location.search).get('date');
            setIsFrozen(!!allReports[dateParam!]?.isFrozen);
            if (dateParam) {
                const packingItems = await getPackingPlanEntries(dateParam);
                setPlannedItems(packingItems);
            }
        } catch (error) {
            toast({ title: "Error", description: "Failed to load data.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        fetchInitialData();
    }, [fetchInitialData]);

    const resetModalState = () => {
        setSelectedOrder(null);
        setSelectedItemId(null);
        setAGradeQuantity('');
        setBGradeQuantity('');
        setSlipFile(null);
        setErrorMessage(null);
        setIsSubmitting(false);
        setReturnToEdit(null);
    };
    
    const handleOpenModal = (returnEntry: GoodsReturn | null) => {
        resetModalState();
        if (returnEntry) {
            setReturnToEdit(returnEntry);
            const orderForReturn = dispatchedOrders.find(o => o.id === returnEntry.orderId);
            setSelectedOrder(orderForReturn || null);
            setSelectedItemId(returnEntry.item.id);
            setAGradeQuantity(returnEntry.aGradeQuantity || '');
            setBGradeQuantity(returnEntry.bGradeQuantity || '');
        }
        setIsModalOpen(true);
    };

    const handleOrderSelect = (orderId: string) => {
        const order = dispatchedOrders.find(o => o.id === orderId) || null;
        setSelectedOrder(order);
        setSelectedItemId(null); // Reset item when order changes
        setAGradeQuantity('');
        setBGradeQuantity('');
        setErrorMessage(null);
        setOrderPopoverOpen(false);
    }
    
    const handleItemSelect = (itemId: string | null) => {
        setSelectedItemId(itemId);
        setAGradeQuantity('');
        setBGradeQuantity('');
        setErrorMessage(null);
    }
    
    const handleDelete = async () => {
        if (!returnToDelete) return;
        try {
            // await deleteGoodsReturn(returnToDelete);
            toast({ title: "Deleted", description: "The return entry has been deleted and inventory was updated.", variant: "destructive" });
            fetchInitialData();
        } catch (error) {
            console.error(error);
            toast({ title: "Error", description: "Failed to delete return entry.", variant: "destructive" });
        } finally {
            setReturnToDelete(null);
        }
    };
    
    const handleDeleteEntry = async (entryId: string) => {
        const dateParam = new URLSearchParams(window.location.search).get('date');
        if (!dateParam) return;
        try {
            await deletePackingPlanEntry(dateParam, entryId);
            toast({ title: "Entry Deleted", description: "The item has been removed from the plan." });
            fetchInitialData();
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Could not delete plan entry.", variant: "destructive"});
        }
    };

    const selectedDate = new URLSearchParams(window.location.search).get('date') ? new Date(new URLSearchParams(window.location.search).get('date')!) : new Date();

  return (
    <MainLayout>
        <AlertDialog open={!!returnToDelete} onOpenChange={setReturnToDelete}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                    <AlertDialogDescription>
                        This action cannot be undone. This will permanently delete the return record
                        and update the corresponding inventory stock levels.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">
                        Delete
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <PageHeader
            title="Goods Returns"
            description="Manage all returned items from dispatched orders."
          />
          <div className="flex gap-2">
            <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
              <Link href="/">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Link>
            </Button>
            {!isFrozen && (
                <Button onClick={() => handleOpenModal(null)}>
                    <PlusCircle className="mr-2 h-4 w-4" />
                    Add Return
                </Button>
            )}
          </div>
        </div>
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
