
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
import { Check, ChevronsUpDown } from "lucide-react";
import { orderItemSchema } from "./order-form";
import { designOptions } from "@/data/design-options";
import { cn } from "@/lib/utils";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '../ui/card';

const boardTypeOptions = [
    { value: "Bagasse", label: "Bagasse" },
    { value: "PB", label: "Particle Board" },
    { value: "MDF", label: "MDF" },
    { value: "HDF", label: "HDF" },
    { value: "HDMR", label: "HDMR" },
];

const thicknessOptionsByBoardType: Record<string, number[]> = {
    Bagasse: [11, 17],
    PB: [8, 11, 17, 25],
    MDF: [1.9, 3, 4, 5.5, 7, 9.75, 11, 16, 16.5, 17, 18, 25],
    HDF: [2.5, 3, 4, 5.5, 7, 9.75, 11, 16, 16.5, 17, 18, 25],
    HDMR: [3, 5.5, 7.5, 11, 16.75],
};

const sizeOptionsByBoardAndThickness: Record<string, Record<number, string[]>> = {
  PB: {
    8: ['8x4', '8x3', '6x4', '6x3'],
    11: ['8x4', '8x3', '6x4', '6x3'],
    17: ['8x4', '6x4'],
  },
  Bagasse: {
    11: ['8x4', '8x3', '6x4', '6x3'],
  },
  MDF: {
    16: ['8x4', '7x4', '7x3', '6x4', '6x3', '5x3'],
  },
};

const laminationOptions = [
    { value: "BSL", label: "BSL" },
    { value: "OSL", label: "OSL" },
    { value: "OSR", label: "OSR" },
    { value: "Plain", label: "Plain" },
];

const defaultSize = ['8x4'];
const allFinishOptions = ['Matte', 'Glossy', 'Matt-Glossy', '3D', 'Textured - Naagin', 'Textured - Bricks'];
const pvcOptions = ['Both Side PVC', 'One Side PVC', 'No PVC'];


interface OrderItemFormProps {
    onSave: (data: z.infer<typeof orderItemSchema>) => void;
    onCancel: () => void;
    initialData?: z.infer<typeof orderItemSchema>;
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


export function OrderItemForm({ onSave, onCancel, initialData }: OrderItemFormProps) {
    const [openPopovers, setOpenPopovers] = React.useState<PopoverState>({
        boardType: false,
        thickness: false,
        size: false,
        lamination: false,
        laminateFinish: false,
        pvc: false,
        side1Design: false,
        side2Design: false,
    });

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
        },
    });
    
    const watchedValues = form.watch();

    const availableThicknesses = thicknessOptionsByBoardType[watchedValues.boardType] || [];
    const availableSizes = (sizeOptionsByBoardAndThickness[watchedValues.boardType] && sizeOptionsByBoardAndThickness[watchedValues.boardType][watchedValues.thickness]) || defaultSize;
    const availableFinishes = watchedValues.lamination === 'OSR'
        ? allFinishOptions.filter(f => f !== 'Matt-Glossy')
        : allFinishOptions;

    const side2DesignOptions = watchedValues.lamination === 'OSL'
        ? ['S. White', 'Stock White', 'F. White']
        : designOptions;
    
    React.useEffect(() => {
        if (!form.formState.isDirty && !initialData) {
            form.setValue('size', '');
            form.setValue('thickness', undefined as any);
        }
    }, [watchedValues.boardType, form.formState.isDirty, initialData, form]);

    React.useEffect(() => {
         if (!form.formState.isDirty && !initialData) {
            form.setValue('size', '');
        }
    }, [watchedValues.thickness, form.formState.isDirty, initialData, form]);

     React.useEffect(() => {
        if (availableSizes.length === 1 && watchedValues.thickness) {
            form.setValue('size', availableSizes[0]);
        }
    }, [availableSizes, watchedValues.thickness, form]);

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
        });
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
                                                        {field.value ? boardTypeOptions.find((bt) => bt.value === field.value)?.label : "Select board"}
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
                                                            {boardTypeOptions.map((bt) => (
                                                                <CommandItem value={bt.label} key={bt.value} onSelect={() => {
                                                                    form.setValue('boardType', bt.value);
                                                                    setPopoverOpen('boardType', false);
                                                                }}>
                                                                    <Check className={cn("mr-2 h-4 w-4", bt.value === field.value ? "opacity-100" : "opacity-0")} />
                                                                    {bt.label}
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
                                                         <CommandEmpty>No thickness found.</CommandEmpty>
                                                         <CommandGroup>
                                                            {availableThicknesses.map(t => (
                                                                <CommandItem value={String(t)} key={t} onSelect={() => {
                                                                    form.setValue('thickness', t);
                                                                    setPopoverOpen('thickness', false);
                                                                }}>
                                                                    <Check className={cn("mr-2 h-4 w-4", t === field.value ? "opacity-100" : "opacity-0")} />
                                                                    {t}mm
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
                                                            {availableSizes.map(s => (
                                                                 <CommandItem value={s} key={s} onSelect={() => {
                                                                    form.setValue('size', s);
                                                                    setPopoverOpen('size', false);
                                                                 }}>
                                                                    <Check className={cn("mr-2 h-4 w-4", s === field.value ? "opacity-100" : "opacity-0")} />
                                                                    {s}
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
                                                        {field.value ? laminationOptions.find(l => l.value === field.value)?.label : "Select lamination"}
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
                                                            {laminationOptions.map(l => (
                                                                <CommandItem value={l.label} key={l.value} onSelect={() => {
                                                                    field.onChange(l.value);
                                                                    if (l.value === 'OSR' && form.getValues('laminateFinish') === 'Matt-Glossy') {
                                                                        form.setValue('laminateFinish', '');
                                                                    }
                                                                    setPopoverOpen('lamination', false);
                                                                }}>
                                                                    <Check className={cn("mr-2 h-4 w-4", l.value === field.value ? "opacity-100" : "opacity-0")} />
                                                                    {l.label}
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
                                                                    <CommandItem value={finish} key={finish} onSelect={() => {
                                                                        form.setValue('laminateFinish', finish);
                                                                        setPopoverOpen('laminateFinish', false);
                                                                    }}>
                                                                        <Check className={cn("mr-2 h-4 w-4", finish === field.value ? "opacity-100" : "opacity-0")} />
                                                                        {finish}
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
                                                            {field.value
                                                                ? designOptions.find(
                                                                    (design) => design === field.value
                                                                )
                                                                : "Select design"}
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
                                                                {designOptions.map((design) => (
                                                                    <CommandItem
                                                                        value={design}
                                                                        key={design}
                                                                        onSelect={() => {
                                                                            form.setValue('side1Design', design, { shouldValidate: true });
                                                                            setPopoverOpen('side1Design', false);
                                                                        }}
                                                                    >
                                                                        <Check
                                                                            className={cn(
                                                                                "mr-2 h-4 w-4",
                                                                                design === field.value
                                                                                    ? "opacity-100"
                                                                                    : "opacity-0"
                                                                            )}
                                                                        />
                                                                        {design}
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
                                                                {field.value
                                                                    ? side2DesignOptions.find(
                                                                        (design) => design === field.value
                                                                    )
                                                                    : "Select design"}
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
                                                                            value={design}
                                                                            key={design}
                                                                            onSelect={() => {
                                                                                form.setValue('side2Design', design, { shouldValidate: true });
                                                                                setPopoverOpen('side2Design', false);
                                                                            }}
                                                                        >
                                                                            <Check
                                                                                className={cn(
                                                                                    "mr-2 h-4 w-4",
                                                                                    design === field.value
                                                                                        ? "opacity-100"
                                                                                        : "opacity-0"
                                                                                )}
                                                                            />
                                                                            {design}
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
                                                                {pvcOptions.map(pvc => (
                                                                     <CommandItem value={pvc} key={pvc} onSelect={() => {
                                                                        form.setValue('pvc', pvc);
                                                                        setPopoverOpen('pvc', false);
                                                                     }}>
                                                                        <Check className={cn("mr-2 h-4 w-4", pvc === field.value ? "opacity-100" : "opacity-0")} />
                                                                        {pvc}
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
                            {initialData ? 'Update Item' : 'Add Item'}
                        </Button>
                    </CardFooter>
                </div>
            </Form>
        </Card>
    )
}

    