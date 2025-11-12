
"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, Check, Upload, HardHat, CalendarIcon, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { ContractVendor, LoadingUnloadingJob } from "@/lib/types";
import { getContractVendors, addLoadingUnloadingJob, getLoadingUnloadingJobs, deleteLoadingUnloadingJob, updateLoadingUnloadingJob } from "@/data/contract-vendor-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { format } from "date-fns";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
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

const jobSchema = z.object({
    vendorId: z.string().min(1, "Vendor is required."),
    vendorName: z.string(),
    date: z.date({ required_error: "Job date is required."}),
    jobType: z.enum(["Loading", "Unloading", "Others"], { required_error: "Job type is required."}),
    description: z.string().optional(),
    totalWeight: z.coerce.number().min(0.01, "Weight must be greater than zero."),
    costPerMt: z.coerce.number().min(0.01, "Cost must be greater than zero."),
    totalCost: z.coerce.number(),
    advancePaid: z.coerce.number().optional().default(0),
    slipFile: z.instanceof(File).optional(),
}).refine(data => {
    if (data.jobType === 'Others') {
        return !!data.description && data.description.length > 0;
    }
    return true;
}, {
    message: "Description is required when job type is 'Others'.",
    path: ["description"],
});

type JobFormValues = z.infer<typeof jobSchema>;

export default function LoadingUnloadingJobPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const [vendors, setVendors] = React.useState<ContractVendor[]>([]);
    const [jobs, setJobs] = React.useState<LoadingUnloadingJob[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [jobToEdit, setJobToEdit] = React.useState<LoadingUnloadingJob | null>(null);
    const [isPopoverOpen, setIsPopoverOpen] = React.useState(false);
    const [isDatePickerOpen, setIsDatePickerOpen] = React.useState(false);
    const [jobToDelete, setJobToDelete] = React.useState<LoadingUnloadingJob | null>(null);

    const isEditMode = !!jobToEdit;

    const form = useForm<JobFormValues>({
        resolver: zodResolver(jobSchema),
        defaultValues: { 
            date: new Date(),
            vendorId: '',
            vendorName: '',
            jobType: undefined,
            description: '',
            totalWeight: undefined,
            costPerMt: undefined,
            totalCost: 0,
            advancePaid: 0,
            slipFile: undefined,
        }
    });

    const { watch, setValue, trigger, reset } = form;
    const watchedWeight = watch('totalWeight');
    const watchedCostPerMt = watch('costPerMt');
    const watchedJobType = watch('jobType');

    React.useEffect(() => {
        const total = (watchedWeight || 0) * (watchedCostPerMt || 0);
        setValue('totalCost', total);
    }, [watchedWeight, watchedCostPerMt, setValue]);
    
    React.useEffect(() => {
        if(watchedJobType === 'Others') {
            trigger('description');
        }
    }, [watchedJobType, trigger]);

    const fetchInitialData = React.useCallback(async () => {
        setLoading(true);
        try {
            const [allVendors, allJobs] = await Promise.all([
                getContractVendors(),
                getLoadingUnloadingJobs()
            ]);
            const relevantVendors = allVendors.filter(v => v.vendorType === 'Loading/Unloading');
            setVendors(relevantVendors);
            setJobs(allJobs);
        } catch (error) {
            toast({ title: "Error", description: "Failed to load data.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);
    
    React.useEffect(() => {
        fetchInitialData();
    }, [fetchInitialData]);

    const handleOpenModal = (job: LoadingUnloadingJob | null) => {
        if (job) {
            setJobToEdit(job);
            reset({
                ...job,
                date: new Date(job.date),
                slipFile: undefined,
            });
        } else {
            setJobToEdit(null);
            reset({ date: new Date(), vendorId: '', vendorName: '', jobType: undefined, description: '', totalWeight: undefined, costPerMt: undefined, totalCost: 0, advancePaid: 0, slipFile: undefined });
        }
        setIsModalOpen(true);
    };

    const onSubmit = async (data: JobFormValues) => {
        setIsSubmitting(true);
        try {
            if (isEditMode && jobToEdit) {
                 await updateLoadingUnloadingJob(jobToEdit.id, {
                    ...data,
                    date: format(data.date, "yyyy-MM-dd"),
                 });
                 toast({ title: "Success", description: "Job details updated." });
            } else {
                if (!data.slipFile) {
                    toast({ title: "Error", description: "Job slip is required for new entries.", variant: "destructive" });
                    setIsSubmitting(false);
                    return;
                }
                await addLoadingUnloadingJob({
                    ...data,
                    slipFile: data.slipFile,
                    date: format(data.date, "yyyy-MM-dd"),
                });
                toast({ title: "Success", description: "New job added." });
            }
            setIsModalOpen(false);
            setJobToEdit(null);
            fetchInitialData();
        } catch (error) {
            toast({ title: "Error", description: "Failed to save job details.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handleDelete = async () => {
        if (!jobToDelete) return;
        try {
            await deleteLoadingUnloadingJob(jobToDelete.id);
            toast({ title: "Success", description: "Job record deleted.", variant: "destructive"});
            fetchInitialData();
        } catch (error) {
            toast({ title: "Error", description: "Could not delete job.", variant: "destructive"});
        } finally {
            setJobToDelete(null);
        }
    };

    return (
        <MainLayout>
             <AlertDialog open={!!jobToDelete} onOpenChange={() => setJobToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This action cannot be undone. This will permanently delete the job record
                            {jobToDelete ? ` from ${format(new Date(jobToDelete.date), 'PPP')}` : ''}.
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
             <Dialog open={isModalOpen} onOpenChange={(isOpen) => { if (!isOpen) setJobToEdit(null); setIsModalOpen(isOpen);}}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{isEditMode ? 'Edit' : 'Add'} Loading/Unloading Job</DialogTitle>
                        <DialogDescription>Enter the details for the job.</DialogDescription>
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
                                        <FormLabel>Job Date</FormLabel>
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
                             <FormField control={form.control} name="jobType" render={({ field }) => (
                                <FormItem><FormLabel>Job Type</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select job type" /></SelectTrigger></FormControl>
                                <SelectContent>
                                    <SelectItem value="Loading">Loading</SelectItem>
                                    <SelectItem value="Unloading">Unloading</SelectItem>
                                    <SelectItem value="Others">Others</SelectItem>
                                </SelectContent></Select><FormMessage /></FormItem>
                             )}/>
                             {watchedJobType === 'Others' && (
                                <FormField control={form.control} name="description" render={({ field }) => (<FormItem><FormLabel>Description</FormLabel><FormControl><Textarea placeholder="Describe the job" {...field} /></FormControl><FormMessage /></FormItem>)} />
                             )}
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={form.control} name="totalWeight" render={({ field }) => (<FormItem><FormLabel>Total Weight (MT)</FormLabel><FormControl><Input type="number" placeholder="0.00" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="costPerMt" render={({ field }) => (<FormItem><FormLabel>Cost per MT (₹)</FormLabel><FormControl><Input type="number" placeholder="0.00" {...field} /></FormControl><FormMessage /></FormItem>)} />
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
                                    Save Job
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Loading/Unloading Jobs"
                        description="Manage all labor job entries."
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
                            Add Job
                        </Button>
                    </div>
                </div>
                 <Card>
                    <CardHeader>
                        <CardTitle>Job History</CardTitle>
                        <CardDescription>List of all past loading/unloading jobs.</CardDescription>
                    </CardHeader>
                    <CardContent>
                         {loading ? (
                            <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        ) : jobs.length === 0 ? (
                            <div className="flex flex-col items-center justify-center text-center gap-4 p-8 rounded-lg bg-muted/50 border border-dashed h-48">
                                <HardHat className="h-10 w-10 text-primary" />
                                <h3 className="font-bold">No Job Entries</h3>
                                <p className="text-sm text-muted-foreground">Click 'Add Job' to get started.</p>
                            </div>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Vendor</TableHead>
                                        <TableHead>Job Type</TableHead>
                                        <TableHead className="text-right">Weight (MT)</TableHead>
                                        <TableHead className="text-right">Total Cost</TableHead>
                                        <TableHead className="text-right">Pending Payment</TableHead>
                                        <TableHead className="w-24 text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {jobs.map(job => (
                                        <TableRow key={job.id}>
                                            <TableCell>{format(new Date(job.date), 'PPP')}</TableCell>
                                            <TableCell>{job.vendorName}</TableCell>
                                            <TableCell>{job.jobType}{job.jobType === 'Others' ? ` (${job.description})` : ''}</TableCell>
                                            <TableCell className="text-right">{job.totalWeight.toLocaleString('en-IN')}</TableCell>
                                            <TableCell className="text-right">₹{job.totalCost.toLocaleString('en-IN')}</TableCell>
                                            <TableCell className="text-right font-semibold">
                                                {job.pendingPayment > 0 ? `₹${job.pendingPayment.toLocaleString('en-IN')}` : <Badge>Paid</Badge>}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {job.paymentStatus === 'Pending' ? (
                                                <>
                                                    <Button variant="ghost" size="icon" onClick={() => handleOpenModal(job)}>
                                                        <Pencil className="h-4 w-4" />
                                                    </Button>
                                                    <Button variant="ghost" size="icon" onClick={() => setJobToDelete(job)}>
                                                        <Trash2 className="h-4 w-4 text-destructive" />
                                                    </Button>
                                                </>
                                                ) : job.paymentStatus === 'Paid' ? (
                                                    <Badge variant="outline">Paid</Badge>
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
