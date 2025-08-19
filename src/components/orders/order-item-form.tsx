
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { useToast } from '@/hooks/use-toast';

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

const defaultSize = ['8x4'];
const allFinishOptions = ['Matte', 'Glossy', 'Matt-Glossy', '3D', 'Textured - Naagin', 'Textured - Bricks'];


interface OrderItemFormProps {
    onSave: (data: z.infer<typeof orderItemSchema>) => void;
    onCancel: () => void;
    initialData?: z.infer<typeof orderItemSchema>;
}

export function OrderItemForm({ onSave, onCancel, initialData }: OrderItemFormProps) {
    const { toast } = useToast();
    const form = useForm<z.infer<typeof orderItemSchema>>({
        resolver: zodResolver(orderItemSchema),
        defaultValues: initialData || {
             boardType: "",
             thickness: undefined,
             size: "",
             quantity: undefined,
             lamination: "",
             laminateFinish: "",
             pvc: "",
             side1Design: "",
             side2Design: "",
        },
        mode: 'onChange'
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
        if (availableSizes.length === 1 && form.getValues('size') !== availableSizes[0]) {
            form.setValue('size', availableSizes[0]);
        }
    }, [availableSizes, form]);

    const handleSave = form.handleSubmit((data) => {
        onSave(data);
    });

    const handleClear = () => {
        form.reset({
            boardType: "",
            thickness: undefined,
            size: "",
            quantity: undefined,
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
                <form>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             <FormField
                                control={form.control}
                                name="boardType"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Board Type</FormLabel>
                                        <Select onValueChange={(value) => {
                                            field.onChange(value);
                                            form.setValue('thickness', undefined as any, { shouldValidate: true });
                                            form.setValue('size', '', { shouldValidate: true });
                                        }} value={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select board" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="Bagasse">Bagasse</SelectItem>
                                                <SelectItem value="PB">Particle Board</SelectItem>
                                                <SelectItem value="MDF">MDF</SelectItem>
                                                <SelectItem value="HDF">HDF</SelectItem>
                                                <SelectItem value="HDMR">HDMR</SelectItem>
                                            </SelectContent>
                                        </Select>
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
                                    <FormItem>
                                        <FormLabel>Thickness (mm)</FormLabel>
                                        <Select 
                                            onValueChange={(value) => {
                                                field.onChange(Number(value));
                                                form.setValue('size', '', { shouldValidate: true });
                                            }} 
                                            value={String(field.value ?? '')} 
                                            disabled={!watchedValues.boardType}
                                        >
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select thickness" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {availableThicknesses.map(t => (
                                                    <SelectItem key={t} value={String(t)}>{t}mm</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="size"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Size (ft)</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value} disabled={!watchedValues.thickness}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select size" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {availableSizes.map(s => (
                                                    <SelectItem key={s} value={s}>{s}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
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
                                    <FormItem>
                                        <FormLabel>Lamination</FormLabel>
                                        <Select onValueChange={(value) => {
                                            field.onChange(value);
                                            if (value === 'OSR' && form.getValues('laminateFinish') === 'Matt-Glossy') {
                                                form.setValue('laminateFinish', '', { shouldValidate: true });
                                            }
                                            if (value !== 'OSL') {
                                                form.setValue('side2Design', form.getValues('side2Design'), { shouldValidate: true });
                                            }
                                        }} value={field.value} disabled={!watchedValues.size}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select lamination" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="BSL">BSL</SelectItem>
                                                <SelectItem value="OSL">OSL</SelectItem>
                                                <SelectItem value="OSR">OSR</SelectItem>
                                                <SelectItem value="Plain">Plain</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                             {watchedValues.lamination !== 'Plain' && (
                                <FormField
                                    control={form.control}
                                    name="laminateFinish"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Finish</FormLabel>
                                            <Select onValueChange={field.onChange} value={field.value || ''} disabled={!watchedValues.lamination}>
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Select finish" />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    {availableFinishes.map(finish => (
                                                        <SelectItem key={finish} value={finish}>{finish}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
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
                                            <FormLabel>Design 1</FormLabel>
                                            <Popover>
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
                                                                            form.setValue('side1Design', design, { shouldValidate: true })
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
                                                <FormLabel>Design 2</FormLabel>
                                                <Popover>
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
                                                                                form.setValue('side2Design', design, { shouldValidate: true })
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
                                        <FormItem>
                                            <FormLabel>PVC</FormLabel>
                                            <Select onValueChange={field.onChange} value={field.value || ''} disabled={!watchedValues.lamination}>
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Select PVC option" />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    <SelectItem value="Both Side PVC">Both Side PVC</SelectItem>
                                                    <SelectItem value="One Side PVC">One Side PVC</SelectItem>
                                                    <SelectItem value="No PVC">No PVC</SelectItem>
                                                </SelectContent>
                                            </Select>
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
                                        <FormLabel>Quantity</FormLabel>
                                        <FormControl>
                                            <Input type="number" placeholder="0" {...field} disabled={!watchedValues.size} onChange={e => field.onChange(Number(e.target.value))}/>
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
                </form>
            </Form>
        </Card>
    )
}
