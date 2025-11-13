

"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, CalendarIcon, Pencil, Trash2, Upload, Eye, BadgeIndianRupee } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { GreenpanelInvoice, CreditNote } from "@/lib/types";
import { getGreenpanelInvoices, addGreenpanelInvoice, updateGreenpanelInvoice, deleteGreenpanelInvoice, addCreditNote, updateCreditNote, deleteCreditNote } from "@/data/inventory-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { format, parseISO } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";


const invoiceSchema = z.object({
    invoiceDate: z.date({ required_error: "Invoice date is required." }),
    invoiceNumber: z.string().min(1, "Invoice number is required."),
    documentNumber: z.string().min(1, "Document number is required."),
    invoiceAmount: z.coerce.number().min(0, "Invoice amount must be zero or greater."),
    netPayableAmount: z.coerce.number().min(0, "Net payable must be zero or greater."),
    reportFile: z.instanceof(File).optional(),
});

type InvoiceFormValues = z.infer<typeof invoiceSchema>;

const creditNoteSchema = z.object({
    cnDate: z.date({ required_error: "CN date is required."}),
    cnNumber: z.string().min(1, "CN number is required."),
    cnDocumentNumber: z.string().min(1, "CN Document number is required."),
    cnPercentage: z.coerce.number().min(0, "Percentage must be zero or greater."),
    cnAmount: z.coerce.number().min(0, "Amount must be zero or greater."),
});

type CreditNoteFormValues = z.infer<typeof creditNoteSchema>;

export default function GreenpanelInvoicesPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const [invoices, setInvoices] = React.useState<GreenpanelInvoice[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [isSubmitting, setIsSubmitting] = React.useState(false);

    // Invoice Modal State
    const [isInvoiceModalOpen, setIsInvoiceModalOpen] = React.useState(false);
    const [invoiceToEdit, setInvoiceToEdit] = React.useState<GreenpanelInvoice | null>(null);
    const [invoiceToDelete, setInvoiceToDelete] = React.useState<GreenpanelInvoice | null>(null);
    const isInvoiceEditMode = !!invoiceToEdit;

    // Credit Note Modal State
    const [isCnModalOpen, setIsCnModalOpen] = React.useState(false);
    const [cnToEdit, setCnToEdit] = React.useState<CreditNote | null>(null);
    const [cnToDelete, setCnToDelete] = React.useState<{invoiceId: string, cn: CreditNote} | null>(null);
    const [currentInvoiceIdForCn, setCurrentInvoiceIdForCn] = React.useState<string | null>(null);
    const isCnEditMode = !!cnToEdit;

    const invoiceForm = useForm<InvoiceFormValues>({
        resolver: zodResolver(invoiceSchema),
        defaultValues: { reportFile: undefined }
    });

     const cnForm = useForm<CreditNoteFormValues>({
        resolver: zodResolver(creditNoteSchema),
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

    const handleOpenInvoiceModal = (invoice: GreenpanelInvoice | null) => {
        if (invoice) {
            setInvoiceToEdit(invoice);
            invoiceForm.reset({
                invoiceDate: parseISO(invoice.invoiceDate),
                invoiceNumber: invoice.invoiceNumber,
                documentNumber: invoice.documentNumber,
                invoiceAmount: invoice.invoiceAmount,
                netPayableAmount: invoice.netPayableAmount,
                reportFile: undefined,
            });
        } else {
            setInvoiceToEdit(null);
            invoiceForm.reset({
                invoiceDate: new Date(),
                invoiceNumber: '',
                documentNumber: '',
                invoiceAmount: undefined,
                netPayableAmount: undefined,
                reportFile: undefined,
            });
        }
        setIsInvoiceModalOpen(true);
    };

    const handleOpenCnModal = (invoiceId: string, creditNote: CreditNote | null) => {
        setCurrentInvoiceIdForCn(invoiceId);
        if (creditNote) {
            setCnToEdit(creditNote);
            cnForm.reset({
                cnDate: parseISO(creditNote.cnDate),
                cnNumber: creditNote.cnNumber,
                cnDocumentNumber: creditNote.cnDocumentNumber,
                cnPercentage: creditNote.cnPercentage,
                cnAmount: creditNote.cnAmount,
            });
        } else {
            setCnToEdit(null);
            cnForm.reset({
                cnDate: new Date(),
                cnNumber: '',
                cnDocumentNumber: '',
                cnPercentage: undefined,
                cnAmount: undefined,
            });
        }
        setIsCnModalOpen(true);
    };

    const onInvoiceSubmit = async (data: InvoiceFormValues) => {
        setIsSubmitting(true);
        try {
            if (isInvoiceEditMode && invoiceToEdit) {
                await updateGreenpanelInvoice(invoiceToEdit.id, data);
                toast({ title: "Success", description: "Invoice updated." });
            } else {
                await addGreenpanelInvoice(data);
                toast({ title: "Success", description: "New invoice added." });
            }
            setIsInvoiceModalOpen(false);
            fetchInvoices();
        } catch (error: any) {
             toast({ title: "Error", description: error.message || "Failed to save invoice.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const onCnSubmit = async (data: CreditNoteFormValues) => {
        if(!currentInvoiceIdForCn) return;
        setIsSubmitting(true);
        try {
            if (isCnEditMode && cnToEdit) {
                await updateCreditNote(currentInvoiceIdForCn, cnToEdit.id, data);
                toast({ title: "Success", description: "Credit Note updated." });
            } else {
                await addCreditNote(currentInvoiceIdForCn, data);
                toast({ title: "Success", description: "New Credit Note added." });
            }
            setIsCnModalOpen(false);
            fetchInvoices();
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Failed to save credit note.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handleDeleteInvoice = async () => {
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
    
    const handleDeleteCreditNote = async () => {
        if (!cnToDelete) return;
        try {
            await deleteCreditNote(cnToDelete.invoiceId, cnToDelete.cn.id);
            toast({ title: "Deleted", description: "Credit note has been deleted.", variant: "destructive"});
            fetchInvoices();
        } catch(e: any) {
             toast({ title: "Error", description: e.message || "Could not delete credit note.", variant: "destructive"});
        } finally {
            setCnToDelete(null);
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
                    <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDeleteInvoice} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

             <AlertDialog open={!!cnToDelete} onOpenChange={() => setCnToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will permanently delete the credit note record {cnToDelete?.cn.cnNumber}.</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDeleteCreditNote} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            
            <Dialog open={isInvoiceModalOpen} onOpenChange={setIsInvoiceModalOpen}>
                <DialogContent>
                     <DialogHeader>
                        <DialogTitle>{isInvoiceEditMode ? 'Edit' : 'Add'} Greenpanel Invoice</DialogTitle>
                        <DialogDescription>Fill in the details for the invoice below.</DialogDescription>
                    </DialogHeader>
                     <Form {...invoiceForm}>
                        <form onSubmit={invoiceForm.handleSubmit(onInvoiceSubmit)} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField control={invoiceForm.control} name="invoiceDate" render={({ field }) => (<FormItem className="flex flex-col"><FormLabel>Invoice Date</FormLabel><Popover><PopoverTrigger asChild><FormControl><Button variant={"outline"} className={cn("pl-3 text-left font-normal",!field.value && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : (<span>Pick a date</span>)}</Button></FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent></Popover><FormMessage /></FormItem>)} />
                                <FormField control={invoiceForm.control} name="invoiceNumber" render={({ field }) => (<FormItem><FormLabel>Invoice Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={invoiceForm.control} name="documentNumber" render={({ field }) => (<FormItem><FormLabel>Document Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={invoiceForm.control} name="invoiceAmount" render={({ field }) => (<FormItem><FormLabel>Invoice Amount (₹)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={invoiceForm.control} name="netPayableAmount" render={({ field }) => (<FormItem><FormLabel>Net Payable Amount (₹)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            </div>
                             <FormField control={invoiceForm.control} name="reportFile" render={({ field: { onChange } }) => (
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
                                <Button type="button" variant="outline" onClick={() => setIsInvoiceModalOpen(false)}>Cancel</Button>
                                <Button type="submit" disabled={isSubmitting}>{isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {isInvoiceEditMode ? 'Save Changes' : 'Add Invoice'}</Button>
                            </DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

             <Dialog open={isCnModalOpen} onOpenChange={setIsCnModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{isCnEditMode ? 'Edit' : 'Add'} Credit Note</DialogTitle>
                        <DialogDescription>Fill in the credit note details.</DialogDescription>
                    </DialogHeader>
                    <Form {...cnForm}>
                        <form onSubmit={cnForm.handleSubmit(onCnSubmit)} className="space-y-4">
                             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField control={cnForm.control} name="cnDate" render={({ field }) => (<FormItem className="flex flex-col"><FormLabel>CN Date</FormLabel><Popover><PopoverTrigger asChild><FormControl><Button variant={"outline"} className={cn("pl-3 text-left font-normal",!field.value && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : (<span>Pick a date</span>)}</Button></FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent></Popover><FormMessage /></FormItem>)} />
                                <FormField control={cnForm.control} name="cnNumber" render={({ field }) => (<FormItem><FormLabel>CN Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={cnForm.control} name="cnDocumentNumber" render={({ field }) => (<FormItem><FormLabel>CN Document Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={cnForm.control} name="cnPercentage" render={({ field }) => (<FormItem><FormLabel>CN Percentage (%)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={cnForm.control} name="cnAmount" render={({ field }) => (<FormItem><FormLabel>CN Amount (₹)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            </div>
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setIsCnModalOpen(false)}>Cancel</Button>
                                <Button type="submit" disabled={isSubmitting}>{isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {isCnEditMode ? 'Save Changes' : 'Add Credit Note'}</Button>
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
                         <Button onClick={() => handleOpenInvoiceModal(null)}>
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
                           <Accordion type="multiple" className="w-full space-y-2">
                                {invoices.map((invoice) => {
                                    const creditNotes = invoice.creditNotes ? Object.values(invoice.creditNotes) : [];
                                    return (
                                        <AccordionItem value={invoice.id} key={invoice.id} className="border rounded-md px-4">
                                            <AccordionTrigger className="hover:no-underline">
                                                <div className="flex justify-between items-center w-full">
                                                    <div className="flex items-center gap-2 flex-1">
                                                        <span className="font-semibold text-primary">{format(parseISO(invoice.invoiceDate), 'PPP')}</span>
                                                        <span className="text-sm text-muted-foreground">{invoice.invoiceNumber}</span>
                                                    </div>
                                                    <div className="flex items-center gap-4 pr-4">
                                                        <span className="font-bold text-sm">₹{invoice.invoiceAmount.toLocaleString('en-IN')}</span>
                                                        <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); handleOpenInvoiceModal(invoice);}}><Pencil className="h-4 w-4" /></Button>
                                                        <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); setInvoiceToDelete(invoice);}}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                                    </div>
                                                </div>
                                            </AccordionTrigger>
                                            <AccordionContent className="pt-4 space-y-4">
                                                 <div className="flex justify-between items-center">
                                                    <h4 className="font-semibold">Credit Notes</h4>
                                                    <Button size="sm" onClick={() => handleOpenCnModal(invoice.id, null)}>
                                                        <PlusCircle className="mr-2 h-4 w-4"/>Add Credit Note
                                                    </Button>
                                                 </div>
                                                 {creditNotes.length > 0 ? (
                                                    <Table>
                                                        <TableHeader>
                                                            <TableRow>
                                                                <TableHead>CN Date</TableHead>
                                                                <TableHead>CN Number</TableHead>
                                                                <TableHead>Doc Number</TableHead>
                                                                <TableHead>Percentage</TableHead>
                                                                <TableHead className="text-right">Amount</TableHead>
                                                                <TableHead className="text-right">Actions</TableHead>
                                                            </TableRow>
                                                        </TableHeader>
                                                        <TableBody>
                                                            {creditNotes.map(cn => (
                                                                <TableRow key={cn.id}>
                                                                    <TableCell>{format(parseISO(cn.cnDate), 'PPP')}</TableCell>
                                                                    <TableCell>{cn.cnNumber}</TableCell>
                                                                    <TableCell>{cn.cnDocumentNumber}</TableCell>
                                                                    <TableCell>{cn.cnPercentage}%</TableCell>
                                                                    <TableCell className="text-right">₹{cn.cnAmount.toLocaleString('en-IN')}</TableCell>
                                                                    <TableCell className="text-right">
                                                                        <Button variant="ghost" size="icon" onClick={() => handleOpenCnModal(invoice.id, cn)}><Pencil className="h-4 w-4" /></Button>
                                                                        <Button variant="ghost" size="icon" onClick={() => setCnToDelete({ invoiceId: invoice.id, cn })}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                                                    </TableCell>
                                                                </TableRow>
                                                            ))}
                                                        </TableBody>
                                                    </Table>
                                                 ) : (
                                                    <div className="text-center p-4 text-muted-foreground">No credit notes for this invoice.</div>
                                                 )}
                                            </AccordionContent>
                                        </AccordionItem>
                                    );
                                })}
                           </Accordion>
                        )}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}

