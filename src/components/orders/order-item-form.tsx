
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
import { ProductConfig, ThicknessOption, ProductVariable, RawBoardStockItem, Order, OrderItem } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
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
import { Table, TableHead, TableRow, TableBody, TableCell, TableHeader } from "../ui/table";
import { getRawBoardStock, getStockKeyForRawBoardItem } from '@/data/inventory-data';


interface OrderItemFormProps {
    onSave: (data: z.infer<typeof orderItemSchema>, status?: OrderItem['orderItemStatus']) => void;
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
    
    const [openPopovers, setOpenPopovers] = React.useState<PopoverState>({
        boardType: false, thickness: false, size: false, lamination: false,
        laminateFinish: false, pvc: false, side1Design: false, side2Design: false,
    });

    const [isStockAlertOpen, setIsStockAlertOpen] = React.useState(false);
    const [failingItemInfo, setFailingItemInfo] = React.useState<any>(null);
    const [formDataToSubmit, setFormDataToSubmit] = React.useState<z.infer<typeof orderItemSchema> | null>(null);

    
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
    
    const proceedWithSave = (data: z.infer<typeof orderItemSchema>, status?: OrderItem['orderItemStatus']) => {
        const itemWithWeight = { ...data, weight: calculateWeight(data), remainingqty: data.lamination === 'Plain' ? 0 : data.quantity };
        onSave(itemWithWeight, status);
        setIsStockAlertOpen(false);
        setFormDataToSubmit(null);
    }

    const handleSave = form.handleSubmit(async (data) => {
        if (data.isFulfilledFromStock) {
            proceedWithSave(data, 'Fulfilled from Ready Stock');
            return;
        }

        // Run stock check
        const rawBoardStock = await getRawBoardStock();
        const key = getStockKeyForRawBoardItem(data);
        const stockItem = rawBoardStock[key];
        
        let quantityAlreadyInOrder = 0;
        if(order?.items) {
             quantityAlreadyInOrder = order.items
                .filter(i => {
                    // Exclude the very item we are editing
                    if(isEditing && i.id === data.id) return false;
                    return getStockKeyForRawBoardItem(i) === key && !i.isFulfilledFromStock;
                })
                .reduce((sum, i) => sum + i.quantity, 0);
        }

        const totalProcured = stockItem?.totalProcured || 0;
        const totalOrder = (stockItem?.totalOrder || 0) + quantityAlreadyInOrder;
        const totalReady = stockItem?.totalReady || 0;
        const totalBGrade = stockItem?.totalBGrade || 0;
        const totalDispatched = stockItem?.totalDispatched || 0;
        const inventoryAdjustment = stockItem?.inventoryAdjustment || 0;
        
        const netQuantity = totalProcured - totalOrder - totalReady - totalBGrade - totalDispatched - inventoryAdjustment;

        if(data.quantity > netQuantity) {
            setFailingItemInfo({
                boardType: data.boardType,
                thickness: data.thickness,
                size: data.size,
                orderQuantity: data.quantity,
                netQuantity: netQuantity,
            });
            setFormDataToSubmit(data);
            setIsStockAlertOpen(true);
        } else {
            proceedWithSave(data, 'Draft');
        }

    });
    
    const handleProceedWithAddItem = () => {
        if (formDataToSubmit) {
            proceedWithSave(formDataToSubmit, 'On Hold');
        }
        setIsStockAlertOpen(false);
        setFormDataToSubmit(null);
    };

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
                        <AlertDialogTitle>Insufficient Raw Board Stock</AlertDialogTitle>
                        <AlertDialogDescription>
                            The requested quantity exceeds the available net stock. If you proceed, this item will be marked as "On Hold".
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <Table>
                        <TableBody>
                            <TableRow><TableCell>Board</TableCell><TableCell>{failingItemInfo?.boardType} {failingItemInfo?.thickness}mm {failingItemInfo?.size}ft</TableCell></TableRow>
                            <TableRow><TableCell>Order Quantity</TableCell><TableCell>{failingItemInfo?.orderQuantity?.toLocaleString('en-IN')}</TableCell></TableRow>
                            <TableRow><TableCell>Available Net Quantity</TableCell><TableCell>{failingItemInfo?.netQuantity?.toLocaleString('en-IN')}</TableCell></TableRow>
                            <TableRow className="font-bold text-destructive"><TableCell>Shortfall</TableCell><TableCell>{(failingItemInfo?.orderQuantity - failingItemInfo?.netQuantity).toLocaleString('en-IN')}</TableCell></TableRow>
                        </TableBody>
                    </Table>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setFormDataToSubmit(null)}>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleProceedWithAddItem}>
                            Proceed Anyway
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
