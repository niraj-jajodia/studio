

"use client";

import React from 'react';
import { useFormContext, Controller } from "react-hook-form";
import {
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
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../ui/command";
import { Trash2, Edit, CheckCircle, Check, ChevronsUpDown } from "lucide-react";
import { OrderFormValues } from "./order-form";
import { designOptions } from "@/data/design-options";
import { cn } from "@/lib/utils";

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

interface OrderItemCardProps {
    form: any; // UseFormReturn<OrderFormValues> is complex to pass
    index: number;
    remove: (index: number) => void;
    openAccordionValue: string | undefined;
    handleAccordionValueChange: (value: string | undefined) => void;
    handleDoneEditing: (index: number) => void;
}

export function OrderItemCard({ form, index, remove, openAccordionValue, handleAccordionValueChange, handleDoneEditing }: OrderItemCardProps) {
    const item = form.watch(`items.${index}`);
    const isEditing = openAccordionValue === `item-${index}`;

    if (!item) return null;

    const currentBoardType = item.boardType;
    const currentThickness = item.thickness;
    const currentSize = item.size;
    const currentLamination = item.lamination;

    const availableThicknesses = thicknessOptionsByBoardType[currentBoardType] || [];
    const availableSizes = (sizeOptionsByBoardAndThickness[currentBoardType] && sizeOptionsByBoardAndThickness[currentBoardType][currentThickness]) || defaultSize;
    const availableFinishes = currentLamination === 'OSR'
        ? allFinishOptions.filter(f => f !== 'Matt-Glossy')
        : allFinishOptions;

    const side2DesignOptions = currentLamination === 'OSL'
        ? ['S. White', 'Stock White', 'F. White']
        : designOptions;
    
    React.useEffect(() => {
        if (availableSizes.length === 1 && form.getValues(`items.${index}.size`) !== availableSizes[0]) {
            form.setValue(`items.${index}.size`, availableSizes[0]);
        }
    }, [availableSizes, index, form]);

    return (
        <AccordionItem value={`item-${index}`} className="border bg-card rounded-lg px-4">
            <AccordionTrigger
                className="hover:no-underline"
                onClick={(e) => {
                     // Prevent default accordion behavior if we are already editing this item
                    if (isEditing) {
                        e.preventDefault();
                    }
                }}
            >
                <div className="flex justify-between items-center w-full">
                    <div className="text-left">
                        <p className="font-medium">
                            {item.boardType ? `${item.boardType}, ${item.thickness || '_'}mm, ${item.size || '_'}ft` : `Item #${index + 1}`}
                        </p>
                        <p className="text-sm text-muted-foreground">
                            {item.lamination ? `${item.quantity || 0} pcs - ${item.lamination} ${item.laminateFinish || ''}` : "New Item"}
                        </p>
                    </div>
                    <div className="flex items-center gap-2 pr-2">
                        {isEditing ? (
                            <Button type="button" size="icon" variant="ghost" className="text-green-600 hover:text-green-700" onClick={(e) => { e.stopPropagation(); handleDoneEditing(index); }}>
                                <CheckCircle />
                            </Button>
                        ) : (
                            <Button type="button" size="icon" variant="ghost" onClick={(e) => { e.stopPropagation(); handleAccordionValueChange(`item-${index}`); }} >
                                <Edit />
                            </Button>
                        )}
                        <Button type="button" variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={(e) => { e.stopPropagation(); remove(index); }}>
                            <Trash2 />
                        </Button>
                    </div>
                </div>
            </AccordionTrigger>
            <AccordionContent>
                <div className="flex flex-col gap-4 pt-4">
                    {/* Line 1 */}
                    <FormField
                        control={form.control}
                        name={`items.${index}.boardType`}
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Board Type</FormLabel>
                                <Select onValueChange={(value) => {
                                    field.onChange(value);
                                    form.setValue(`items.${index}.thickness`, undefined as any);
                                    form.setValue(`items.${index}.size`, '');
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

                    {/* Line 2 */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name={`items.${index}.thickness`}
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Thickness (mm)</FormLabel>
                                    <Select onValueChange={(value) => {
                                        field.onChange(value);
                                        form.setValue(`items.${index}.size`, '');
                                    }} value={String(field.value ?? '')} disabled={!currentBoardType}>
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
                            name={`items.${index}.size`}
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Size (ft)</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value} disabled={!currentBoardType || !currentThickness}>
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

                    {/* Line 3 */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name={`items.${index}.lamination`}
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Lamination</FormLabel>
                                    <Select onValueChange={(value) => {
                                        field.onChange(value);
                                        if (value === 'OSR' && form.getValues(`items.${index}.laminateFinish`) === 'Matt-Glossy') {
                                            form.setValue(`items.${index}.laminateFinish`, '');
                                        }
                                        if (value !== 'OSL') {
                                            form.setValue(`items.${index}.side2Design`, form.getValues(`items.${index}.side2Design`));
                                        }
                                    }} value={field.value} disabled={!currentSize}>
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
                        {currentLamination !== 'Plain' && (
                            <FormField
                                control={form.control}
                                name={`items.${index}.laminateFinish`}
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Finish</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value} disabled={!currentLamination}>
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

                    {/* Line 4 */}
                    {currentLamination !== 'Plain' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name={`items.${index}.side1Design`}
                                render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Design 1</FormLabel>
                                        <Popover>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button
                                                        variant="outline"
                                                        role="combobox"
                                                        disabled={!currentLamination}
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
                                                                        form.setValue(`items.${index}.side1Design`, design)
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
                            {currentLamination !== 'OSR' && (
                                <FormField
                                    control={form.control}
                                    name={`items.${index}.side2Design`}
                                    render={({ field }) => (
                                        <FormItem className="flex flex-col">
                                            <FormLabel>Design 2</FormLabel>
                                            <Popover>
                                                <PopoverTrigger asChild>
                                                    <FormControl>
                                                        <Button
                                                            variant="outline"
                                                            role="combobox"
                                                            disabled={!currentLamination}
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
                                                                            form.setValue(`items.${index}.side2Design`, design)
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

                    {/* Line 5 */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {currentLamination !== 'Plain' && (
                            <FormField
                                control={form.control}
                                name={`items.${index}.pvc`}
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>PVC</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value} disabled={!currentLamination}>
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
                            name={`items.${index}.quantity`}
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Quantity</FormLabel>
                                    <FormControl>
                                        <Input type="number" placeholder="0" {...field} disabled={!currentSize} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </div>
                </div>
            </AccordionContent>
        </AccordionItem>
    );
}
