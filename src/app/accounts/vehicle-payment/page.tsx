

"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Loader2, ArrowLeft, ChevronsUpDown, Info, CheckCircle, IndianRupee, FileText, PlusCircle, CalendarIcon, ChevronDown, AlertCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Vehicle, PendingPayment, DispatchPlan } from "@/lib/types";
import { getVehicles, updatePendingPaymentStatus, batchUpdatePendingPaymentStatus, addVehiclePaymentRequest } from "@/data/vehicle-data";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { cn } from "@/lib/utils";
import { getDispatchPlanById } from "@/data/dispatch-data";
import { format } from "date-fns";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { Check } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

const statusColors: Record<PendingPayment['status'], string> = {
    'Pending': "border-yellow-500 text-yellow-500",
    'Approved': "border-blue-500 text-blue-500",
    'Paid': "border-green-500 text-green-500",
};

const requestPaymentSchema = z.object({
    date: z.date({ required_error: "A date is required." }),
    vehicleNumber: z.string().min(1, "Vehicle number is required"),
    vehicleId: z.string().optional(),
    vehicleType: z.enum(["Truck", "DI"]).optional(),
    ownerType: z.enum(["Transport", "Individual"]).optional(),
    ownerName: z.string().optional(),
    ownerContactNumber: z.string().optional(),
    ownerBankDetails: z.object({
        accountHolderName: z.string().optional(),
        bankName: z.string().optional(),
        ifscCode: z.string().optional(),
        accountNumber: z.string().optional(),
    }).optional(),
    totalFare: z.coerce.number().min(0, "Total fare must be a positive number."),
    advancePaid: z.coerce.number().min(0, "Advance must be a positive number.").optional(),
    notes: z.string().optional(),
}).superRefine((data, ctx) => {
    // If it's a new vehicle (no vehicleId), then vehicleType, ownerType, and ownerName are required.
    if (!data.vehicleId) {
        if (!data.vehicleType) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "Vehicle type is required.",
                path: ["vehicleType"],
            });
        }
        if (!data.ownerType) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "Owner type is required.",
                path: ["ownerType"],
            });
        }
        if (!data.ownerName) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "Owner/Transport name is required.",
                path: ["ownerName"],
            });
        }
    }
    // Refine for advancePaid <= totalFare
    if (data.totalFare && (data.advancePaid || 0) > data.totalFare) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Advance paid cannot be more than the total fare.",
            path: ["advancePaid"],
        });
    }
});


type PaymentRequestFormValues = z.infer<typeof requestPaymentSchema>;


export default function VehiclePaymentPage() {
    const { setIsNavigating, userDetails } = useAuth();
    const [vehicles, setVehicles] = React.useState<Vehicle[]>([]);
    const [allVehicles, setAllVehicles] = React.useState<Vehicle[]>([]);
    const [loading, setLoading] = React.useState(true);
    const { toast } = useToast();
    const [selectedVehicle, setSelectedVehicle] = React.useState<Vehicle | null>(null);
    const [selectedDispatch, setSelectedDispatch] = React.useState<DispatchPlan | null>(null);
    const [selectedPayments, setSelectedPayments] = React.useState<Record<string, boolean>>({});
    const [isRequestModalOpen, setIsRequestModalOpen] = React.useState(false);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isVehiclePopoverOpen, setIsVehiclePopoverOpen] = React.useState(false);
    const [isDetailsExpanded, setIsDetailsExpanded] = React.useState(false);
    
    const isAdmin = userDetails?.role === 'Admin';
    
    const form = useForm<PaymentRequestFormValues>({
        resolver: zodResolver(requestPaymentSchema),
        defaultValues: {
            date: new Date(),
            totalFare: undefined,
            advancePaid: undefined,
            notes: "",
        }
    });

    const { formState: { errors } } = form;

    const isNewVehicle = !form.watch("vehicleId");
    
    const vehicleDetailsHasError =
        isNewVehicle &&
        !isDetailsExpanded &&
        (!!errors.vehicleNumber || !!errors.vehicleType || !!errors.ownerType || !!errors.ownerName);

    const fetchVehicleData = React.useCallback(async () => {
        setLoading(true);
        try {
            const fetchedVehicles = await getVehicles();
            setAllVehicles(fetchedVehicles);
            const vehiclesWithPending = fetchedVehicles.filter(v => v.pendingPayments && Object.values(v.pendingPayments).some(p => p.status !== 'Paid'));
            setVehicles(vehiclesWithPending);
        } catch (error) {
            toast({
                title: "Error fetching vehicles",
                description: "Could not load the vehicle list. Please try again.",
                variant: "destructive"
            });
        } finally {
            setLoading(false);
        }
    }, [toast]);


    React.useEffect(() => {
        fetchVehicleData();
    }, [fetchVehicleData]);

    const handleDispatchIdClick = async (dispatchId: string) => {
        const vehicleForDispatch = vehicles.find(v => v.pendingPayments && v.pendingPayments[dispatchId]);
        if (!vehicleForDispatch) return;

        const payment = Object.values(vehicleForDispatch.pendingPayments!).find(p => p.id === dispatchId);
        if(!payment || !payment.dispatchDate) {
             toast({ title: "Error", description: "Dispatch date not found for this payment.", variant: "destructive"});
            return;
        }

        const plan = await getDispatchPlanById(payment.dispatchDate, dispatchId);
        if (plan) {
            setSelectedDispatch(plan);
        } else {
             toast({ title: "Error", description: "Could not fetch dispatch details.", variant: "destructive"});
        }
    };
    
    const handleStatusUpdate = async (vehicle: Vehicle, dispatchId: string, status: 'Approved' | 'Paid') => {
        try {
            await updatePendingPaymentStatus(vehicle.vehicleNumber, dispatchId, status);
            toast({ title: "Success", description: `Payment status updated to ${status}.` });
            fetchVehicleData();
        } catch (error) {
            toast({ title: "Error", description: "Failed to update payment status.", variant: "destructive" });
        }
    };

    const handleBulkDisburse = async (vehicle: Vehicle) => {
        const paymentsToUpdate = Object.keys(selectedPayments).filter(id => selectedPayments[id]);
        if (paymentsToUpdate.length === 0) {
            toast({ title: "No payments selected", description: "Please select approved payments to disburse.", variant: "destructive" });
            return;
        }
        
        try {
            await batchUpdatePendingPaymentStatus(vehicle.vehicleNumber, paymentsToUpdate, 'Paid');
            toast({ title: "Success", description: `${paymentsToUpdate.length} payment(s) marked as Paid.` });
            setSelectedPayments({});
            fetchVehicleData();
        } catch (error) {
             toast({ title: "Error", description: "Failed to disburse selected payments.", variant: "destructive" });
        }
    };
    
    const handleVehicleSelect = (vehicle: Vehicle | null) => {
        if (vehicle) {
            form.setValue("vehicleNumber", vehicle.vehicleNumber);
            form.setValue("vehicleId", vehicle.vehicleNumber);
            form.setValue("vehicleType", vehicle.vehicleType);
            form.setValue("ownerType", vehicle.ownerType);
            form.setValue("ownerName", vehicle.ownerName);
            form.setValue("ownerContactNumber", vehicle.ownerContactNumber || '');
            form.setValue("ownerBankDetails", {
                accountHolderName: vehicle.ownerBankDetails?.accountHolderName || '',
                bankName: vehicle.ownerBankDetails?.bankName || '',
                ifscCode: vehicle.ownerBankDetails?.ifscCode || '',
                accountNumber: vehicle.ownerBankDetails?.accountNumber || '',
            });
            form.trigger(); // Manually trigger validation
            setIsDetailsExpanded(false);
        } else { // This is for creating a new vehicle
             form.reset({
                ...form.getValues(),
                vehicleId: undefined,
                vehicleType: undefined,
                ownerType: undefined,
                ownerName: '',
                ownerContactNumber: '',
                ownerBankDetails: { accountHolderName: '', bankName: '', ifscCode: '', accountNumber: '' },
            });
            setIsDetailsExpanded(true);
        }
        setIsVehiclePopoverOpen(false);
    };

    const handleSearchChange = (search: string) => {
        form.setValue("vehicleNumber", search, { shouldValidate: true });
        if(form.getValues("vehicleId")) {
            form.setValue("vehicleId", undefined); // Clear vehicleId when typing
            form.trigger(); // Retrigger validation for the change
        }
        setIsDetailsExpanded(true); // Always expand when user is typing
    };
    
    const onSubmitRequest = async (data: PaymentRequestFormValues) => {
        setIsSubmitting(true);
        try {
            await addVehiclePaymentRequest(data as VehiclePaymentRequest);
            toast({ title: "Success", description: "Payment request submitted and pending payment created."});
            setIsRequestModalOpen(false);
            form.reset({ date: new Date(), totalFare: undefined, advancePaid: undefined, notes: "", vehicleNumber: "" });
            fetchVehicleData();
        } catch(error: any) {
            toast({ title: "Error", description: error.message || "Failed to submit request.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    }

    if (loading) {
        return (
            <MainLayout>
                <div className="flex items-center justify-center p-8 h-full">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            </MainLayout>
        );
    }
    
    return (
        <MainLayout>
             {selectedVehicle && (
                <Dialog open={!!selectedVehicle} onOpenChange={() => setSelectedVehicle(null)}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>{selectedVehicle.vehicleNumber}</DialogTitle>
                            <DialogDescription>{selectedVehicle.ownerName} ({selectedVehicle.ownerType})</DialogDescription>
                        </DialogHeader>
                        <div className="text-sm">
                            <p><strong>Contact:</strong> {selectedVehicle.ownerContactNumber || 'N/A'}</p>
                            <p><strong>Vehicle Type:</strong> {selectedVehicle.vehicleType}</p>
                            <h4 className="font-semibold mt-4 mb-2">Bank Details</h4>
                            <p><strong>A/C Holder:</strong> {selectedVehicle.ownerBankDetails?.accountHolderName || 'N/A'}</p>
                            <p><strong>Bank:</strong> {selectedVehicle.ownerBankDetails?.bankName || 'N/A'}</p>
                            <p><strong>A/C No:</strong> {selectedVehicle.ownerBankDetails?.accountNumber || 'N/A'}</p>
                            <p><strong>IFSC:</strong> {selectedVehicle.ownerBankDetails?.ifscCode || 'N/A'}</p>
                        </div>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setSelectedVehicle(null)}>Close</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
            {selectedDispatch && (
                <Dialog open={!!selectedDispatch} onOpenChange={() => setSelectedDispatch(null)}>
                    <DialogContent className="max-w-2xl">
                         <DialogHeader>
                            <DialogTitle>Dispatch Plan #{selectedDispatch.id.substring(0,6)}...</DialogTitle>
                            <DialogDescription>Details for dispatch on {format(new Date(selectedDispatch.dispatchDate), 'PPP')}</DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-4">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-sm">Invoice Number(s):</span>
                                {selectedDispatch.invoiceNumbers && selectedDispatch.invoiceNumbers.length > 0 ? (
                                    selectedDispatch.invoiceNumbers.map((num, i) => <Badge key={i} variant="secondary">{num}</Badge>)
                                ) : <Badge variant="destructive">N/A</Badge>}
                            </div>
                             <div className="space-y-2 text-sm">
                                 <h4 className="font-semibold">Loading Slips & Invoices</h4>
                                {selectedDispatch.loadingSlips?.map(s => <div key={s.name}><a href={s.url} className="text-primary underline" target="_blank" rel="noopener noreferrer">{s.name}</a></div>)}
                                {selectedDispatch.invoices?.map(i => <div key={i.name}><a href={i.url} className="text-primary underline" target="_blank" rel="noopener noreferrer">{i.name}</a></div>)}
                             </div>
                            <Table>
                                <TableHeader><TableRow><TableHead>Customer</TableHead><TableHead>Item</TableHead><TableHead className="text-right">Qty</TableHead></TableRow></TableHeader>
                                <TableBody>
                                    {selectedDispatch.items.map(item => (
                                        <TableRow key={item.item.id}>
                                            <TableCell>{item.customerName}</TableCell>
                                            <TableCell>{item.item.boardType} {item.item.thickness}mm {item.item.size}ft</TableCell>
                                            <TableCell className="text-right">{item.item.quantity.toLocaleString('en-IN')}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                         <DialogFooter>
                            <Button variant="outline" onClick={() => setSelectedDispatch(null)}>Close</Button>
                         </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
            
            <Dialog open={isRequestModalOpen} onOpenChange={setIsRequestModalOpen}>
                 <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Request New Vehicle Payment</DialogTitle>
                        <DialogDescription>Create a payment request not associated with a dispatch plan.</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmitRequest)} className="space-y-4 max-h-[80vh] overflow-y-auto pr-4">
                            <Card>
                                <CardHeader><CardTitle>Payment Details</CardTitle></CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <FormField control={form.control} name="date" render={({ field }) => (<FormItem className="flex flex-col"><FormLabel>Dispatch Date</FormLabel><Popover><PopoverTrigger asChild><FormControl><Button variant={"outline"} className={cn("pl-3 text-left font-normal",!field.value && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : (<span>Pick a date</span>)}</Button></FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" selected={field.value} onSelect={field.onChange} /></PopoverContent></Popover><FormMessage /></FormItem>)} />
                                    <FormField control={form.control} name="vehicleNumber" render={({ field }) => (<FormItem className="flex flex-col"><FormLabel>Vehicle Number</FormLabel><Popover open={isVehiclePopoverOpen} onOpenChange={setIsVehiclePopoverOpen}><PopoverTrigger asChild><FormControl><Button variant="outline" role="combobox" className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>{field.value || "Select or type vehicle..."}<ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></FormControl></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command><CommandInput placeholder="Search vehicle..." onValueChange={handleSearchChange} value={field.value || ''}/><CommandList><CommandEmpty onSelect={() => handleVehicleSelect(null)}><div className="p-2 text-sm cursor-pointer hover:bg-accent">No vehicle found. Click to add "{field.value}".</div></CommandEmpty><CommandGroup>{allVehicles.map((vehicle) => (<CommandItem value={vehicle.vehicleNumber} key={vehicle.vehicleNumber} onSelect={() => handleVehicleSelect(vehicle)}><Check className={cn("mr-2 h-4 w-4", vehicle.vehicleNumber === field.value ? "opacity-100" : "opacity-0")} />{vehicle.vehicleNumber}</CommandItem>))}</CommandGroup></CommandList></Command></PopoverContent></Popover><FormMessage /></FormItem>)} />
                                    </div>
                                     <div className="grid grid-cols-2 gap-4">
                                        <FormField control={form.control} name="totalFare" render={({ field }) => (<FormItem><FormLabel>Total Fare (₹)</FormLabel><FormControl><Input type="number" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        <FormField control={form.control} name="advancePaid" render={({ field }) => (<FormItem><FormLabel>Advance Paid (₹)</FormLabel><FormControl><Input type="number" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                    </div>
                                    <FormField control={form.control} name="notes" render={({ field }) => (<FormItem><FormLabel>Notes</FormLabel><FormControl><Textarea placeholder="Add any relevant notes..." {...field} /></FormControl><FormMessage /></FormItem>)} />
                                </CardContent>
                            </Card>

                            <Collapsible open={isDetailsExpanded} onOpenChange={setIsDetailsExpanded}>
                                <Card>
                                     <CollapsibleTrigger asChild>
                                        <CardHeader className="flex flex-row items-center justify-between cursor-pointer">
                                            <div className="flex items-center gap-2">
                                                <CardTitle className={cn(vehicleDetailsHasError && "text-destructive")}>
                                                    Vehicle & Owner Details
                                                </CardTitle>
                                                {vehicleDetailsHasError && (
                                                    <span className="text-xs text-destructive flex items-center gap-1">
                                                        <AlertCircle className="h-4 w-4"/> Please provide details
                                                    </span>
                                                )}
                                                {isNewVehicle && !vehicleDetailsHasError && (
                                                    <span className="text-xs text-blue-600 flex items-center gap-1">
                                                        <AlertCircle className="h-4 w-4"/> New vehicle - please fill out details.
                                                    </span>
                                                )}
                                            </div>
                                            <Button variant="ghost" size="sm" className="w-9 p-0">
                                                <ChevronDown className="h-4 w-4 transition-transform duration-200 data-[state=open]:rotate-180" />
                                                <span className="sr-only">Toggle</span>
                                            </Button>
                                        </CardHeader>
                                    </CollapsibleTrigger>
                                    <CollapsibleContent>
                                        <CardContent className="space-y-6 pt-4">
                                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6">
                                                <FormField control={form.control} name="vehicleType" render={({ field }) => (<FormItem className="space-y-3"><FormLabel>Vehicle Type</FormLabel><FormControl><RadioGroup onValueChange={field.onChange} value={field.value} className="flex space-x-4"><FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="Truck" /></FormControl><FormLabel className="font-normal">Truck</FormLabel></FormItem><FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="DI" /></FormControl><FormLabel className="font-normal">DI</FormLabel></FormItem></RadioGroup></FormControl><FormMessage /></FormItem>)} />
                                                <FormField control={form.control} name="ownerType" render={({ field }) => (<FormItem className="space-y-3"><FormLabel>Owner Type</FormLabel><FormControl><RadioGroup onValueChange={field.onChange} value={field.value} className="flex space-x-4"><FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="Transport" /></FormControl><FormLabel className="font-normal">Transport</FormLabel></FormItem><FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="Individual" /></FormControl><FormLabel className="font-normal">Individual</FormLabel></FormItem></RadioGroup></FormControl><FormMessage /></FormItem>)} />
                                                <FormField control={form.control} name="ownerName" render={({ field }) => (<FormItem><FormLabel>Owner/Transport Name</FormLabel><FormControl><Input {...field} value={field.value || ''} /></FormControl><FormMessage /></FormItem>)} />
                                                <FormField control={form.control} name="ownerContactNumber" render={({ field }) => (<FormItem><FormLabel>Contact Number</FormLabel><FormControl><Input {...field} value={field.value || ''} /></FormControl><FormMessage /></FormItem>)} />
                                            </div>
                                             <div className="pt-4 border-t">
                                                <h4 className="text-sm font-medium mb-4">Owner/Transport Bank Details</h4>
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                    <FormField control={form.control} name="ownerBankDetails.accountHolderName" render={({ field }) => (<FormItem><FormLabel>Name as per Bank</FormLabel><FormControl><Input {...field} value={field.value || ''} /></FormControl><FormMessage /></FormItem>)} />
                                                    <FormField control={form.control} name="ownerBankDetails.bankName" render={({ field }) => (<FormItem><FormLabel>Bank Name</FormLabel><FormControl><Input {...field} value={field.value || ''} /></FormControl><FormMessage /></FormItem>)} />
                                                    <FormField control={form.control} name="ownerBankDetails.accountNumber" render={({ field }) => (<FormItem><FormLabel>Account Number</FormLabel><FormControl><Input {...field} value={field.value || ''} /></FormControl><FormMessage /></FormItem>)} />
                                                    <FormField control={form.control} name="ownerBankDetails.ifscCode" render={({ field }) => (<FormItem><FormLabel>IFSC Code</FormLabel><FormControl><Input {...field} value={field.value || ''} /></FormControl><FormMessage /></FormItem>)} />
                                                </div>
                                            </div>
                                        </CardContent>
                                    </CollapsibleContent>
                                </Card>
                            </Collapsible>
                             <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setIsRequestModalOpen(false)}>Cancel</Button>
                                <Button type="submit" disabled={isSubmitting}>{isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Submit Request</Button>
                            </DialogFooter>
                        </form>
                    </Form>
                 </DialogContent>
            </Dialog>

            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Vehicle Payments"
                        description="Manage outstanding payments for vehicles."
                    />
                    <div className="flex gap-2">
                        <Button asChild variant="outline">
                            <Link href="/accounts/dashboard">
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back to Dashboard
                            </Link>
                        </Button>
                        <Button onClick={() => setIsRequestModalOpen(true)}>
                            <PlusCircle className="mr-2 h-4 w-4" />
                            Request Payment
                        </Button>
                    </div>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>Pending Payments</CardTitle>
                        <CardDescription>
                            List of all vehicles with payments that are not yet marked as 'Paid'.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                       {vehicles.length === 0 ? (
                            <div className="text-center p-8 text-muted-foreground">
                                No pending vehicle payments found.
                            </div>
                       ) : (
                           <Accordion type="multiple" className="w-full space-y-2">
                                {vehicles.map(vehicle => {
                                    const pendingPayments = Object.values(vehicle.pendingPayments || {}).filter(p => p.status !== 'Paid');
                                    const totalPending = pendingPayments.reduce((sum, payment) => sum + (payment.amount || 0), 0);
                                    
                                    if(totalPending <= 0) return null;

                                    return (
                                         <AccordionItem value={vehicle.vehicleNumber} key={vehicle.vehicleNumber} className="border rounded-md px-4">
                                            <AccordionTrigger className="hover:no-underline">
                                                <div className="flex justify-between items-center w-full">
                                                    <div className="flex items-center gap-2 flex-1">
                                                         <span 
                                                            className={cn("p-0 h-auto font-semibold text-primary underline-offset-4 hover:underline")}
                                                            onClick={(e) => { e.stopPropagation(); setSelectedVehicle(vehicle);}}
                                                          >
                                                            {vehicle.vehicleNumber}
                                                         </span>
                                                        <span className="text-sm text-muted-foreground">{vehicle.ownerName}</span>
                                                    </div>
                                                    <span className="font-bold text-destructive pr-4 text-right w-32">₹{totalPending.toLocaleString('en-IN')}</span>
                                                </div>
                                            </AccordionTrigger>
                                            <AccordionContent>
                                                {isAdmin && <div className="flex justify-end mb-2">
                                                    <Button size="sm" onClick={() => handleBulkDisburse(vehicle)}>
                                                        <IndianRupee className="mr-2 h-4 w-4"/>
                                                        Pay Selected
                                                    </Button>
                                                </div>}
                                                <Table>
                                                    <TableHeader>
                                                        <TableRow>
                                                            {isAdmin && <TableHead className="w-12"></TableHead>}
                                                            <TableHead>Dispatch Date</TableHead>
                                                            <TableHead>Dispatch ID</TableHead>
                                                            <TableHead>Status</TableHead>
                                                            <TableHead className="text-right">Pending Amount</TableHead>
                                                            {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody>
                                                        {pendingPayments.map(payment => (
                                                            <TableRow key={payment.id}>
                                                                {isAdmin && <TableCell>
                                                                    <Checkbox 
                                                                        disabled={payment.status !== 'Approved'}
                                                                        checked={selectedPayments[payment.id]}
                                                                        onCheckedChange={(checked) => setSelectedPayments(prev => ({ ...prev, [payment.id]: !!checked }))}
                                                                    />
                                                                </TableCell>}
                                                                <TableCell>{format(new Date(payment.dispatchDate), "PPP")}</TableCell>
                                                                <TableCell>
                                                                    <Button variant="link" className="p-0 h-auto font-mono text-xs" onClick={() => handleDispatchIdClick(payment.id)}>{payment.id.substring(0, 8)}...</Button>
                                                                </TableCell>
                                                                <TableCell>
                                                                     <Badge variant="outline" className={cn("capitalize text-xs", statusColors[payment.status])}>
                                                                        {payment.status}
                                                                    </Badge>
                                                                </TableCell>
                                                                <TableCell className="text-right font-medium">₹{(payment.amount || 0).toLocaleString('en-IN')}</TableCell>
                                                                {isAdmin && <TableCell className="text-right space-x-1">
                                                                     {payment.status === 'Pending' && (
                                                                        <Button size="icon" variant="ghost" onClick={() => handleStatusUpdate(vehicle, payment.id, 'Approved')}>
                                                                            <CheckCircle className="h-4 w-4 text-green-600"/>
                                                                        </Button>
                                                                     )}
                                                                     {payment.status === 'Approved' && (
                                                                         <Button size="icon" variant="ghost" onClick={() => handleStatusUpdate(vehicle, payment.id, 'Paid')}>
                                                                            <IndianRupee className="h-4 w-4 text-blue-600"/>
                                                                        </Button>
                                                                     )}
                                                                </TableCell>}
                                                            </TableRow>
                                                        ))}
                                                    </TableBody>
                                                </Table>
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

    

    

    

