

"use client";

import * as React from "react";
import * as z from "zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, ChevronsUpDown, Check, Undo2, Pencil, Trash2, Upload, Eye, FileSpreadsheet, Filter, Save, RefreshCw, Download, DatabaseZap, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { Order, OrderItem, GoodsReturn, ReadyBoardStockItem, ProductVariable } from "@/lib/types";
import { getOrdersFirebase } from "@/data/firebase-data";
import { addReadyBoardStock, getGoodsReturns, updateGoodsReturn, deleteGoodsReturn, uploadReturnSlip, setReadyBoardStock, deleteReadyBoardStock, getReadyBoardStock, moveFulfilledToStock } from "@/data/inventory-data";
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
import { OrderDetailsModal } from "@/components/orders/order-details-modal";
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


export default function ReadyBoardStockPage() {
    const { toast } = useToast();
    const router = useRouter();
    const { setImportProgress, setIsNavigating } = useAuth();
    const { readyStock: initialReadyStock, loading: dataLoading, customers, productConfig } = useOrderFormData();
    
    const [stockData, setStockData] = React.useState<ReadyBoardStockItem[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [saving, setSaving] = React.useState(false);
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [isAddModalOpen, setIsAddModalOpen] = React.useState(false);
    const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
    const [isFilterVisible, setIsFilterVisible] = React.useState(false);
    const [itemToDelete, setItemToDelete] = React.useState<ReadyBoardStockItem | null>(null);
    const [itemToMove, setItemToMove] = React.useState<ReadyBoardStockItem | null>(null);
    const importInputRef = React.useRef<HTMLInputElement>(null);
    const [isConsolidateAlertOpen, setIsConsolidateAlertOpen] = React.useState(false);
    const [importError, setImportError] = React.useState<string | null>(null);

    
    const [filters, setFilters] = React.useState({
        text: "",
        boardType: "",
        thickness: "",
        size: "",
        design: "",
    });

    const form = useForm<AddStockFormValues>({
        resolver: zodResolver(orderItemSchema),
        defaultValues: {
            quantity: undefined,
            lamination: "",
            pvc: "No PVC",
        },
    });

    React.useEffect(() => {
        if (!dataLoading) {
            setStockData(initialReadyStock);
            setLoading(false);
        }
    }, [dataLoading, initialReadyStock]);


    const fetchInitialData = React.useCallback(async () => {
        setLoading(true);
        try {
            const data = await getReadyBoardStock();
            setStockData(data);
        } catch (error) {
            toast({ title: "Error", description: "Could not load required data.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    const handleOrderIdClick = async (orderId: string) => {
        if (orderId.toLowerCase() === 'stock') return;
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
    
    const handleDelete = async () => {
        if (!itemToDelete) return;
        try {
            await deleteReadyBoardStock(itemToDelete.id);
            setStockData(prev => prev.filter(item => item.id !== itemToDelete.id));
            toast({ title: "Deleted", description: "Stock item has been deleted.", variant: "destructive"});
        } catch(error) {
            toast({ title: "Error", description: "Could not delete stock item.", variant: "destructive"});
        } finally {
            setItemToDelete(null);
        }
    }
    
    const handleMoveToStock = async () => {
        if (!itemToMove) return;
        try {
            await moveFulfilledToStock(itemToMove);
            toast({ title: "Success", description: "Item quantity has been moved to general stock." });
            fetchInitialData(); // Refetch all data to get updated quantities
        } catch(error) {
            toast({ title: "Error", description: "Could not move item to stock.", variant: "destructive" });
        } finally {
            setItemToMove(null);
        }
    }


    const handleSave = async () => {
        setSaving(true);
        try {
            const dataToSave = stockData.reduce((acc, item) => {
                const key = item.id || `item-${Date.now()}-${Math.random()}`; // Ensure key exists
                acc[key] = { ...item, id: key };
                return acc;
            }, {} as Record<string, ReadyBoardStockItem>);
            await setReadyBoardStock(dataToSave);
            toast({ title: "Success", description: "Ready stock levels saved." });
        } catch (e) {
            console.error("Failed to save stock", e);
            toast({ title: "Error", description: "Failed to save stock data.", variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };

    const handleExport = () => {
        const headers = ["Order ID", "Customer Name", "Order Item ID", "Board Type", "Thickness (mm)", "Size (ft)", "Design 1", "Design 2", "Lamination", "Finish", "PVC", "Order Quantity", "Ready Quantity"];
        const rows = stockData.map(item => [
            `"${item.orderId}"`,
            `"${item.customerName || ''}"`,
            `"${item.orderItemId || ''}"`,
            `"${item.boardType}"`,
            item.thickness,
            `"${item.size}"`,
            `"${item.side1Design || ''}"`,
            `"${item.side2Design || ''}"`,
            `"${item.lamination}"`,
            `"${item.laminateFinish || ''}"`,
            `"${item.pvc || ''}"`,
            item.orderQuantity || 0,
            item.readyQuantity,
        ]);
        const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "ready_board_stock.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };
    
    const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setImportProgress({ processed: 0, total: 1 });
        setImportError(null);

        const reader = new FileReader();
        reader.onload = async (e) => {
            const text = e.target?.result as string;
            try {
                if (!productConfig || !customers) throw new Error("Initial data (products, orders) not loaded yet.");
                
                const lines = text.split('\n').filter(line => line.trim() !== '');
                if (lines.length < 2) throw new Error("CSV file is empty or has no data rows.");

                const headers = lines[0].trim().split(',').map(h => h.replace(/"/g, '').trim());
                const expectedHeaders = ["Order ID", "Customer Name", "Order Item ID", "Board Type", "Thickness (mm)", "Size (ft)", "Design 1", "Design 2", "Lamination", "Finish", "PVC", "Order Quantity", "Ready Quantity"];
                if (headers.length !== expectedHeaders.length || !headers.every((h, i) => h === expectedHeaders[i])) {
                    throw new Error(`Invalid CSV headers. Expected: ${expectedHeaders.join(', ')}`);
                }

                setImportProgress({ processed: 0, total: lines.length - 1 });

                const newStockData: ReadyBoardStockItem[] = [];
                const customerIdSet = new Set(customers.map(o => o.id));

                const allProductOptions = {
                    boardType: new Set((productConfig.boardTypes || []).map(o => o.value)),
                    thickness: new Set((productConfig.boardTypes || []).flatMap(bt => (bt.thicknesses || []).map(t => t.value))),
                    size: new Set((productConfig.boardTypes || []).flatMap(bt => (bt.thicknesses || []).flatMap(t => (t.sizes || []).map(s => s.value)))),
                    lamination: new Set((productConfig.laminationOptions || []).map(o => o.value)),
                    finish: new Set((productConfig.finishOptions || []).map(o => o.value)),
                    pvc: new Set((productConfig.pvcOptions || []).map(o => o.value)),
                    design: new Set((productConfig.designOptions || []).map(o => o.value)),
                };
                
                const uniqueKeys = new Set<string>();

                for (let i = 1; i < lines.length; i++) {
                    const values = lines[i].trim().split(',').map(v => v.replace(/"/g, '').trim());
                    const [orderId, customerName, orderItemId, boardType, thicknessStr, size, side1Design, side2Design, lamination, finish, pvc, orderQuantityStr, readyQuantityStr] = values;
                    
                    const rowNum = i + 1;
                    const thickness = Number(thicknessStr);
                    const orderQuantity = Number(orderQuantityStr);
                    const readyQuantity = Number(readyQuantityStr);

                    if (!allProductOptions.boardType.has(boardType)) throw new Error(`Row ${rowNum}: Invalid Board Type "${boardType}".`);
                    if (isNaN(thickness) || !allProductOptions.thickness.has(thickness)) throw new Error(`Row ${rowNum}: Invalid Thickness "${thicknessStr}".`);
                    if (!allProductOptions.size.has(size)) throw new Error(`Row ${rowNum}: Invalid Size "${size}".`);
                    if (!allProductOptions.lamination.has(lamination)) throw new Error(`Row ${rowNum}: Invalid Lamination "${lamination}".`);
                    if (finish && !allProductOptions.finish.has(finish)) throw new Error(`Row ${rowNum}: Invalid Finish "${finish}".`);
                    if (pvc && !allProductOptions.pvc.has(pvc)) throw new Error(`Row ${rowNum}: Invalid PVC "${pvc}".`);
                    if (side1Design && !allProductOptions.design.has(side1Design)) throw new Error(`Row ${rowNum}: Invalid Design 1 "${side1Design}".`);
                    if (side2Design && !allProductOptions.design.has(side2Design)) throw new Error(`Row ${rowNum}: Invalid Design 2 "${side2Design}".`);
                    if (isNaN(orderQuantity)) throw new Error(`Row ${rowNum}: Order Quantity "${orderQuantityStr}" is not a valid number.`);
                    if (isNaN(readyQuantity)) throw new Error(`Row ${rowNum}: Ready Quantity "${readyQuantityStr}" is not a valid number.`);
                    
                    const uniqueKey = orderId.toLowerCase() === 'stock'
                        ? `stock-${boardType}-${thickness}-${size}-${lamination}-${side1Design}-${side2Design}-${finish}-${pvc}`.replace(/\./g, '_')
                        : `${orderId}-${orderItemId}`;

                     if (uniqueKeys.has(uniqueKey)) {
                        throw new Error(`Row ${rowNum}: Duplicate entry found for this item combination. Each combination must be unique.`);
                    }
                    uniqueKeys.add(uniqueKey);

                    newStockData.push({
                        id: uniqueKey,
                        orderId,
                        boardType,
                        thickness: thickness,
                        size,
                        side1Design,
                        side2Design,
                        lamination,
                        laminateFinish: finish,
                        pvc,
                        orderQuantity: orderQuantity,
                        readyQuantity: readyQuantity,
                        customerName,
                        orderItemId,
                        createdAt: new Date().toISOString()
                    });
                     setImportProgress(prev => prev ? { ...prev, processed: i } : prev);
                }
                
                setStockData(newStockData);
                toast({ title: "Import Successful", description: "Ready stock data loaded from CSV. Please review and save." });

            } catch (error: any) {
                setImportError(error.message);
            } finally {
                 if (importInputRef.current) {
                    importInputRef.current.value = "";
                }
                 setImportProgress(null);
            }
        };
        reader.readAsText(file);
    };

    const filteredStockData = React.useMemo(() => {
        return stockData.filter(item => {
            const textFilter = filters.text.toLowerCase();
            const boardTypeFilter = filters.boardType.toLowerCase();
            const thicknessFilter = filters.thickness.toLowerCase();
            const sizeFilter = filters.size.toLowerCase();
            const designFilter = filters.design.toLowerCase();

            const textMatch = !textFilter ||
                (item.orderId || "").toLowerCase().includes(textFilter) ||
                (item.customerName || "").toLowerCase().includes(textFilter);

            const boardTypeMatch = !boardTypeFilter || (item.boardType || "").toLowerCase().includes(boardTypeFilter);
            const thicknessMatch = !thicknessFilter || String(item.thickness).includes(thicknessFilter);
            const sizeMatch = !sizeFilter || (item.size || "").toLowerCase().includes(sizeFilter);
            const designMatch = !designFilter ||
                (item.side1Design || "").toLowerCase().includes(designFilter) ||
                (item.side2Design || "").toLowerCase().includes(designFilter);
            
            return textMatch && boardTypeMatch && thicknessMatch && sizeMatch && designMatch;
        });
    }, [stockData, filters]);
    
     const handleFilterChange = (field: keyof typeof filters, value: string) => {
        setFilters(prev => ({...prev, [field]: value}));
    };

    const handleToggleFilter = () => {
        const newVisibility = !isFilterVisible;
        if (!newVisibility) { // When hiding the filters
            handleResetFilters();
        }
        setIsFilterVisible(newVisibility);
    };
    
    const handleResetFilters = () => {
        setFilters({ text: "", boardType: "", thickness: "", size: "", design: "" });
    }

    const handleQuantityChange = (index: number, field: 'orderQuantity' | 'readyQuantity', value: string) => {
        const newStockData = [...stockData];
        const numValue = value === '' ? 0 : Number(value);
        if (!isNaN(numValue)) {
            newStockData[index] = { ...newStockData[index], [field]: numValue };
            setStockData(newStockData);
        }
    };
    
    const handleAddStockSubmit = async (data: AddStockFormValues) => {
        setSaving(true);
        try {
            await addReadyBoardStock({
                ...data,
                readyQuantity: data.quantity, // Map quantity to readyQuantity
                orderId: 'Stock',
                orderItemId: '',
                customerName: '',
                orderQuantity: data.quantity,
            });
            toast({ title: "Success", description: "New stock item added."});
            setIsAddModalOpen(false);
            form.reset();
            fetchInitialData();
        } catch (e) {
             console.error("Failed to add stock", e);
             toast({ title: "Error", description: "Failed to add new stock item.", variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };
    
    const handleConsolidateStock = async () => {
        setIsConsolidateAlertOpen(false);
        setSaving(true);
        try {
            // 1. Group identical "Stock" items
            const stockGroups: Record<string, ReadyBoardStockItem[]> = {};
            const otherItems: ReadyBoardStockItem[] = [];

            stockData.forEach(item => {
                if (item.orderId.toLowerCase() === 'stock') {
                    // Create a unique key based on all properties except quantity and IDs
                    const key = `${item.boardType}-${item.thickness}-${item.size}-${item.lamination}-${item.laminateFinish || ''}-${item.pvc || ''}-${item.side1Design || ''}-${item.side2Design || ''}`;
                    if (!stockGroups[key]) {
                        stockGroups[key] = [];
                    }
                    stockGroups[key].push(item);
                } else {
                    otherItems.push(item);
                }
            });

            // 2. Merge groups and filter out zero-quantity items
            const consolidatedStock: ReadyBoardStockItem[] = [];
            for (const key in stockGroups) {
                const group = stockGroups[key];
                if (group.length > 1) {
                    const totalReadyQuantity = group.reduce((sum, item) => sum + item.readyQuantity, 0);
                    const totalOrderQuantity = group.reduce((sum, item) => sum + (item.orderQuantity || 0), 0);
                    
                    if (totalReadyQuantity > 0) {
                        const mergedItem = { ...group[0], readyQuantity: totalReadyQuantity, orderQuantity: totalOrderQuantity };
                        consolidatedStock.push(mergedItem);
                    }
                } else if (group[0].readyQuantity > 0) {
                    consolidatedStock.push(group[0]); // Keep single items if they have quantity
                }
            }

            // 3. Add back the non-stock items that have quantity
            const finalStockList = [
                ...consolidatedStock,
                ...otherItems.filter(item => item.readyQuantity > 0)
            ];

            // 4. Update state and save
            await setReadyBoardStock(finalStockList.reduce((acc, item) => {
                acc[item.id] = item;
                return acc;
            }, {} as Record<string, ReadyBoardStockItem>));

            setStockData(finalStockList);

            toast({ title: "Consolidation Complete", description: "Duplicate stock items merged and zero-quantity items removed." });

        } catch (e) {
            toast({ title: "Error", description: "Failed to consolidate stock.", variant: "destructive" });
        } finally {
            setSaving(false);
        }
    }


    if (loading) {
        return (
            <MainLayout>
                <div className="flex justify-center items-center h-full">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            </MainLayout>
        );
    }
    
    return (
        <MainLayout>
            <Dialog open={!!importError} onOpenChange={() => setImportError(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                           <AlertTriangle className="text-destructive"/> Import Failed
                        </DialogTitle>
                        <DialogDescription>
                           There was an error trying to import the CSV file. Please see the details below.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-4 bg-muted text-destructive rounded-md text-sm font-mono max-h-60 overflow-y-auto">
                        {importError}
                    </div>
                    <DialogFooter>
                        <Button onClick={() => setImportError(null)}>Close</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <AlertDialog open={isConsolidateAlertOpen} onOpenChange={setIsConsolidateAlertOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will merge all identical "Stock" items into single entries and permanently delete any items with a ready quantity of zero. This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleConsolidateStock}>
                            Yes, Consolidate
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <AlertDialog open={!!itemToDelete} onOpenChange={setItemToDelete}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete this ready stock record. This action cannot be undone.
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
             <AlertDialog open={!!itemToMove} onOpenChange={setItemToMove}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Move to General Stock?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This action will disassociate this item from its original order and add its quantity to the general "Stock" pool. Are you sure?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleMoveToStock}>
                            Yes, Move to Stock
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
                <DialogContent className="max-w-2xl">
                     <DialogHeader>
                        <DialogTitle>Add New Ready Stock</DialogTitle>
                        <DialogDescription>Create a new item that is not tied to a specific order.</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(handleAddStockSubmit)}>
                           <div className="py-4 max-h-[70vh] overflow-y-auto pr-4">
                               <OrderItemForm
                                    onSave={(data) => handleAddStockSubmit(data as AddStockFormValues)}
                                    onCancel={() => setIsAddModalOpen(false)}
                                    productConfig={productConfig}
                                    isEditing={false}
                                />
                            </div>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

            <input
                type="file"
                ref={importInputRef}
                className="hidden"
                accept=".csv"
                onChange={handleImport}
            />
            {selectedOrder && (
                 <OrderDetailsModal 
                    order={selectedOrder}
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                />
            )}
            <div className="flex flex-col gap-4">
                 <div className="flex items-center justify-between">
                    <PageHeader
                        title="Ready Board Stock"
                        description="Inventory of finished goods ready for dispatch."
                    />
                    <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                        <Link href="/inventory" aria-label="Back to Inventory">
                            <ArrowLeft className="mr-2" />
                            Back to Inventory
                        </Link>
                    </Button>
                </div>

                <Card>
                    <CardHeader>
                         <div className="flex items-center justify-between">
                            <div>
                                <CardTitle>Stock Levels</CardTitle>
                                <CardDescription>
                                    Finished boards from production, linked to their original sales order or as general stock.
                                </CardDescription>
                            </div>
                            <div className="flex items-center gap-2">
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                variant="outline"
                                                size="icon"
                                                onClick={handleToggleFilter}
                                                className={cn(isFilterVisible && "bg-accent text-accent-foreground")}
                                            >
                                                <Filter className="h-4 w-4" />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent><p>Toggle Filter</p></TooltipContent>
                                    </Tooltip>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button variant="outline" size="icon" onClick={fetchInitialData}>
                                                <RefreshCw className="h-4 w-4" />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent><p>Refresh Data</p></TooltipContent>
                                    </Tooltip>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button variant="outline" size="icon" onClick={() => importInputRef.current?.click()}>
                                                <Upload className="h-4 w-4" />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent><p>Import CSV</p></TooltipContent>
                                    </Tooltip>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button variant="outline" size="icon" onClick={handleExport}>
                                                <Download className="h-4 w-4" />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent><p>Export CSV</p></TooltipContent>
                                    </Tooltip>
                                     <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button variant="outline" size="icon" onClick={() => setIsAddModalOpen(true)}>
                                                <PlusCircle className="h-4 w-4" />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent><p>Add Stock</p></TooltipContent>
                                    </Tooltip>
                                     <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button variant="destructive" size="icon" onClick={() => setIsConsolidateAlertOpen(true)}>
                                                <DatabaseZap className="h-4 w-4" />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent><p>Consolidate Stock</p></TooltipContent>
                                    </Tooltip>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button onClick={handleSave} disabled={saving}>
                                                {saving ? <Loader2 className="animate-spin" /> : <Save />}
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent><p>Save Changes</p></TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            </div>
                        </div>
                         {isFilterVisible && (
                            <div className="space-y-2 pt-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                                    <Input placeholder="Filter by Order or Customer..." value={filters.text} onChange={e => handleFilterChange('text', e.target.value)} />
                                    <Input placeholder="Filter by Board Type..." value={filters.boardType} onChange={e => handleFilterChange('boardType', e.target.value)} />
                                    <Input placeholder="Filter by Thickness..." value={filters.thickness} onChange={e => handleFilterChange('thickness', e.target.value)} />
                                    <Input placeholder="Filter by Size..." value={filters.size} onChange={e => handleFilterChange('size', e.target.value)} />
                                     <Input placeholder="Filter by Design..." value={filters.design} onChange={e => handleFilterChange('design', e.target.value)} />
                                </div>
                                <div className="flex justify-end">
                                    <Button variant="ghost" onClick={handleResetFilters}>
                                        Reset Filters
                                    </Button>
                                </div>
                            </div>
                         )}
                    </CardHeader>
                    <CardContent>
                        <div className="max-h-[60vh] overflow-y-auto border rounded-md">
                            <Table>
                                <TableHeader className="sticky top-0 bg-background z-10">
                                    <TableRow>
                                        <TableHead>Order ID</TableHead>
                                        <TableHead>Customer Name</TableHead>
                                        <TableHead>Order Item ID</TableHead>
                                        <TableHead>Board Type</TableHead>
                                        <TableHead>Thickness (mm)</TableHead>
                                        <TableHead>Size (ft)</TableHead>
                                        <TableHead>Design 1</TableHead>
                                        <TableHead>Design 2</TableHead>
                                        <TableHead>Lamination</TableHead>
                                        <TableHead>Finish</TableHead>
                                        <TableHead>PVC</TableHead>
                                        <TableHead>Order Qty</TableHead>
                                        <TableHead>Ready Qty</TableHead>
                                        <TableHead className="w-10">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredStockData.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={14} className="text-center text-muted-foreground h-24">
                                                No ready boards in stock{filters.text ? ' for this filter.' : '.'}
                                            </TableCell>
                                        </TableRow>
                                    ) : filteredStockData.map((item, index) => (
                                        <TableRow key={item.id || `row-${index}`}>
                                            <TableCell>
                                                {item.orderId && item.orderId.toLowerCase() === 'stock' ? (
                                                    <span className="font-semibold text-muted-foreground">Stock</span>
                                                ) : item.orderId ? (
                                                    <Button variant="link" className="p-0 h-auto text-xs" onClick={() => handleOrderIdClick(item.orderId)}>
                                                        #{item.orderId.substring(0, 6)}...
                                                    </Button>
                                                ) : (
                                                    "N/A"
                                                )}
                                            </TableCell>
                                            <TableCell>{item.customerName || "N/A"}</TableCell>
                                            <TableCell>
                                                {item.orderItemId ? (
                                                    item.orderItemId.toLowerCase() === 'stock' ? 'Stock' : `#${item.orderItemId.substring(0, 6)}...`
                                                ) : 'N/A'}
                                            </TableCell>
                                            <TableCell>{item.boardType}</TableCell>
                                            <TableCell>{item.thickness}</TableCell>
                                            <TableCell>{item.size}</TableCell>
                                            <TableCell>{item.side1Design || 'N/A'}</TableCell>
                                            <TableCell>{item.side2Design || 'N/A'}</TableCell>
                                            <TableCell>{item.lamination}</TableCell>
                                            <TableCell>{item.laminateFinish || 'N/A'}</TableCell>
                                            <TableCell>{item.pvc || 'N/A'}</TableCell>
                                            <TableCell>
                                                <Input 
                                                    type="number"
                                                    value={item.orderQuantity || ""}
                                                    onChange={(e) => handleQuantityChange(index, 'orderQuantity', e.target.value)}
                                                    className="w-20"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <Input 
                                                    type="number"
                                                    value={item.readyQuantity}
                                                    onChange={(e) => handleQuantityChange(index, 'readyQuantity', e.target.value)}
                                                    className="w-20"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                {item.orderId && item.orderId.toLowerCase() !== 'stock' && (
                                                    <TooltipProvider>
                                                        <Tooltip>
                                                            <TooltipTrigger asChild>
                                                                 <Button variant="ghost" size="icon" onClick={() => setItemToMove(item)}>
                                                                    <Undo2 className="h-4 w-4" />
                                                                </Button>
                                                            </TooltipTrigger>
                                                            <TooltipContent><p>Move to General Stock</p></TooltipContent>
                                                        </Tooltip>
                                                    </TooltipProvider>
                                                )}
                                                <TooltipProvider>
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <Button variant="ghost" size="icon" onClick={() => setItemToDelete(item)}>
                                                                <Trash2 className="h-4 w-4 text-destructive" />
                                                            </Button>
                                                        </TooltipTrigger>
                                                        <TooltipContent><p>Delete</p></TooltipContent>
                                                    </Tooltip>
                                                </TooltipProvider>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
