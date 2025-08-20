
"use client";

import React from 'react';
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
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../ui/command";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { orderItemSchema } from "./order-form";
import { cn } from "@/lib/utils";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '../ui/card';
import { ProductConfig, ThicknessOption, ProductVariable, RawBoardWeightConfig } from '@/lib/types';
import { getProductConfig, getRawBoardWeightConfig } from '@/data/firebase-data';

interface OrderItemFormProps {
    onSave: (data: z.infer<typeof orderItemSchema>) => void;
    onCancel: () => void;
    initialData?: z.infer<typeof orderItemSchema>;
    weightConfig: RawBoardWeightConfig;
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
    orderItemStatus: boolean;
};


export function OrderItemForm({ onSave, onCancel, initialData, weightConfig }: OrderItemFormProps) {
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [loadingConfig, setLoadingConfig] = React.useState(true);
    const [calculatedWeight, setCalculatedWeight] = React.useState<number | null>(null);


    const [openPopovers, setOpenPopovers] = React.useState<PopoverState>({
        boardType: false, thickness: false, size: false, lamination: false,
        laminateFinish: false, pvc: false, side1Design: false, side2Design: false,
        orderItemStatus: false,
    });
    
    React.useEffect(() => {
      const fetchConfig = async () => {
        const config = await getProductConfig();
        setProductConfig(config);
        setLoadingConfig(false);
      }
      fetchConfig();
    }, []);

    const setPopoverOpen = (popover: keyof PopoverState, open: boolean) => {
        setOpenPopovers((prev) => ({ ...prev, [popover]: open }));
    };

    const form = useForm<z.infer<typeof orderItemSchema>>({
        resolver: zodResolver(orderItemSchema),
        defaultValues: initialData || {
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
        },
    });
    
    const watchedValues = form.watch();

    React.useEffect(() => {
        const { boardType, thickness, size, quantity } = watchedValues;
        if (boardType && thickness && size && quantity > 0) {
            const weightKey = `${boardType}-${String(thickness).replace('.', '_')}-${size}`;
            const perItemWeight = weightConfig[weightKey];
            if (perItemWeight) {
                setCalculatedWeight(perItemWeight * quantity);
            } else {
                setCalculatedWeight(null);
            }
        } else {
            setCalculatedWeight(null);
        }
    }, [watchedValues, weightConfig]);

    const availableThicknesses = React.useMemo(() => {
        if (!productConfig || !watchedValues.boardType) return [];
        const selectedBoardType = productConfig.boardTypes.find(bt => bt.value === watchedValues.boardType);
        return selectedBoardType?.thicknesses || [];
    }, [productConfig, watchedValues.boardType]);

    const availableSizes = React.useMemo(() => {
        if (!watchedValues.boardType || !watchedValues.thickness) return [];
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

    const handleSave = form.handleSubmit((data) => {
        onSave(data);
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
        });
    }
    
    if (loadingConfig || !productConfig) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>{initialData ? 'Edit Board Item' : 'Add Board Item'}</CardTitle>
                </CardHeader>
                <CardContent className="flex items-center justify-center p-8">
                     <Loader2 className="h-8 w-8 animate-spin text-primary" />
                     <p className="ml-4">Loading product options...</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card>
            <CardHeader>
                 <CardTitle>{initialData ? 'Edit Board Item' : 'Add Board Item'}</CardTitle>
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
                                                                {availableFinishes.map(finish => (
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
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="orderItemStatus"
                                render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel className="text-xs">Item Status</FormLabel>
                                        <Popover open={openPopovers.orderItemStatus} onOpenChange={(open) => setPopoverOpen('orderItemStatus', open)}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button variant="outline" role="combobox" className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
                                                        {field.value || "Select status (optional)"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[300px] p-0">
                                                <Command>
                                                    <CommandInput placeholder="Search status..." />
                                                    <CommandList>
                                                        <CommandEmpty>No status found.</CommandEmpty>
                                                        <CommandGroup>
                                                            {productConfig.orderItemStatusOptions.map(status => (
                                                                <CommandItem value={status.value} key={status.id} onSelect={() => {
                                                                    form.setValue('orderItemStatus', status.value);
                                                                    setPopoverOpen('orderItemStatus', false);
                                                                }}>
                                                                    <Check className={cn("mr-2 h-4 w-4", status.value === field.value ? "opacity-100" : "opacity-0")} />
                                                                    {status.value}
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
                             <FormItem>
                                <FormLabel className="text-xs">Calculated Weight (Kgs)</FormLabel>
                                <Input 
                                    type="text" 
                                    value={calculatedWeight !== null ? `~ ${calculatedWeight.toFixed(2)} kgs` : 'N/A'} 
                                    disabled 
                                />
                            </FormItem>
                        </div>
                    </CardContent>
                    <CardFooter className="flex justify-end gap-2">
                        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
                        <Button type="button" variant="outline" onClick={handleClear}>Clear Form</Button>
                        <Button type="button" onClick={handleSave}>
                            {initialData ? 'Update Item' : 'Add Item'}
                        </Button>
                    </CardFooter>
                </div>
            </Form>
        </Card>
    )
}
