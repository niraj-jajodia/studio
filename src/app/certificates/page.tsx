

"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, CalendarIcon, Trash2, Download, FileIcon, Pencil, Filter, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { Certificate } from "@/lib/types";
import { getCertificates, uploadCertificate, deleteCertificate, updateCertificate } from "@/data/firebase-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { format, parseISO, isAfter, isBefore } from "date-fns";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DateRange } from "react-day-picker";

const certificateSchema = z.object({
    title: z.string().min(1, "Document title is required."),
    expiresAt: z.date().optional(),
    file: z.instanceof(File).optional(),
});

type CertificateFormValues = z.infer<typeof certificateSchema>;

export default function CertificatesPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const [certificates, setCertificates] = React.useState<Certificate[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [docToDelete, setDocToDelete] = React.useState<Certificate | null>(null);
    const [entryToEdit, setEntryToEdit] = React.useState<Certificate | null>(null);
    const [errorDetails, setErrorDetails] = React.useState<string | null>(null);

    // Filter states
    const [isFilterVisible, setIsFilterVisible] = React.useState(false);
    const [titleFilter, setTitleFilter] = React.useState("");
    const [dateRangeFilter, setDateRangeFilter] = React.useState<DateRange | undefined>(undefined);

    const isEditMode = !!entryToEdit;

    const form = useForm<CertificateFormValues>({
        resolver: zodResolver(certificateSchema),
        defaultValues: {
            title: '',
            expiresAt: undefined,
            file: undefined,
        }
    });

    const fetchCertificates = React.useCallback(async () => {
        setLoading(true);
        try {
            const data = await getCertificates();
            setCertificates(data);
        } catch (error) {
            toast({ title: "Error", description: "Failed to load certificates.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);
    
    React.useEffect(() => {
        fetchCertificates();
    }, [fetchCertificates]);
    
    const filteredCertificates = React.useMemo(() => {
        return certificates.filter(cert => {
            const titleMatch = titleFilter ? cert.title.toLowerCase().includes(titleFilter.toLowerCase()) : true;
            
            const dateMatch = dateRangeFilter?.from ? (() => {
                if (!cert.expiresAt) return false;
                const expiryDate = parseISO(cert.expiresAt);
                const from = dateRangeFilter.from;
                const to = dateRangeFilter.to;
                if(from && !to) {
                    return !isBefore(expiryDate, from);
                }
                if(from && to) {
                    return !isBefore(expiryDate, from) && !isAfter(expiryDate, to);
                }
                return true;
            })() : true;

            return titleMatch && dateMatch;
        });
    }, [certificates, titleFilter, dateRangeFilter]);

    const handleOpenModal = (cert: Certificate | null) => {
        if (cert) {
            setEntryToEdit(cert);
            form.reset({
                title: cert.title,
                expiresAt: cert.expiresAt ? parseISO(cert.expiresAt) : undefined,
                file: undefined,
            });
        } else {
            setEntryToEdit(null);
            form.reset({
                title: '',
                expiresAt: undefined,
                file: undefined,
            });
        }
        setIsModalOpen(true);
    };
    
    const handleResetFilters = () => {
        setTitleFilter("");
        setDateRangeFilter(undefined);
    }

    const onSubmit = async (data: CertificateFormValues) => {
        if (!data.file && !isEditMode) {
             toast({ title: "Error", description: "A file is required for new entries.", variant: "destructive" });
             return;
        }

        setIsSubmitting(true);
        try {
            if (isEditMode && entryToEdit) {
                await updateCertificate(entryToEdit, data.title, data.expiresAt, data.file);
                toast({ title: "Success", description: "Certificate updated." });
            } else {
                await uploadCertificate(data.file!, data.title, data.expiresAt);
                toast({ title: "Success", description: "Certificate uploaded." });
            }
            
            setIsModalOpen(false);
            setEntryToEdit(null);
            form.reset();
            fetchCertificates();
        } catch (error: any) {
            console.error("Failed to save certificate:", error);
            setErrorDetails(error.message || 'An unknown error occurred.');
        } finally {
            setIsSubmitting(false);
        }
    };
    
     const handleDelete = async () => {
        if (!docToDelete) return;
        try {
            await deleteCertificate(docToDelete);
            toast({ title: "Success", description: "Certificate deleted.", variant: "destructive"});
            fetchCertificates();
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Could not delete certificate.", variant: "destructive"});
        } finally {
            setDocToDelete(null);
        }
    };
    
    const modalTitle = isEditMode ? 'Edit Certificate' : 'Upload Certificate';
    const modalDescription = isEditMode ? 'Update the document details.' : 'Enter the document details and upload the file.';

    return (
        <MainLayout>
             <AlertDialog open={!!docToDelete} onOpenChange={() => setDocToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This action cannot be undone. This will permanently delete the document titled "{docToDelete?.title}".</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <Dialog open={!!errorDetails} onOpenChange={() => setErrorDetails(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                           <AlertTriangle className="text-destructive"/> Upload Failed
                        </DialogTitle>
                        <DialogDescription>
                           There was an error trying to save the certificate. Please see the details below.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-4 bg-muted text-destructive rounded-md text-sm">
                        {errorDetails}
                    </div>
                    <DialogFooter>
                        <Button onClick={() => setErrorDetails(null)}>Close</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            
             <Dialog open={isModalOpen} onOpenChange={(isOpen) => { if(!isOpen) setEntryToEdit(null); setIsModalOpen(isOpen);}}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{modalTitle}</DialogTitle>
                        <DialogDescription>{modalDescription}</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                            <FormField control={form.control} name="title" render={({ field }) => (<FormItem><FormLabel>Document Title</FormLabel><FormControl><Input placeholder="e.g. Factory License" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField
                                control={form.control}
                                name="expiresAt"
                                render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Expiration Date (Optional)</FormLabel>
                                        <Popover><PopoverTrigger asChild><FormControl><Button variant={"outline"} className={cn("pl-3 text-left font-normal", !field.value && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : <span>Pick a date</span>}</Button></FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start">
                                            <Calendar 
                                                mode="single" 
                                                selected={field.value} 
                                                onSelect={field.onChange} 
                                                captionLayout="dropdown"
                                                fromYear={new Date().getFullYear() - 10}
                                                toYear={new Date().getFullYear() + 30}
                                                initialFocus 
                                            />
                                        </PopoverContent></Popover>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="file"
                                render={({ field: { onChange } }) => (
                                    <FormItem>
                                        <FormLabel>Document File {entryToEdit?.title ? '(Optional: only if replacing)' : '*'}</FormLabel>
                                        <FormControl><Input type="file" accept="image/*,.pdf" onChange={(e) => onChange(e.target.files?.[0])} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                                <Button type="submit" disabled={isSubmitting}>
                                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    {isEditMode ? 'Update' : 'Upload'}
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Licenses and Certificates"
                        description="Manage all official documents and licenses."
                    />
                    <div className="flex gap-2">
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href="/">
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back to Home
                            </Link>
                        </Button>
                        <Button onClick={() => handleOpenModal(null)}>
                            <PlusCircle className="mr-2 h-4 w-4" />
                            Upload Document
                        </Button>
                    </div>
                </div>
                 <Card>
                    <CardHeader>
                        <div className="flex justify-between items-center">
                            <div>
                                <CardTitle>Uploaded Documents</CardTitle>
                                <CardDescription>List of all saved certificates and licenses.</CardDescription>
                            </div>
                            <Button variant="outline" size="icon" onClick={() => setIsFilterVisible(!isFilterVisible)}>
                                <Filter className="h-4 w-4" />
                            </Button>
                        </div>
                        {isFilterVisible && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-4">
                                <Input
                                    placeholder="Filter by title..."
                                    value={titleFilter}
                                    onChange={(e) => setTitleFilter(e.target.value)}
                                    className="lg:col-span-1"
                                />
                                 <Popover>
                                    <PopoverTrigger asChild>
                                    <Button
                                        id="date"
                                        variant={"outline"}
                                        className={cn(
                                        "w-full justify-start text-left font-normal lg:col-span-1",
                                        !dateRangeFilter && "text-muted-foreground"
                                        )}
                                    >
                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                        {dateRangeFilter?.from ? (
                                        dateRangeFilter.to ? (
                                            <>
                                            {format(dateRangeFilter.from, "LLL dd, y")} -{" "}
                                            {format(dateRangeFilter.to, "LLL dd, y")}
                                            </>
                                        ) : (
                                            format(dateRangeFilter.from, "LLL dd, y")
                                        )
                                        ) : (
                                        <span>Filter by expiry date</span>
                                        )}
                                    </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar
                                        initialFocus
                                        mode="range"
                                        defaultMonth={dateRangeFilter?.from}
                                        selected={dateRangeFilter}
                                        onSelect={setDateRangeFilter}
                                        numberOfMonths={2}
                                    />
                                    </PopoverContent>
                                </Popover>
                                <Button variant="ghost" onClick={handleResetFilters} className="lg:col-span-1">
                                    Reset Filters
                                </Button>
                            </div>
                        )}
                    </CardHeader>
                    <CardContent>
                         {loading ? (
                            <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        ) : filteredCertificates.length === 0 ? (
                            <div className="text-center p-8 text-muted-foreground">No documents found for the current filter.</div>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Title</TableHead>
                                        <TableHead>Uploaded On</TableHead>
                                        <TableHead>Expires On</TableHead>
                                        <TableHead className="w-[150px] text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredCertificates.map(doc => (
                                        <TableRow key={doc.id}>
                                            <TableCell className="font-medium py-2">
                                                <div className="flex items-center gap-2">
                                                    <FileIcon className="h-4 w-4 text-muted-foreground"/>
                                                    {doc.title}
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-2">{format(parseISO(doc.uploadedAt), 'PPP')}</TableCell>
                                            <TableCell className="py-2">{doc.expiresAt ? format(parseISO(doc.expiresAt), 'PPP') : 'N/A'}</TableCell>
                                            <TableCell className="text-right py-2">
                                                 <a href={doc.url} target="_blank" rel="noopener noreferrer">
                                                    <Button variant="ghost" size="icon">
                                                        <Download className="h-4 w-4" />
                                                    </Button>
                                                </a>
                                                <Button variant="ghost" size="icon" onClick={() => handleOpenModal(doc)}>
                                                    <Pencil className="h-4 w-4" />
                                                </Button>
                                                <Button variant="ghost" size="icon" onClick={() => setDocToDelete(doc)}>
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
    )
}
