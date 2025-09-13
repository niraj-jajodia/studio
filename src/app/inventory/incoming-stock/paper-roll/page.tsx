

"use client";

import * as React from "react";
import * as z from "zod";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, Check, ChevronsUpDown, CalendarIcon, Pencil, Trash2, Upload, Eye, CheckCircle } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { PaperRollSupply } from "@/lib/types";
import { getPaperRollSupplies, addPaperRollSupply, updatePaperRollSupply, deletePaperRollSupply, approvePaperRollSupply } from "@/data/inventory-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { format, parseISO } from "date-fns";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useOrderFormData } from "@/hooks/use-order-form-data";
import { DateTimePicker } from "@/components/ui/datetime-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const paperRollItemSchema = z.object({
  id: z.string(),
  designName: z.string().min(1, "Design name is required."),
  width: z.coerce.number({ invalid_type_error: "Required" }).min(1, "Width is required."),
  quantity: z.coerce.number().min(0.01, "Quantity must be greater than zero."),
});

const supplySchema = z.object({
  receivingDate: z.date({ required_error: "Receiving date is required." }),
  supplier: z.string().min(1, "Supplier name is required."),
  supplierInvoiceNumber: z.string().min(1, "Invoice number is required."),
  supplierInvoiceDate: z.date({ required_error: "Invoice date is required." }),
  transportName: z.string().min(1, "Transport name is required."),
  vehicleNumber: z.string().min(1, "Vehicle number is required."),
  arrivalDateTime: z.date({ required_error: "Arrival date is required." }),
  completedDateTime: z.date({ required_error: "Completed date is required." }),
  items: z.array(paperRollItemSchema).min(1, "At least one paper roll item is required."),
  notes: z.string().optional(),
  reportFile: z.instanceof(File).optional(),
});

type SupplyFormValues = z.infer<typeof supplySchema>;

const widthOptions = [3, 4];

export default function PaperRollSupplyPage() {
    const { setIsNavigating, userDetails } = useAuth();
    const { toast } = useToast();
    const { productConfig } = useOrderFormData();
    
    const [supplies, setSupplies] = React.useState<PaperRollSupply[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [supplyToEdit, setSupplyToEdit] = React.useState<PaperRollSupply | null>(null);
    const [supplyToView, setSupplyToView] = React.useState<PaperRollSupply | null>(null);
    const [supplyToDelete, setSupplyToDelete] = React.useState<PaperRollSupply | null>(null);
    const [openDesignPopovers, setOpenDesignPopovers] = React.useState<Record<number, boolean>>({});

    const isAdmin = userDetails?.role === 'Admin';
    const isEditMode = !!supplyToEdit;

    const form = useForm<SupplyFormValues>({
        resolver: zodResolver(supplySchema),
        defaultValues: { 
            items: [],
            notes: '',
            reportFile: undefined,
            supplier: '',
            supplierInvoiceNumber: '',
            transportName: '',
            vehicleNumber: '',
        },
    });
    
    const { fields, append, remove } = useFieldArray({
        control: form.control,
        name: "items"
    });

    const { reset, control } = form;

    const fetchInitialData = React.useCallback(async () => {
        setLoading(true);
        try {
            const allSupplies = await getPaperRollSupplies();
            setSupplies(allSupplies);
        } catch (error) {
            toast({ title: "Error", description: "Failed to load supply data.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);
    
    React.useEffect(() => {
        fetchInitialData();
    }, [fetchInitialData]);

    const handleOpenModal = (supply: PaperRollSupply | null) => {
        if (supply) {
            setSupplyToEdit(supply);
            reset({
                ...supply,
                receivingDate: supply.receivingDate ? parseISO(supply.receivingDate) : new Date(),
                supplierInvoiceDate: supply.supplierInvoiceDate ? parseISO(supply.supplierInvoiceDate) : new Date(),
                arrivalDateTime: supply.arrivalDateTime ? parseISO(supply.arrivalDateTime) : new Date(),
                completedDateTime: supply.completedDateTime ? parseISO(supply.completedDateTime) : new Date(),
                reportFile: undefined,
                items: supply.items || [],
            });
        } else {
            setSupplyToEdit(null);
            reset({
                receivingDate: new Date(),
                supplier: '',
                supplierInvoiceNumber: '',
                supplierInvoiceDate: new Date(),
                transportName: '',
                vehicleNumber: '',
                arrivalDateTime: new Date(),
                completedDateTime: new Date(),
                items: [{ id: 'new-0', designName: '', width: undefined, quantity: undefined }],
                notes: '',
                reportFile: undefined,
            });
        }
        setIsModalOpen(true);
    };

    const onSubmit = async (data: SupplyFormValues) => {
        setIsSubmitting(true);
        const dataForSaving = {
            ...data,
            receivingDate: data.receivingDate.toISOString(),
            supplierInvoiceDate: data.supplierInvoiceDate.toISOString(),
            arrivalDateTime: data.arrivalDateTime.toISOString(),
            completedDateTime: data.completedDateTime.toISOString(),
        };

        try {
            if (isEditMode && supplyToEdit) {
                 await updatePaperRollSupply(supplyToEdit.id, dataForSaving);
                 toast({ title: "Success", description: "Supply details updated." });
            } else {
                await addPaperRollSupply(dataForSaving);
                toast({ title: "Success", description: "New paper roll supply added." });
            }
            
            setIsModalOpen(false);
            setSupplyToEdit(null);
            fetchInitialData();
        } catch (error: any) {
            console.error("Save supply error:", error);
            toast({ title: "Error", description: error.message || `Failed to save supply details.`, variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    
     const handleDelete = async () => {
        if (!supplyToDelete) return;
        try {
            await deletePaperRollSupply(supplyToDelete.id);
            toast({ title: "Success", description: "Supply record deleted.", variant: "destructive"});
            fetchInitialData();
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Could not delete supply.", variant: "destructive"});
        } finally {
            setSupplyToDelete(null);
        }
    };

    const handleApprove = async (supplyId: string) => {
        try {
            await approvePaperRollSupply(supplyId);
            toast({ title: "Success", description: "Supply has been approved and locked." });
            fetchInitialData();
        } catch (error) {
             toast({ title: "Error", description: "Could not approve supply.", variant: "destructive"});
        }
    }

    const ViewSupplyModal = ({ supply, onClose }: { supply: PaperRollSupply | null; onClose: () => void; }) => {
        if (!supply) return null;
        return (
            <Dialog open={!!supply} onOpenChange={onClose}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Supply from {supply.supplier}</DialogTitle>
                        <DialogDescription>
                            Received on {supply.receivingDate ? format(parseISO(supply.receivingDate), 'PPP') : 'N/A'}. Invoice: {supply.supplierInvoiceNumber}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-4">
                        <Table>
                            <TableBody>
                                <TableRow><TableCell>Arrival</TableCell><TableCell>{supply.arrivalDateTime ? format(parseISO(supply.arrivalDateTime), 'PPp') : 'N/A'}</TableCell></TableRow>
                                <TableRow><TableCell>Unloading Completed</TableCell><TableCell>{supply.completedDateTime ? format(parseISO(supply.completedDateTime), 'PPp') : 'N/A'}</TableCell></TableRow>
                                <TableRow><TableCell>Transport</TableCell><TableCell>{supply.transportName}</TableCell></TableRow>
                                <TableRow><TableCell>Vehicle</TableCell><TableCell>{supply.vehicleNumber}</TableCell></TableRow>
                            </TableBody>
                        </Table>
                        <h4 className="font-semibold text-sm">Items Received</h4>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Design Name</TableHead>
                                    <TableHead>Width (ft)</TableHead>
                                    <TableHead className="text-right">Quantity (kgs)</TableHead>
                                </TableRow>
                            </TableHeader>
                             <TableBody>
                                {supply.items.map((item, index) => (
                                    <TableRow key={index}>
                                        <TableCell>{item.designName}</TableCell>
                                        <TableCell>{item.width}</TableCell>
                                        <TableCell className="text-right">{item.quantity.toLocaleString()}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        {supply.notes && <div className="pt-2"><h4 className="font-semibold text-sm">Notes</h4><p className="text-sm text-muted-foreground">{supply.notes}</p></div>}
                        {supply.reportUrl && <div className="pt-2"><h4 className="font-semibold text-sm">Report</h4><Link href={supply.reportUrl} target="_blank" className="text-sm text-primary underline">View uploaded report</Link></div>}
                    </div>
                     <DialogFooter>
                        <Button variant="outline" onClick={onClose}>Close</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        )
    };

    return (
        <MainLayout>
             <AlertDialog open={!!supplyToDelete} onOpenChange={() => setSupplyToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This action cannot be undone. This will permanently delete the supply record
                            {supplyToDelete?.receivingDate ? ` from ${format(parseISO(supplyToDelete.receivingDate), 'PPP')}` : ''} and update the inventory stock levels.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            
             <ViewSupplyModal supply={supplyToView} onClose={() => setSupplyToView(null)} />

             <Dialog open={isModalOpen} onOpenChange={(isOpen) => { if (!isOpen) setSupplyToEdit(null); setIsModalOpen(isOpen);}}>
                <DialogContent className="max-w-4xl">
                    <DialogHeader>
                        <DialogTitle>{isEditMode ? 'Edit' : 'Add'} Paper Roll Supply</DialogTitle>
                        <DialogDescription>Enter the details for the new supply.</DialogDescription>
                    </DialogHeader>
                     <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 max-h-[70vh] overflow-y-auto pr-4">
                            <fieldset disabled={supplyToEdit?.isApproved}>
                                <Card>
                                    <CardHeader><CardTitle>Receiving Details</CardTitle></CardHeader>
                                    <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <FormField control={form.control} name="receivingDate" render={({ field }) => (<FormItem className="flex flex-col"><FormLabel>Receiving Date</FormLabel><Popover><PopoverTrigger asChild><FormControl><Button variant={"outline"} className={cn("pl-3 text-left font-normal",!field.value && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : (<span>Pick a date</span>)}</Button></FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent></Popover><FormMessage /></FormItem>)} />
                                        <FormField control={form.control} name="supplier" render={({ field }) => (<FormItem><FormLabel>Supplier Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        <FormField control={form.control} name="supplierInvoiceNumber" render={({ field }) => (<FormItem><FormLabel>Supplier Invoice No.</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        <FormField control={form.control} name="supplierInvoiceDate" render={({ field }) => (<FormItem className="flex flex-col"><FormLabel>Supplier Invoice Date</FormLabel><Popover><PopoverTrigger asChild><FormControl><Button variant={"outline"} className={cn("pl-3 text-left font-normal",!field.value && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : (<span>Pick a date</span>)}</Button></FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent></Popover><FormMessage /></FormItem>)} />
                                        <FormField control={form.control} name="transportName" render={({ field }) => (<FormItem><FormLabel>Transport Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        <FormField control={form.control} name="vehicleNumber" render={({ field }) => (<FormItem><FormLabel>Vehicle Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        <FormField control={form.control} name="arrivalDateTime" render={({ field }) => (<FormItem className="flex flex-col"><FormLabel>Arrival Date & Time</FormLabel><DateTimePicker date={field.value} setDate={field.onChange} /><FormMessage /></FormItem>)} />
                                        <FormField control={form.control} name="completedDateTime" render={({ field }) => (<FormItem className="flex flex-col"><FormLabel>Unloading Completed Date & Time</FormLabel><DateTimePicker date={field.value} setDate={field.onChange} /><FormMessage /></FormItem>)} />
                                    </CardContent>
                                </Card>

                                <Card>
                                    <CardHeader>
                                        <CardTitle>Paper Roll Details</CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        {fields.map((field, index) => {
                                            return (
                                                <div key={field.id} className="p-4 border rounded-lg space-y-4 relative">
                                                    <Button type="button" variant="ghost" size="icon" className="absolute top-1 right-1" onClick={() => remove(index)}>
                                                        <Trash2 className="h-4 w-4 text-destructive" />
                                                    </Button>
                                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                                        <FormField control={control} name={`items.${index}.designName`} render={({ field }) => (
                                                            <FormItem className="flex flex-col">
                                                                <FormLabel>Design Name</FormLabel>
                                                                <Popover open={openDesignPopovers[index]} onOpenChange={(isOpen) => setOpenDesignPopovers(prev => ({...prev, [index]: isOpen}))}>
                                                                    <PopoverTrigger asChild>
                                                                        <FormControl>
                                                                            <Button variant="outline" role="combobox" className={cn("justify-between", !field.value && "text-muted-foreground")}>
                                                                                {field.value || "Select design"}
                                                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                                            </Button>
                                                                        </FormControl>
                                                                    </PopoverTrigger>
                                                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                                        <Command>
                                                                            <CommandInput placeholder="Search design..." />
                                                                            <CommandList>
                                                                                <CommandEmpty>No design found.</CommandEmpty>
                                                                                <CommandGroup>
                                                                                    {productConfig?.designOptions.map(d => (
                                                                                        <CommandItem value={d.value} key={d.id} onSelect={() => { form.setValue(`items.${index}.designName`, d.value); setOpenDesignPopovers(prev => ({...prev, [index]: false})) }}>
                                                                                            {d.value}<Check className={cn("ml-auto h-4 w-4", d.value === field.value ? "opacity-100" : "opacity-0")} />
                                                                                        </CommandItem>
                                                                                    ))}
                                                                                </CommandGroup>
                                                                            </CommandList>
                                                                        </Command>
                                                                    </PopoverContent>
                                                                </Popover>
                                                                <FormMessage />
                                                            </FormItem>
                                                        )} />
                                                        <FormField control={control} name={`items.${index}.width`} render={({ field }) => (
                                                            <FormItem>
                                                                <FormLabel>Width (ft)</FormLabel>
                                                                <Select onValueChange={(value) => field.onChange(Number(value))} value={String(field.value ?? '')}>
                                                                    <FormControl><SelectTrigger><SelectValue placeholder="Select width" /></SelectTrigger></FormControl>
                                                                    <SelectContent>
                                                                        {widthOptions.map(w => <SelectItem key={w} value={String(w)}>{w} feet</SelectItem>)}
                                                                    </SelectContent>
                                                                </Select>
                                                                <FormMessage />
                                                            </FormItem>
                                                        )} />
                                                        <FormField control={control} name={`items.${index}.quantity`} render={({ field }) => (
                                                            <FormItem><FormLabel>Quantity (kgs)</FormLabel><FormControl><Input type="number" {...field} onChange={(e) => field.onChange(Number(e.target.value))} /></FormControl><FormMessage /></FormItem>
                                                        )} />
                                                    </div>
                                                </div>
                                            );
                                        })}
                                        <div className="flex justify-end pt-2">
                                            <Button type="button" size="sm" variant="ghost" onClick={() => append({ id: `new-${Date.now()}`, designName: '', width: undefined, quantity: undefined })}>
                                                <PlusCircle className="mr-2 h-4 w-4" /> Add Item
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>

                                <Card>
                                    <CardHeader><CardTitle>Notes & Report</CardTitle></CardHeader>
                                    <CardContent className="space-y-4">
                                        <FormField control={form.control} name="notes" render={({ field }) => (<FormItem><FormLabel>Notes (Optional)</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        <FormField control={form.control} name="reportFile" render={({ field: { onChange, value, ...rest } }) => (<FormItem><FormLabel><div className="flex items-center gap-2"><Upload className="h-4 w-4" /><span>Upload Report (PDF)</span></div></FormLabel><FormControl><Input type="file" accept=".pdf" onChange={(e) => onChange(e.target.files?.[0])} /></FormControl>{supplyToEdit?.reportUrl && <Link href={supplyToEdit.reportUrl} target="_blank" className="text-sm text-primary underline">View current report</Link>}<FormMessage /></FormItem>)} />
                                    </CardContent>
                                </Card>
                            </fieldset>
                             <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                                {!supplyToEdit?.isApproved && (
                                    <Button type="submit" disabled={isSubmitting}>
                                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                        Save Supply
                                    </Button>
                                )}
                            </DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Incoming Paper Roll Supply"
                        description="Manage all incoming paper roll supply entries."
                    />
                    <div className="flex gap-2">
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href="/inventory/incoming-stock">
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back to Inventory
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
                        <CardDescription>List of all past paper roll supplies.</CardDescription>
                    </CardHeader>
                    <CardContent>
                         {loading ? (
                            <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        ) : supplies.length === 0 ? (
                            <div className="text-center p-8 text-muted-foreground">No supply entries found.</div>
                        ) : (
                            <div className="space-y-4">
                                {supplies.map(supply => {
                                    const itemSummary = supply.items.map(i => `${i.designName} ${i.width}ft: ${i.quantity}kgs`).join(', ');
                                    return (
                                        <Card key={supply.id} className={cn("hover:border-primary/50 transition-colors", supply.isApproved && "bg-green-500/10 border-green-500/20")}>
                                            <CardContent className="p-4">
                                                <div className="flex justify-between items-start gap-4">
                                                    <div className="flex-1 space-y-1">
                                                         <p className="text-sm font-medium">
                                                            {supply.receivingDate ? format(parseISO(supply.receivingDate), 'PPP') : 'Invalid Date'}, {supply.supplier} 
                                                            <span className="text-muted-foreground"> ({supply.supplierInvoiceDate ? format(parseISO(supply.supplierInvoiceDate), 'PP') : 'N/A'} | {supply.supplierInvoiceNumber})</span>
                                                        </p>
                                                        <p className="text-xs text-muted-foreground">
                                                            {itemSummary}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center">
                                                        <Button variant="ghost" size="icon" onClick={() => setSupplyToView(supply)}>
                                                            <Eye className="h-4 w-4" />
                                                        </Button>
                                                        {!supply.isApproved && (
                                                            <>
                                                                <Button variant="ghost" size="icon" onClick={() => handleOpenModal(supply)}>
                                                                    <Pencil className="h-4 w-4" />
                                                                </Button>
                                                                <Button variant="ghost" size="icon" onClick={() => setSupplyToDelete(supply)}>
                                                                    <Trash2 className="h-4 w-4 text-destructive" />
                                                                </Button>
                                                            </>
                                                        )}
                                                         {isAdmin && !supply.isApproved && (
                                                            <Button variant="ghost" size="icon" onClick={() => handleApprove(supply.id)}>
                                                                <CheckCircle className="h-4 w-4 text-green-600"/>
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>
                                            </CardContent>
                                        </Card>
                                    )
                                })}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
