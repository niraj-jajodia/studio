
"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, CalendarIcon, Pencil, Trash2, Upload, Eye } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { GreenpanelInvoice } from "@/lib/types";
import { getGreenpanelInvoices, addGreenpanelInvoice, updateGreenpanelInvoice, deleteGreenpanelInvoice } from "@/data/inventory-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format, parseISO } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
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

const invoiceSchema = z.object({
    invoiceDate: z.date({ required_error: "Invoice date is required." }),
    invoiceNumber: z.string().min(1, "Invoice number is required."),
    documentNumber: z.string().min(1, "Document number is required."),
    invoiceAmount: z.coerce.number().min(0, "Invoice amount must be zero or greater."),
    netPayableAmount: z.coerce.number().min(0, "Net payable must be zero or greater."),
    reportFile: z.instanceof(File).optional(),
});

type InvoiceFormValues = z.infer<typeof invoiceSchema>;

export default function GreenpanelInvoicesPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const [invoices, setInvoices] = React.useState<GreenpanelInvoice[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [invoiceToEdit, setInvoiceToEdit] = React.useState<GreenpanelInvoice | null>(null);
    const [invoiceToDelete, setInvoiceToDelete] = React.useState<GreenpanelInvoice | null>(null);
    
    const isEditMode = !!invoiceToEdit;

    const form = useForm<InvoiceFormValues>({
        resolver: zodResolver(invoiceSchema),
        defaultValues: {
            reportFile: undefined,
        }
    });

    const fetchInvoices = React.useCallback(async () => {
        setLoading(true);
        try {
            const data = await getGreenpanelInvoices();
            setInvoices(data);
        } catch (error) {
            toast({ title: "Error", description: "Failed to load Greenpanel invoices.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        fetchInvoices();
    }, [fetchInvoices]);

    const handleOpenModal = (invoice: GreenpanelInvoice | null) => {
        if (invoice) {
            setInvoiceToEdit(invoice);
            form.reset({
                invoiceDate: parseISO(invoice.invoiceDate),
                invoiceNumber: invoice.invoiceNumber,
                documentNumber: invoice.documentNumber,
                invoiceAmount: invoice.invoiceAmount,
                netPayableAmount: invoice.netPayableAmount,
                reportFile: undefined,
            });
        } else {
            setInvoiceToEdit(null);
            form.reset({
                invoiceDate: new Date(),
                invoiceNumber: '',
                documentNumber: '',
                invoiceAmount: undefined,
                netPayableAmount: undefined,
                reportFile: undefined,
            });
        }
        setIsModalOpen(true);
    };

    const onSubmit = async (data: InvoiceFormValues) => {
        setIsSubmitting(true);
        try {
            if (isEditMode && invoiceToEdit) {
                await updateGreenpanelInvoice(invoiceToEdit.id, data);
                toast({ title: "Success", description: "Invoice updated." });
            } else {
                await addGreenpanelInvoice(data);
                toast({ title: "Success", description: "New invoice added." });
            }
            setIsModalOpen(false);
            fetchInvoices();
        } catch (error: any) {
             toast({ title: "Error", description: error.message || "Failed to save invoice.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handleDelete = async () => {
        if (!invoiceToDelete) return;
        try {
            await deleteGreenpanelInvoice(invoiceToDelete.id);
            toast({ title: "Deleted", description: "Invoice record has been deleted.", variant: "destructive" });
            fetchInvoices();
        } catch (error: any) {
             toast({ title: "Error", description: error.message || "Could not delete invoice.", variant: "destructive" });
        } finally {
            setInvoiceToDelete(null);
        }
    }

    return (
        <MainLayout>
             <AlertDialog open={!!invoiceToDelete} onOpenChange={() => setInvoiceToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>This will permanently delete the invoice record for {invoiceToDelete?.invoiceNumber}. This action cannot be undone.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            
            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent>
                     <DialogHeader>
                        <DialogTitle>{isEditMode ? 'Edit' : 'Add'} Greenpanel Invoice</DialogTitle>
                        <DialogDescription>Fill in the details for the invoice below.</DialogDescription>
                    </DialogHeader>
                     <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField control={form.control} name="invoiceDate" render={({ field }) => (<FormItem className="flex flex-col"><FormLabel>Invoice Date</FormLabel><Popover><PopoverTrigger asChild><FormControl><Button variant={"outline"} className={cn("pl-3 text-left font-normal",!field.value && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : (<span>Pick a date</span>)}</Button></FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent></Popover><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="invoiceNumber" render={({ field }) => (<FormItem><FormLabel>Invoice Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="documentNumber" render={({ field }) => (<FormItem><FormLabel>Document Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="invoiceAmount" render={({ field }) => (<FormItem><FormLabel>Invoice Amount (₹)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="netPayableAmount" render={({ field }) => (<FormItem><FormLabel>Net Payable Amount (₹)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            </div>
                             <FormField control={form.control} name="reportFile" render={({ field: { onChange } }) => (
                                <FormItem>
                                    <FormLabel><div className="flex items-center gap-2"><Upload className="h-4 w-4" /><span>Upload Invoice Document (Optional)</span></div></FormLabel>
                                    <FormControl><Input type="file" accept="image/*,.pdf" onChange={(e) => onChange(e.target.files?.[0])} /></FormControl>
                                    <FormMessage />
                                    {invoiceToEdit?.reportUrl && (
                                        <div className="mt-2 text-sm">
                                            <a href={invoiceToEdit.reportUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                                                View current document
                                            </a>
                                        </div>
                                    )}
                                </FormItem>
                            )} />
                             <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                                <Button type="submit" disabled={isSubmitting}>{isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {isEditMode ? 'Save Changes' : 'Add Invoice'}</Button>
                            </DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Greenpanel Invoices"
                        description="List of all recorded invoices from Greenpanel."
                    />
                     <div className="flex gap-2">
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href="/accounts/dashboard">
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back to Accounts
                            </Link>
                        </Button>
                         <Button onClick={() => handleOpenModal(null)}>
                            <PlusCircle className="mr-2 h-4 w-4" />
                            Add Invoice
                        </Button>
                    </div>
                </div>
                <Card>
                    <CardHeader>
                        <CardTitle>Invoice History</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {loading ? (
                            <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        ) : invoices.length === 0 ? (
                            <div className="text-center p-8 text-muted-foreground">No Greenpanel invoices found.</div>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Invoice Date</TableHead>
                                        <TableHead>Invoice Number</TableHead>
                                        <TableHead>Document Number</TableHead>
                                        <TableHead className="text-right">Invoice Amount</TableHead>
                                        <TableHead className="text-right">Net Payable Amount</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {invoices.map((invoice) => (
                                        <TableRow key={invoice.id}>
                                            <TableCell>{format(parseISO(invoice.invoiceDate), 'PPP')}</TableCell>
                                            <TableCell className="font-medium">{invoice.invoiceNumber}</TableCell>
                                            <TableCell>{invoice.documentNumber}</TableCell>
                                            <TableCell className="text-right">₹{invoice.invoiceAmount.toLocaleString('en-IN')}</TableCell>
                                            <TableCell className="text-right font-semibold">₹{invoice.netPayableAmount.toLocaleString('en-IN')}</TableCell>
                                            <TableCell className="text-right">
                                                {invoice.reportUrl && (
                                                    <Button asChild variant="ghost" size="icon">
                                                        <a href={invoice.reportUrl} target="_blank" rel="noopener noreferrer">
                                                            <Eye className="h-4 w-4" />
                                                        </a>
                                                    </Button>
                                                )}
                                                <Button variant="ghost" size="icon" onClick={() => handleOpenModal(invoice)}>
                                                    <Pencil className="h-4 w-4" />
                                                </Button>
                                                <Button variant="ghost" size="icon" onClick={() => setInvoiceToDelete(invoice)}>
                                                    <Trash2 className="h-4 w-4 text-destructive" />
                                                </Button>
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
    );
}
