

"use client";

import * as React from 'react';
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../ui/command";
import { Check, ChevronsUpDown, Loader2, Pencil, AlertTriangle } from "lucide-react";
import { orderItemSchema } from "./order-form";
import { cn } from "@/lib/utils";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '../ui/card';
import { ProductConfig, ThicknessOption, ProductVariable, RawBoardStockItem, Order, OrderItem, ReadyBoardStockItem } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { getRawBoardStock, revertReadyBoardStockQuantity, findFulfilledReadyStockByOrderItem } from '@/data/inventory-data';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Table, TableHead, TableRow, TableBody, TableCell, TableHeader } from '../ui/table';


interface OrderItemFormProps {
    onSave: (data: z.infer<typeof orderItemSchema>) => void;
    onCancel: () => void;
    initialData?: z.infer<typeof orderItemSchema>;
    order?: Order | null;
    productConfig: ProductConfig | null;
    isEditing: boolean;
}

type PopoverState = {
    boardType: boolean;
    thickness: boolean;
    size: boolean;
    lamination: boolean;
    laminateFinish: boolean;
    pvc: boolean;
    side1Design: boolean;
    side2Design: boolean;
};

export function OrderItemForm({ onSave, onCancel, initialData, order, productConfig, isEditing }: OrderItemFormProps) {
    const { toast } = useToast();
    const [rawBoardStock, setRawBoardStock] = React.useState<Record<string, RawBoardStockItem>>({});
    const [isStockAlertOpen, setIsStockAlertOpen] = React.useState(false);
    const [itemDataForAlert, setItemDataForAlert] = React.useState<z.infer<typeof orderItemSchema> | null>(null);
    const [stockInfoForAlert, setStockInfoForAlert] = React.useState<{ netQuantity: number } | null>(null);
    const [revertConfirmState, setRevertConfirmState] = React.useState<{ isOpen: boolean, records: ReadyBoardStockItem[], onConfirm: () => void }>({ isOpen: false, records: [], onConfirm: () => {} });

    
    const [openPopovers, setOpenPopovers] = React.useState<PopoverState>({
        boardType: false, thickness: false, size: false, lamination: false,
        laminateFinish: false, pvc: false, side1Design: false, side2Design: false,
    });
    
    React.useEffect(() => {
        const fetchStock = async () => {
            const stock = await getRawBoardStock();
            setRawBoardStock(stock);
        };
        fetchStock();
    }, []);

    const setPopoverOpen = (popover: keyof PopoverState, open: boolean) => {
        setOpenPopovers((prev) => ({ ...prev, [popover]: open }));
    };

    const form = useForm<z.infer<typeof orderItemSchema>>({
        resolver: zodResolver(orderItemSchema),
        defaultValues: initialData || {
             id: `new-${Date.now()}`,
             boardType: "",
             thickness: undefined as any,
             size: "",
             quantity: undefined as any,
             lamination: "",
             laminateFinish: "",
             pvc: "",
             side1Design: "",
             side2Design: "",
             orderItemStatus: productConfig?.orderItemStatusOptions[0]?.value || "",
             weight: 0,
             remainingqty: 0,
        },
    });
    
    const watchedValues = form.watch();

    React.useEffect(() => {
        const subscription = form.watch((value, { name, type }) => {
            if (name === 'lamination') {
                const currentQuantity = form.getValues('quantity');
                if (value.lamination === 'Plain') {
                    form.setValue('orderItemStatus', 'Completed');
                    form.setValue('remainingqty', 0);
                    form.setValue('laminateFinish', '');
                    form.setValue('side1Design', '');
                    form.setValue('side2Design', '');
                } else {
                    // Reset to default when not plain
                    form.setValue('orderItemStatus', productConfig?.orderItemStatusOptions[0]?.value || "Draft");
                    form.setValue('remainingqty', currentQuantity);
                }
            }
        });
        return () => subscription.unsubscribe();
    }, [form, productConfig]);


    const calculateWeight = (item: z.infer<typeof orderItemSchema>): number => {
        if (!productConfig) return 0;
        const { boardType, thickness, size, quantity } = item;
        const weightConfig = productConfig.rawBoardWeightConfig;

        if (!weightConfig || !boardType || !thickness || !size || !quantity) {
            return 0;
        }

        const thicknessString = String(thickness).replace('.', '_');
        const weightKey = `${boardType}-${thicknessString}-${size}`;
        const weightPerBoard = weightConfig[weightKey] || 0;

        return weightPerBoard * quantity;
    };


    const availableThicknesses = React.useMemo(() => {
        if (!productConfig || !watchedValues.boardType) return [];
        const selectedBoardType = productConfig.boardTypes.find(bt => bt.value === watchedValues.boardType);
        return selectedBoardType?.thicknesses || [];
    }, [productConfig, watchedValues.boardType]);

    const availableSizes = React.useMemo(() => {
        if (!productConfig || !watchedValues.boardType || !watchedValues.thickness) return [];
        const selectedBoardType = productConfig?.boardTypes.find(bt => bt.value === watchedValues.boardType);
        const selectedThickness = selectedBoardType?.thicknesses.find(t => t.value === watchedValues.thickness);
        return selectedThickness?.sizes || [];
    }, [productConfig, watchedValues.boardType, watchedValues.thickness]);

    const side2DesignOptions = React.useMemo(() => {
        if (!productConfig) return [];
        if (watchedValues.lamination === 'OSL') {
            return productConfig.designOptions.filter(d => ['S. White', 'Stock White', 'F. White'].includes(d.value));
        }
        return productConfig.designOptions;
    }, [productConfig, watchedValues.lamination]);
    
    const availableFinishes = React.useMemo(() => {
        if (!productConfig) return [];
         if (watchedValues.lamination === 'OSR') {
            return productConfig.finishOptions.filter(f => f.value !== 'Matt-Glossy');
        }
        return productConfig.finishOptions;
    }, [productConfig, watchedValues.lamination]);

    const proceedWithSave = (data: z.infer<typeof orderItemSchema>) => {
        const itemWithWeight = { ...data, weight: calculateWeight(data), remainingqty: data.lamination === 'Plain' ? 0 : data.quantity };
        onSave(itemWithWeight);
    };


    const onUpdateClicked = async (data: z.infer<typeof orderItemSchema>) => {
        if (!isEditing || !initialData) {
            onSave(data); // This is for new items
            return;
        }

        const hasProductionStarted = ['In Production', 'Pending Packing', 'Completed'].includes(initialData.orderItemStatus || '');
        if (!hasProductionStarted) {
            handleUpdateItem(data);
            return;
        }
        
        // If production has started, we need to show a confirmation
        const relatedStockRecords = await findFulfilledReadyStockByOrderItem(order!.id, initialData.id!);
        
        if (relatedStockRecords.length > 0) {
            setRevertConfirmState({
                isOpen: true,
                records: relatedStockRecords,
                onConfirm: () => {
                    setRevertConfirmState({ isOpen: false, records: [], onConfirm: () => {} });
                    handleUpdateItem(data);
                }
            });
        } else {
            handleUpdateItem(data);
        }
    };


    const handleSave = form.handleSubmit(async (data) => {
        if (isEditing) {
            await onUpdateClicked(data);
            return;
        }
        
        if (data.isFulfilledFromStock) {
            proceedWithSave(data);
            return;
        }

        const { boardType, thickness, size, quantity } = data;
        const thicknessString = String(thickness).replace(/\./g, '_');
        const key = `${boardType}-${thicknessString}-${size}`;
        const stockItem = rawBoardStock[key];
        
        const totalProcured = stockItem?.totalProcured || 0;
        const totalOrder = stockItem?.totalOrder || 0;
        const totalReady = stockItem?.totalReady || 0;
        const totalBGrade = stockItem?.totalBGrade || 0;
        const totalDispatched = stockItem?.totalDispatched || 0;
        const inventoryAdjustment = stockItem?.inventoryAdjustment || 0;

        const netQuantity = totalProcured - totalOrder - totalReady - totalBGrade - totalDispatched - inventoryAdjustment;

        if (quantity > netQuantity) {
            setItemDataForAlert(data);
            setStockInfoForAlert({ netQuantity });
            setIsStockAlertOpen(true);
            return;
        }

        proceedWithSave(data);
    });

    const handleClear = () => {
        form.reset({
            boardType: "",
            thickness: undefined as any,
            size: "",
            quantity: undefined as any,
            lamination: "",
            laminateFinish: "",
            pvc: "",
            side1Design: "",
            side2Design: "",
            orderItemStatus: "",
            weight: 0,
            remainingqty: 0,
        });
    }

    const handleAddNewItem = (data: z.infer<typeof orderItemSchema>) => {
        const existingItems = form.getValues('items');
        const matchIndex = existingItems.findIndex(item => 
            item.id !== data.id &&
            item.orderItemStatus !== 'Fulfilled from Ready Stock' &&
            item.boardType === data.boardType &&
            item.thickness === data.thickness &&
            item.size === data.size &&
            item.lamination === data.lamination &&
            item.laminateFinish === data.laminateFinish &&
            item.pvc === data.pvc &&
            item.side1Design === data.side1Design &&
            item.side2Design === data.side2Design &&
            item.orderItemStatus === data.orderItemStatus
        );
    
        if (matchIndex !== -1) {
            const matchedItem = existingItems[matchIndex];
            const newQuantity = matchedItem.quantity + data.quantity;
            const newItem = {
                ...matchedItem,
                quantity: newQuantity,
                remainingqty: newQuantity,
                weight: calculateWeight({ ...matchedItem, quantity: newQuantity }, productConfig)
            };
            onSave(newItem); // This is simplified. The parent form needs to handle the update.
            toast({ title: "Item Merged", description: "An identical item was found and the quantities have been merged." });
        } else {
            onSave(data);
        }
    };
    
    const handleUpdateItem = async (data: z.infer<typeof orderItemSchema>) => {
        const existingItems = form.getValues('items');
        const editingIndex = initialData ? existingItems.findIndex(i => i.id === initialData.id) : -1;
        
        if (editingIndex === -1) return; // Should not happen in edit mode

        const originalItem = existingItems[editingIndex];

        const matchIndex = existingItems.findIndex((item, index) => 
            index !== editingIndex &&
            item.orderItemStatus !== 'Fulfilled from Ready Stock' &&
            item.boardType === data.boardType &&
            item.thickness === data.thickness &&
            item.size === data.size &&
            item.lamination === data.lamination &&
            item.laminateFinish === data.laminateFinish &&
            item.pvc === data.pvc &&
            item.side1Design === data.side1Design &&
            item.side2Design === data.side2Design &&
            item.orderItemStatus === data.orderItemStatus
        );
    
        if (matchIndex !== -1) {
            // This needs to be handled by the parent form (order-form.tsx)
            // It will involve updating one item and removing the other.
            onSave(data); // Pass the merged data up
            return;
        }

        // If the item was fulfilled from stock or in production, and is now being changed,
        // we need to revert the stock quantities.
        if (originalItem.isFulfilledFromStock && originalItem.fulfilledFromStockId && originalItem.orderId) {
            await revertReadyBoardStockQuantity(originalItem.orderId, originalItem.id!);
        }
        
        // Default behavior: just save the updated data.
        const updatedData = { ...data, remainingqty: data.quantity, remainingPackingQuantity: (data.pvc && data.pvc !== 'No PVC') ? data.quantity : data.remainingPackingQuantity };
        onSave(updatedData);
    };
    
    if (!productConfig) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>{isEditing ? 'Edit Board Item' : 'Add Board Item'}</CardTitle>
                </CardHeader>
                <CardContent className="flex items-center justify-center p-8">
                     <Loader2 className="h-8 w-8 animate-spin text-primary" />
                     <p className="ml-4">Loading product options...</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <>
        <AlertDialog open={isStockAlertOpen} onOpenChange={setIsStockAlertOpen}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Insufficient Stock</AlertDialogTitle>
                    <AlertDialogDescription>
                        Order quantity is more than the available stock of raw board.
                    </AlertDialogDescription>
                     {stockInfoForAlert && (
                        <div className="text-sm text-muted-foreground mt-2">Net Quantity Available: <span className="font-bold text-foreground">{stockInfoForAlert.netQuantity}</span> pcs</div>
                    )}
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => {
                        setItemDataForAlert(null);
                        setStockInfoForAlert(null);
                    }}>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => {
                        if (itemDataForAlert) {
                            proceedWithSave(itemDataForAlert);
                        }
                    }}>
                        Ignore and Proceed
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={revertConfirmState.isOpen} onOpenChange={(open) => !open && setRevertConfirmState(prev => ({...prev, isOpen: false}))}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Confirm Item Update</AlertDialogTitle>
                    <AlertDialogDescription>
                        This item has already been partially or fully produced. Updating it will revert the inventory changes and reset its status to Draft. The following ready stock records will be affected. Are you sure you want to continue?
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="max-h-60 overflow-y-auto border rounded-md">
                     <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Item</TableHead>
                                <TableHead className="text-right">Quantity</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {revertConfirmState.records.map(record => (
                                <TableRow key={record.id}>
                                    <TableCell>{record.boardType} {record.thickness}mm {record.size}ft</TableCell>
                                    <TableCell className="text-right">{record.readyQuantity}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={revertConfirmState.onConfirm}>
                        Yes, Update & Revert
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>


        <Card>
            <CardHeader>
                 <CardTitle>{isEditing ? 'Edit Board Item' : 'Add Board Item'}</CardTitle>
            </CardHeader>
            <Form {...form}>
                <div>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             <FormField
                                control={form.control}
                                name="boardType"
                                render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel className="text-xs">Board Type</FormLabel>
                                        <Popover open={openPopovers.boardType} onOpenChange={(open) => setPopoverOpen('boardType', open)}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button variant="outline" role="combobox" className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
                                                        {field.value || "Select board"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[300px] p-0">
                                                <Command>
                                                    <CommandInput placeholder="Search board type..." />
                                                    <CommandList>
                                                        <CommandEmpty>No board type found.</CommandEmpty>
                                                        <CommandGroup>
                                                            {productConfig.boardTypes.map((bt) => (
                                                                <CommandItem value={bt.value} key={bt.id} onSelect={() => {
                                                                    form.setValue('boardType', bt.value);
                                                                    form.setValue('thickness', undefined as any); // Reset thickness
                                                                    form.setValue('size', ''); // Reset size
                                                                    setPopoverOpen('boardType', false);
                                                                }}>
                                                                    <Check className={cn("mr-2 h-4 w-4", bt.value === field.value ? "opacity-100" : "opacity-0")} />
                                                                    {bt.value}
                                                                </CommandItem>
                                                            ))}
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </PopoverContent>
                                        </Popover>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="thickness"
                                render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel className="text-xs">Thickness (mm)</FormLabel>
                                        <Popover open={openPopovers.thickness} onOpenChange={(open) => setPopoverOpen('thickness', open)}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                     <Button variant="outline" role="combobox" disabled={!watchedValues.boardType} className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
                                                        {field.value ? `${field.value}mm` : "Select thickness"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[300px] p-0">
                                                <Command>
                                                    <CommandInput placeholder="Search thickness..." />
                                                    <CommandList>
                                                         <CommandEmpty>No thickness found for this board type.</CommandEmpty>
                                                         <CommandGroup>
                                                            {availableThicknesses.map((t: ThicknessOption) => (
                                                                <CommandItem value={String(t.value)} key={t.id} onSelect={() => {
                                                                    form.setValue('thickness', Number(t.value));
                                                                    form.setValue('size', ''); // Reset size
                                                                    setPopoverOpen('thickness', false);
                                                                }}>
                                                                    <Check className={cn("mr-2 h-4 w-4", Number(t.value) === field.value ? "opacity-100" : "opacity-0")} />
                                                                    {t.value}mm
                                                                </CommandItem>
                                                            ))}
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </PopoverContent>
                                        </Popover>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="size"
                                render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel className="text-xs">Size (ft)</FormLabel>
                                         <Popover open={openPopovers.size} onOpenChange={(open) => setPopoverOpen('size', open)}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                     <Button variant="outline" role="combobox" disabled={!watchedValues.thickness} className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
                                                        {field.value || "Select size"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[300px] p-0">
                                                <Command>
                                                    <CommandInput placeholder="Search size..." />
                                                    <CommandList>
                                                         <CommandEmpty>No size found.</CommandEmpty>
                                                         <CommandGroup>
                                                            {availableSizes.map((s: ProductVariable) => (
                                                                 <CommandItem value={s.value} key={s.id} onSelect={() => {
                                                                    form.setValue('size', s.value);
                                                                    setPopoverOpen('size', false);
                                                                 }}>
                                                                    <Check className={cn("mr-2 h-4 w-4", s.value === field.value ? "opacity-100" : "opacity-0")} />
                                                                    {s.value}
                                                                </CommandItem>
                                                            ))}
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </PopoverContent>
                                        </Popover>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             <FormField
                                control={form.control}
                                name="lamination"
                                render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel className="text-xs">Lamination</FormLabel>
                                         <Popover open={openPopovers.lamination} onOpenChange={(open) => setPopoverOpen('lamination', open)}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                     <Button variant="outline" role="combobox" disabled={!watchedValues.size} className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
                                                        {field.value || "Select lamination"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[300px] p-0">
                                                <Command>
                                                    <CommandInput placeholder="Search lamination..." />
                                                    <CommandList>
                                                         <CommandEmpty>No lamination found.</CommandEmpty>
                                                         <CommandGroup>
                                                            {productConfig.laminationOptions.map(l => (
                                                                <CommandItem value={l.value} key={l.id} onSelect={() => {
                                                                    field.onChange(l.value);
                                                                    if (l.value === 'OSR' && form.getValues('laminateFinish') === 'Matt-Glossy') {
                                                                        form.setValue('laminateFinish', '');
                                                                    }
                                                                    setPopoverOpen('lamination', false);
                                                                }}>
                                                                    <Check className={cn("mr-2 h-4 w-4", l.value === field.value ? "opacity-100" : "opacity-0")} />
                                                                    {l.value}
                                                                </CommandItem>
                                                            ))}
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </PopoverContent>
                                        </Popover>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                             {watchedValues.lamination !== 'Plain' && (
                                <FormField
                                    control={form.control}
                                    name="laminateFinish"
                                    render={({ field }) => (
                                        <FormItem className="flex flex-col">
                                            <FormLabel className="text-xs">Finish</FormLabel>
                                            <Popover open={openPopovers.laminateFinish} onOpenChange={(open) => setPopoverOpen('laminateFinish', open)}>
                                                <PopoverTrigger asChild>
                                                    <FormControl>
                                                        <Button variant="outline" role="combobox" disabled={!watchedValues.lamination} className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
                                                            {field.value || "Select finish"}
                                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                        </Button>
                                                    </FormControl>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-[300px] p-0">
                                                    <Command>
                                                        <CommandInput placeholder="Search finish..." />
                                                        <CommandList>
                                                            <CommandEmpty>No finish found.</CommandEmpty>
                                                            <CommandGroup>
                                                                {availableFinishes.map((finish) => (
                                                                    <CommandItem value={finish.value} key={finish.id} onSelect={() => {
                                                                        form.setValue('laminateFinish', finish.value);
                                                                        setPopoverOpen('laminateFinish', false);
                                                                    }}>
                                                                        <Check className={cn("mr-2 h-4 w-4", finish.value === field.value ? "opacity-100" : "opacity-0")} />
                                                                        {finish.value}
                                                                    </CommandItem>
                                                                ))}
                                                            </CommandGroup>
                                                        </CommandList>
                                                    </Command>
                                                </PopoverContent>
                                            </Popover>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            )}
                        </div>

                        {watchedValues.lamination !== 'Plain' && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="side1Design"
                                    render={({ field }) => (
                                        <FormItem className="flex flex-col">
                                            <FormLabel className="text-xs">Design 1</FormLabel>
                                            <Popover open={openPopovers.side1Design} onOpenChange={(open) => setPopoverOpen('side1Design', open)}>
                                                <PopoverTrigger asChild>
                                                    <FormControl>
                                                        <Button
                                                            variant="outline"
                                                            role="combobox"
                                                            disabled={!watchedValues.lamination}
                                                            className={cn(
                                                                "w-full justify-between",
                                                                !field.value && "text-muted-foreground"
                                                            )}
                                                        >
                                                            {field.value || "Select design"}
                                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                        </Button>
                                                    </FormControl>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-[300px] p-0">
                                                    <Command>
                                                        <CommandInput placeholder="Search design..." />
                                                        <CommandList>
                                                            <CommandEmpty>No design found.</CommandEmpty>
                                                            <CommandGroup>
                                                                {productConfig.designOptions.map((design) => (
                                                                    <CommandItem
                                                                        value={design.value}
                                                                        key={design.id}
                                                                        onSelect={() => {
                                                                            form.setValue('side1Design', design.value, { shouldValidate: true });
                                                                            setPopoverOpen('side1Design', false);
                                                                        }}
                                                                    >
                                                                        <Check
                                                                            className={cn(
                                                                                "mr-2 h-4 w-4",
                                                                                design.value === field.value
                                                                                    ? "opacity-100"
                                                                                    : "opacity-0"
                                                                            )}
                                                                        />
                                                                        {design.value}
                                                                    </CommandItem>
                                                                ))}
                                                            </CommandGroup>
                                                        </CommandList>
                                                    </Command>
                                                </PopoverContent>
                                            </Popover>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                {watchedValues.lamination !== 'OSR' && (
                                    <FormField
                                        control={form.control}
                                        name="side2Design"
                                        render={({ field }) => (
                                            <FormItem className="flex flex-col">
                                                <FormLabel className="text-xs">Design 2</FormLabel>
                                                <Popover open={openPopovers.side2Design} onOpenChange={(open) => setPopoverOpen('side2Design', open)}>
                                                    <PopoverTrigger asChild>
                                                        <FormControl>
                                                            <Button
                                                                variant="outline"
                                                                role="combobox"
                                                                disabled={!watchedValues.lamination || watchedValues.lamination === 'OSR'}
                                                                className={cn(
                                                                    "w-full justify-between",
                                                                    !field.value && "text-muted-foreground"
                                                                )}
                                                            >
                                                                {field.value || "Select design"}
                                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                            </Button>
                                                        </FormControl>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-[300px] p-0">
                                                        <Command>
                                                            <CommandInput placeholder="Search design..." />
                                                            <CommandList>
                                                                <CommandEmpty>No design found.</CommandEmpty>
                                                                <CommandGroup>
                                                                    {side2DesignOptions.map((design) => (
                                                                        <CommandItem
                                                                            value={design.value}
                                                                            key={design.id}
                                                                            onSelect={() => {
                                                                                form.setValue('side2Design', design.value, { shouldValidate: true });
                                                                                setPopoverOpen('side2Design', false);
                                                                            }}
                                                                        >
                                                                            <Check
                                                                                className={cn(
                                                                                    "mr-2 h-4 w-4",
                                                                                    design.value === field.value
                                                                                        ? "opacity-100"
                                                                                        : "opacity-0"
                                                                                )}
                                                                            />
                                                                            {design.value}
                                                                        </CommandItem>
                                                                    ))}
                                                                </CommandGroup>
                                                            </CommandList>
                                                        </Command>
                                                    </PopoverContent>
                                                </Popover>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                )}
                            </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {watchedValues.lamination !== 'Plain' && (
                                <FormField
                                    control={form.control}
                                    name="pvc"
                                    render={({ field }) => (
                                        <FormItem className="flex flex-col">
                                            <FormLabel className="text-xs">PVC</FormLabel>
                                             <Popover open={openPopovers.pvc} onOpenChange={(open) => setPopoverOpen('pvc', open)}>
                                                <PopoverTrigger asChild>
                                                    <FormControl>
                                                        <Button variant="outline" role="combobox" disabled={!watchedValues.lamination} className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
                                                            {field.value || "Select PVC option"}
                                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                        </Button>
                                                    </FormControl>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-[300px] p-0">
                                                    <Command>
                                                        <CommandInput placeholder="Search PVC option..." />
                                                        <CommandList>
                                                            <CommandEmpty>No PVC option found.</CommandEmpty>
                                                            <CommandGroup>
                                                                {productConfig.pvcOptions.map(pvc => (
                                                                     <CommandItem value={pvc.value} key={pvc.id} onSelect={() => {
                                                                        form.setValue('pvc', pvc.value);
                                                                        setPopoverOpen('pvc', false);
                                                                     }}>
                                                                        <Check className={cn("mr-2 h-4 w-4", pvc.value === field.value ? "opacity-100" : "opacity-0")} />
                                                                        {pvc.value}
                                                                    </CommandItem>
                                                                ))}
                                                            </CommandGroup>
                                                        </CommandList>
                                                    </Command>
                                                </PopoverContent>
                                            </Popover>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            )}
                             <FormField
                                control={form.control}
                                name="quantity"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-xs">Quantity</FormLabel>
                                        <FormControl>
                                            <Input
                                                type="number"
                                                placeholder="0"
                                                {...field}
                                                value={field.value ?? ''}
                                                disabled={!watchedValues.size}
                                                onChange={e => field.onChange(e.target.value === '' ? undefined : Number(e.target.value))}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>
                    </CardContent>
                    <CardFooter className="flex justify-end gap-2">
                        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
                        <Button type="button" variant="outline" onClick={handleClear}>Clear Form</Button>
                        <Button type="button" onClick={handleSave}>
                            {isEditing ? 'Update Item' : 'Add Item'}
                        </Button>
                    </CardFooter>
                </div>
            </Form>
        </Card>
        </>
    )
}
