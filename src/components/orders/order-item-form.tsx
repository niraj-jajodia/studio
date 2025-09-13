
"use client";

import * as React from 'react';
import { useForm, useFieldArray } from "react-hook-form";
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
import { PlusCircle, ChevronsUpDown, Check, Weight, Share2, Loader2, Pencil, AlertTriangle } from "lucide-react";
import { Textarea } from "../ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../ui/command";
import { CalendarIcon } from "lucide-react";
import { Calendar } from "../ui/calendar";
import { cn, generateWhatsAppMessage, sendWhatsAppMessage } from "@/lib/utils";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import type { Order, Customer, OrderStatus, ProductConfig, RawBoardStockItem, OrderItem, ReadyBoardStockItem } from "@/lib/types";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '../ui/card';
import { addOrderFirebase, updateOrderFirebase, addCustomerFirebase, updateCustomerFirebase } from "@/data/firebase-data";
import { OrderItemCard } from "./order-item-card";
import { Checkbox } from "../ui/checkbox";
import { Label } from "../ui/label";
import useBeforeUnload from "@/hooks/use-before-unloaded";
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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { Badge } from "../ui/badge";
import { getRawBoardStock, revertReadyBoardStockQuantity } from "@/data/inventory-data";
import { ReadyStockSuggestionModal, SuggestedMatch } from "./ready-stock-suggestion-modal";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell, TableFooter } from "../ui/table";
import { useOrderFormData } from "@/hooks/use-order-form-data";
import { ConfirmItemUpdateModal } from "./confirm-item-update-modal";
import { useAuth } from "@/context/auth-context";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from '../ui/select';
import { orderItemSchema } from './order-form';


type OrderItemFormValues = z.infer<typeof orderItemSchema>;

interface OrderItemFormProps {
    onSave: (data: OrderItemFormValues) => void;
    onUpdateClicked: (data: OrderItemFormValues) => void;
    onCancel: () => void;
    initialData?: Partial<OrderItemFormValues>;
    order?: Order | null;
    productConfig: ProductConfig | null;
    isEditing: boolean;
}

export function OrderItemForm({ onSave, onCancel, initialData, order, productConfig, isEditing, onUpdateClicked }: OrderItemFormProps) {
    const { toast } = useToast();
    const [openState, setOpenState] = React.useState({
        boardType: false,
        thickness: false,
        size: false,
        side1: false,
        side2: false,
    });
    
    const form = useForm<OrderItemFormValues>({
        resolver: zodResolver(orderItemSchema),
        defaultValues: initialData || {
            quantity: undefined,
            lamination: "",
            pvc: "No PVC",
        },
    });

    const { watch, control, setValue, trigger } = form;

    const lamination = watch('lamination');
    const boardType = watch('boardType');
    const thickness = watch('thickness');

    const availableThicknesses = React.useMemo(() => {
        if (!boardType) return [];
        return productConfig?.boardTypes.find(bt => bt.value === boardType)?.thicknesses || [];
    }, [boardType, productConfig]);

    const availableSizes = React.useMemo(() => {
        if (!thickness) return [];
        return availableThicknesses.find(t => t.value === thickness)?.sizes || [];
    }, [thickness, availableThicknesses]);

    React.useEffect(() => {
        if (lamination === 'Plain') {
            setValue('side1Design', '');
            setValue('side2Design', '');
            setValue('laminateFinish', '');
        }
        trigger('lamination');
    }, [lamination, setValue, trigger]);

     const calculateWeight = React.useCallback((item: OrderItemFormValues, config: ProductConfig | null): number => {
        if (!config) return 0;
        const { boardType, thickness, size, quantity } = item;
        const weightConfig = config.rawBoardWeightConfig;

        if (!weightConfig || !boardType || !thickness || !size || !quantity) {
            return 0;
        }

        const thicknessString = String(thickness).replace('.', '_');
        const weightKey = `${boardType}-${thicknessString}-${size}`;
        const weightPerBoard = weightConfig[weightKey] || 0;

        return weightPerBoard * quantity;
    }, []);

    const watchedQuantity = watch('quantity');
    const watchedSize = watch('size');
    const itemWeight = React.useMemo(() => {
        const itemData = { boardType, thickness, size: watchedSize, quantity: watchedQuantity };
        return calculateWeight(itemData as OrderItemFormValues, productConfig);
    }, [boardType, thickness, watchedSize, watchedQuantity, calculateWeight, productConfig]);


    const handleSaveClicked = (data: OrderItemFormValues) => {
        const finalData = { ...data, weight: itemWeight };
        if (isEditing) {
            onUpdateClicked(finalData);
        } else {
            onSave(finalData);
        }
    };

    if (!productConfig) {
        return <Card><CardContent className="p-4 text-center">Loading product configuration...</CardContent></Card>;
    }

    return (
        <Card>
            <CardHeader>
                 <CardTitle>{isEditing ? 'Edit Item' : 'Add New Item'}</CardTitle>
            </CardHeader>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(handleSaveClicked)}>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                            <FormField
                                control={control}
                                name="boardType"
                                render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Board Type</FormLabel>
                                        <Popover open={openState.boardType} onOpenChange={(isOpen) => setOpenState(prev => ({...prev, boardType: isOpen}))}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button variant="outline" role="combobox" className={cn("justify-between", !field.value && "text-muted-foreground")}>
                                                        {field.value || "Select board"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                <Command><CommandInput placeholder="Search board..." /><CommandList><CommandEmpty>No board found.</CommandEmpty><CommandGroup>
                                                    {productConfig.boardTypes.map(bt => (
                                                        <CommandItem value={bt.value} key={bt.id} onSelect={() => { setValue("boardType", bt.value); setValue("thickness", undefined as any); setValue("size", ""); setOpenState(prev => ({...prev, boardType: false})); }}>
                                                            {bt.value}<Check className={cn("ml-auto h-4 w-4", bt.value === field.value ? "opacity-100" : "opacity-0")} />
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup></CommandList></Command>
                                            </PopoverContent>
                                        </Popover>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={control}
                                name="thickness"
                                render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Thickness</FormLabel>
                                        <Popover open={openState.thickness} onOpenChange={(isOpen) => setOpenState(prev => ({...prev, thickness: isOpen}))}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button variant="outline" role="combobox" disabled={!boardType} className={cn("justify-between", !field.value && "text-muted-foreground")}>
                                                        {field.value ? `${field.value}mm` : "Select thickness"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                <Command><CommandInput placeholder="Search thickness..." /><CommandList><CommandEmpty>No thickness found.</CommandEmpty><CommandGroup>
                                                    {availableThicknesses.map(t => (
                                                        <CommandItem value={String(t.value)} key={t.id} onSelect={() => { setValue("thickness", t.value); setValue("size", ""); setOpenState(prev => ({...prev, thickness: false})); }}>
                                                            {t.value}mm<Check className={cn("ml-auto h-4 w-4", t.value === field.value ? "opacity-100" : "opacity-0")} />
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup></CommandList></Command>
                                            </PopoverContent>
                                        </Popover>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                             <FormField
                                control={control}
                                name="size"
                                render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Size</FormLabel>
                                        <Popover open={openState.size} onOpenChange={(isOpen) => setOpenState(prev => ({...prev, size: isOpen}))}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button variant="outline" role="combobox" disabled={!thickness} className={cn("justify-between", !field.value && "text-muted-foreground")}>
                                                        {field.value || "Select size"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                <Command><CommandInput placeholder="Search size..." /><CommandList><CommandEmpty>No size found.</CommandEmpty><CommandGroup>
                                                    {availableSizes.map(s => (
                                                        <CommandItem value={s.value} key={s.id} onSelect={() => { setValue("size", s.value); setOpenState(prev => ({...prev, size: false})); }}>
                                                            {s.value}<Check className={cn("ml-auto h-4 w-4", s.value === field.value ? "opacity-100" : "opacity-0")} />
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup></CommandList></Command>
                                            </PopoverContent>
                                        </Popover>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={control}
                                name="quantity"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Quantity</FormLabel>
                                        <FormControl><Input type="number" {...field} onChange={(e) => field.onChange(Number(e.target.value))} /></FormControl>
                                        {itemWeight > 0 && <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1"><Weight className="h-3 w-3"/>~{itemWeight.toFixed(2)} kgs</p>}
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                             <FormField control={control} name="lamination" render={({ field }) => (
                                <FormItem><FormLabel>Lamination</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select a lamination type" /></SelectTrigger></FormControl><SelectContent>{productConfig.laminationOptions.map(o => (<SelectItem key={o.id} value={o.value}>{o.value}</SelectItem>))}</SelectContent></Select><FormMessage /></FormItem>
                             )}/>
                              {lamination !== "Plain" && (<>
                                <FormField control={control} name="laminateFinish" render={({ field }) => (
                                    <FormItem><FormLabel>Finish</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select finish" /></SelectTrigger></FormControl><SelectContent>{productConfig.finishOptions.map(o => (<SelectItem key={o.id} value={o.value}>{o.value}</SelectItem>))}</SelectContent></Select><FormMessage /></FormItem>
                                )}/>
                                <FormField control={control} name="pvc" render={({ field }) => (
                                    <FormItem><FormLabel>PVC</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select PVC type" /></SelectTrigger></FormControl><SelectContent>{productConfig.pvcOptions.map(o => (<SelectItem key={o.id} value={o.value}>{o.value}</SelectItem>))}</SelectContent></Select><FormMessage /></FormItem>
                                )}/>
                            </>)}
                        </div>
                        {lamination !== "Plain" && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={control}
                                    name="side1Design"
                                    render={({ field }) => (
                                        <FormItem className="flex flex-col">
                                            <FormLabel>Side 1 Design</FormLabel>
                                            <Popover open={openState.side1} onOpenChange={(isOpen) => setOpenState(prev => ({...prev, side1: isOpen}))}><PopoverTrigger asChild><FormControl>
                                                <Button variant="outline" role="combobox" className={cn("justify-between font-normal", !field.value && "text-muted-foreground")}>
                                                    {field.value || "Select design..."}<ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command><CommandInput placeholder="Search design..." /><CommandList><CommandEmpty>No design found.</CommandEmpty><CommandGroup>
                                                {productConfig.designOptions.map(d => (
                                                    <CommandItem value={d.value} key={d.id} onSelect={() => { setValue("side1Design", d.value); setOpenState(prev => ({...prev, side1: false})); }}>
                                                        {d.value}<Check className={cn("ml-auto h-4 w-4", d.value === field.value ? "opacity-100" : "opacity-0")} />
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup></CommandList></Command></PopoverContent>
                                            </Popover><FormMessage />
                                        </FormItem>
                                    )}
                                />
                                {lamination === "BSL" && (
                                    <FormField
                                        control={control}
                                        name="side2Design"
                                        render={({ field }) => (
                                            <FormItem className="flex flex-col">
                                                <FormLabel>Side 2 Design</FormLabel>
                                                <Popover open={openState.side2} onOpenChange={(isOpen) => setOpenState(prev => ({...prev, side2: isOpen}))}><PopoverTrigger asChild><FormControl>
                                                    <Button variant="outline" role="combobox" className={cn("justify-between font-normal", !field.value && "text-muted-foreground")}>
                                                        {field.value || "Select design..."}<ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command><CommandInput placeholder="Search design..." /><CommandList><CommandEmpty>No design found.</CommandEmpty><CommandGroup>
                                                    {productConfig.designOptions.map(d => (
                                                        <CommandItem value={d.value} key={d.id} onSelect={() => { setValue("side2Design", d.value); setOpenState(prev => ({...prev, side2: false})); }}>
                                                            {d.value}<Check className={cn("ml-auto h-4 w-4", d.value === field.value ? "opacity-100" : "opacity-0")} />
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup></CommandList></Command></PopoverContent>
                                                </Popover><FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                )}
                            </div>
                        )}
                        
                         {isEditing && (
                            <FormField
                                control={control}
                                name="orderItemStatus"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Item Status</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Set item status" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {productConfig.orderItemStatusOptions.map(opt => (
                                                    <SelectItem key={opt.id} value={opt.value}>
                                                        {opt.value}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        )}

                    </CardContent>
                    <CardFooter className="flex justify-end gap-2">
                        <Button type="button" variant="ghost" onClick={onCancel}>
                            Cancel
                        </Button>
                        <Button type="submit">
                            {isEditing ? 'Update Item' : 'Add Item'}
                        </Button>
                    </CardFooter>
                </form>
            </Form>
        </Card>
    );
}

    