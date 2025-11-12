
"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, Check, Upload, Droplets, CalendarIcon, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { ContractVendor, WaterCanSupply } from "@/lib/types";
import { getContractVendors, addWaterCanSupply, getWaterCanSupplies, deleteWaterCanSupply, updateWaterCanSupply } from "@/data/contract-vendor-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { format } from "date-fns";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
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

const supplySchema = z.object({
    vendorId: z.string().min(1, "Vendor is required."),
    vendorName: z.string(),
    date: z.date({ required_error: "Supply date is required."}),
    totalCans: z.coerce.number().min(1, "Number of cans must be greater than zero."),
    costPerCan: z.coerce.number().min(0.01, "Cost must be greater than zero."),
    totalCost: z.coerce.number(),
    advancePaid: z.coerce.number().optional().default(0),
    slipFile: z.instanceof(File).optional(),
});

type SupplyFormValues = z.infer<typeof supplySchema>;

export default function WaterCanSupplyPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const [vendors, setVendors] = React.useState<ContractVendor[]>([]);
    const [supplies, setSupplies] = React.useState<WaterCanSupply[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [supplyToEdit, setSupplyToEdit] = React.useState<WaterCanSupply | null>(null);
    const [isPopoverOpen, setIsPopoverOpen] = React.useState(false);
    const [isDatePickerOpen, setIsDatePickerOpen] = React.useState(false);
    const [supplyToDelete, setSupplyToDelete] = React.useState<WaterCanSupply | null>(null);

    const isEditMode = !!supplyToEdit;

    const form = useForm<SupplyFormValues>({
        resolver: zodResolver(supplySchema),
        defaultValues: { 
            date: new Date(),
            vendorId: '',
            vendorName: '',
            totalCans: undefined,
            costPerCan: undefined,
            totalCost: 0,
            advancePaid: 0,
            slipFile: undefined,
        }
    });

    const { watch, setValue, reset } = form;
    const watchedCans = watch('totalCans');
    const watchedCostPerCan = watch('costPerCan');

    React.useEffect(() => {
        const total = (watchedCans || 0) * (watchedCostPerCan || 0);
        setValue('totalCost', total);
    }, [watchedCans, watchedCostPerCan, setValue]);

    const fetchInitialData = React.useCallback(async () => {
        setLoading(true);
        try {
            const [allVendors, allSupplies] = await Promise.all([
                getContractVendors(),
                getWaterCanSupplies()
            ]);
            const waterCanVendors = allVendors.filter(v => v.vendorType === 'Water Can');
            setVendors(waterCanVendors);
            setSupplies(allSupplies);
        } catch (error) {
            toast({ title: "Error", description: "Failed to load data.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);
    
    React.useEffect(() => {
        fetchInitialData();
    }, [fetchInitialData]);

    const handleOpenModal = (supply: WaterCanSupply | null) => {
        if (supply) {
            setSupplyToEdit(supply);
            reset({
                ...supply,
                date: new Date(supply.date),
                slipFile: undefined,
            });
        } else {
            setSupplyToEdit(null);
            reset({ date: new Date(), vendorId: '', vendorName: '', totalCans: undefined, costPerCan: undefined, totalCost: 0, advancePaid: 0, slipFile: undefined });
        }
        setIsModalOpen(true);
    };

    const onSubmit = async (data: SupplyFormValues) => {
        setIsSubmitting(true);
        try {
             if (isEditMode && supplyToEdit) {
                await updateWaterCanSupply(supplyToEdit.id, {
                    ...data,
                    date: format(data.date, "yyyy-MM-dd"),
                });
                toast({ title: "Success", description: "Supply details updated." });
            } else {
                if (!data.slipFile) {
                    toast({ title: "Error", description: "Water can slip is required for new entries.", variant: "destructive" });
                    setIsSubmitting(false);
                    return;
                }
                await addWaterCanSupply({
                    ...data,
                    slipFile: data.slipFile,
                    date: format(data.date, "yyyy-MM-dd"),
                });
                toast({ title: "Success", description: "New water can supply added." });
            }
            
            setIsModalOpen(false);
            setSupplyToEdit(null);
            fetchInitialData();
        } catch (error) {
            toast({ title: "Error", description: "Failed to save supply details.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handleDelete = async () => {
        if (!supplyToDelete) return;
        try {
            await deleteWaterCanSupply(supplyToDelete.id);
            toast({ title: "Success", description: "Supply record deleted.", variant: "destructive"});
            fetchInitialData();
        } catch (error) {
            toast({ title: "Error", description: "Could not delete supply.", variant: "destructive"});
        } finally {
            setSupplyToDelete(null);
        }
    };

    return (
        <MainLayout>
             <AlertDialog open={!!supplyToDelete} onOpenChange={() => setSupplyToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                           This action cannot be undone. This will permanently delete the supply record
                           {supplyToDelete ? ` from ${format(new Date(supplyToDelete.date), 'PPP')}` : ''}.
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
             <Dialog open={isModalOpen} onOpenChange={(isOpen) => { if (!isOpen) setSupplyToEdit(null); setIsModalOpen(isOpen);}}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{isEditMode ? 'Edit' : 'Add'} Water Can Supply</DialogTitle>
                        <DialogDescription>Enter the details for the new supply.</DialogDescription>
                    </DialogHeader>
                     <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                            <FormField
                                control={form.control}
                                name="vendorId"
                                render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Vendor</FormLabel>
                                        <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button variant="outline" role="combobox" className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
                                                        {field.value ? vendors.find(v => v.id === field.value)?.name : "Select a vendor"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                <Command><CommandInput placeholder="Search vendor..." /><CommandList><CommandEmpty>No vendor found.</CommandEmpty><CommandGroup>
                                                    {vendors.map(vendor => (
                                                        <CommandItem value={vendor.name} key={vendor.id} onSelect={() => {
                                                            form.setValue("vendorId", vendor.id);
                                                            form.setValue("vendorName", vendor.name);
                                                            setIsPopoverOpen(false);
                                                        }}>
                                                            <Check className={cn("mr-2 h-4 w-4", vendor.id === field.value ? "opacity-100" : "opacity-0")} />
                                                            {vendor.name}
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
                                control={form.control}
                                name="date"
                                render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Supply Date</FormLabel>
                                        <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button
                                                        variant={"outline"}
                                                        className={cn("w-full pl-3 text-left font-normal",!field.value && "text-muted-foreground")}
                                                    >
                                                        {field.value ? (format(field.value, "PPP")) : (<span>Pick a date</span>)}
                                                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-auto p-0" align="start">
                                                <Calendar
                                                    mode="single"
                                                    selected={field.value}
                                                    onSelect={(date) => {
                                                        field.onChange(date);
                                                        setIsDatePickerOpen(false);
                                                    }}
                                                    disabled={(date) => date > new Date()}
                                                    initialFocus
                                                />
                                            </PopoverContent>
                                        </Popover>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={form.control} name="totalCans" render={({ field }) => (<FormItem><FormLabel>Total Cans</FormLabel><FormControl><Input type="number" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="costPerCan" render={({ field }) => (<FormItem><FormLabel>Cost per Can (₹)</FormLabel><FormControl><Input type="number" placeholder="0.00" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            </div>
                            <div className="p-2 rounded-md bg-muted text-muted-foreground text-sm font-semibold">Total Cost: ₹{(watch('totalCost') || 0).toLocaleString('en-IN')}</div>
                            <FormField control={form.control} name="advancePaid" render={({ field }) => (<FormItem><FormLabel>Advance Paid (₹)</FormLabel><FormControl><Input type="number" placeholder="0.00" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            
                             {!isEditMode && (<FormField
                                control={form.control}
                                name="slipFile"
                                render={({ field: { onChange, value, ...rest } }) => (
                                    <FormItem>
                                        <FormLabel>
                                            <div className="flex items-center gap-2">
                                                <Upload className="h-4 w-4" />
                                                <span>Upload Slip *</span>
                                            </div>
                                        </FormLabel>
                                        <FormControl>
                                            <Input
                                                type="file"
                                                accept="image/*,.pdf"
                                                onChange={(e) => onChange(e.target.files?.[0])}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />)}

                             <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                                <Button type="submit" disabled={isSubmitting}>
                                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Save Supply
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Water Can Supply"
                        description="Manage all water can supply entries."
                    />
                    <div className="flex gap-2">
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href="/accounts/contract-vendors">
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back
                            </Link>
                        </Button>
                        <Button onClick={() => handleOpenModal(null)}>
                            <PlusCircle className="mr-2 h-4 w-4" />
                            Add Supply
                        </Button>
                    </div>
                </div>
                 <Card>
                    <CardHeader>
                        <CardTitle>Supply History</CardTitle>
                        <CardDescription>List of all past water can consignments.</CardDescription>
                    </CardHeader>
                    <CardContent>
                         {loading ? (
                            <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        ) : supplies.length === 0 ? (
                            <div className="flex flex-col items-center justify-center text-center gap-4 p-8 rounded-lg bg-muted/50 border border-dashed h-48">
                                <Droplets className="h-10 w-10 text-primary"/>
                                <h3 className="font-bold">No Water Can Supplies</h3>
                                <p className="text-sm text-muted-foreground">Click 'Add Supply' to get started.</p>
                            </div>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Vendor</TableHead>
                                        <TableHead className="text-right">Cans</TableHead>
                                        <TableHead className="text-right">Total Cost</TableHead>
                                        <TableHead className="text-right">Pending Payment</TableHead>
                                        <TableHead className="w-24 text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {supplies.map(supply => (
                                        <TableRow key={supply.id}>
                                            <TableCell>{format(new Date(supply.date), 'PPP')}</TableCell>
                                            <TableCell>{supply.vendorName}</TableCell>
                                            <TableCell className="text-right">{supply.totalCans.toLocaleString('en-IN')}</TableCell>
                                            <TableCell className="text-right">₹{supply.totalCost.toLocaleString('en-IN')}</TableCell>
                                            <TableCell className="text-right font-semibold">
                                                {supply.pendingPayment > 0 ? `₹${supply.pendingPayment.toLocaleString('en-IN')}` : <Badge>Paid</Badge>}
                                            </TableCell>
                                             <TableCell>
                                                {supply.paymentStatus === 'Pending' ? (
                                                    <div className="flex items-center justify-end">
                                                        <Button variant="ghost" size="icon" onClick={() => handleOpenModal(supply)}>
                                                            <Pencil className="h-4 w-4" />
                                                        </Button>
                                                        <Button variant="ghost" size="icon" onClick={() => setSupplyToDelete(supply)}>
                                                            <Trash2 className="h-4 w-4 text-destructive" />
                                                        </Button>
                                                    </div>
                                                ) : supply.paymentStatus === 'Paid' ? (
                                                    <div className="text-right">
                                                        <Badge variant="outline">Paid</Badge>
                                                    </div>
                                                ) : null}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    )
}
