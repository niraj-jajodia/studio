
"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft, PlusCircle, CheckCircle, XCircle, IndianRupee, CalendarIcon } from "lucide-react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import { getEmployee, requestSalaryAdvance, updateSalaryAdvanceStatus } from "@/data/employee-data";
import { getAttendanceForDateRange, getProductConfig } from "@/data/attendance-data";
import { Employee, SalaryAdvanceRequest, SalaryAdvanceStatus, ProductConfig, AttendanceRecord } from "@/lib/types";
import { format, getDaysInMonth, startOfMonth, eachDayOfInterval, endOfMonth, parse, getYear, getMonth, isBefore, addMonths } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, type CarouselApi } from "@/components/ui/carousel";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";

const advanceFormSchema = z.object({
  amount: z.coerce.number().min(1, "Amount must be greater than zero."),
  date: z.date({ required_error: "A date for the request is required." }),
});

type AdvanceFormValues = z.infer<typeof advanceFormSchema>;

const statusColors: Record<SalaryAdvanceStatus, string> = {
  'Pending Approval': "border-yellow-500 text-yellow-500",
  'Approved': "border-blue-500 text-blue-500",
  'Dispatched': "border-green-500 text-green-500",
  'Rejected': "border-red-500 text-red-500",
};

export default function SalaryAdvanceDetailPage() {
    const router = useRouter();
    const params = useParams();
    const { userDetails, setIsNavigating } = useAuth();
    const { toast } = useToast();
    const id = params.id as string;
    
    const isManagerOrAdmin = userDetails?.role === 'Manager' || userDetails?.role === 'Admin';


    const [employee, setEmployee] = React.useState<Employee | null>(null);
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [attendance, setAttendance] = React.useState<Record<string, AttendanceRecord>>({});
    const [loading, setLoading] = React.useState(true);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isRequestModalOpen, setIsRequestModalOpen] = React.useState(false);
    const [isConfirmAlertOpen, setIsConfirmAlertOpen] = React.useState(false);
    const [pendingRequestData, setPendingRequestData] = React.useState<AdvanceFormValues | null>(null);
    
    const [carouselApi, setCarouselApi] = React.useState<CarouselApi>();
    const [currentMonthIndex, setCurrentMonthIndex] = React.useState(0);
    const [advanceMonths, setAdvanceMonths] = React.useState<string[]>([]);
    
    const form = useForm<AdvanceFormValues>({
        resolver: zodResolver(advanceFormSchema),
        defaultValues: { amount: undefined, date: new Date() },
    });

    const currentMonthKey = format(new Date(), 'yyyy-MM');
    
    const fetchEmployeeData = React.useCallback(async () => {
        setLoading(true);
        try {
            const [data, pConfig] = await Promise.all([
                getEmployee(id),
                getProductConfig()
            ]);

            if (!data) {
                toast({ title: "Error", description: "Employee not found.", variant: "destructive" });
                router.push("/accounts/salary-advance");
                return;
            } 
            
            const salaryAdvanceData = data.salaryAdvance || {};
            
            const allPossibleMonths: string[] = [];
            const joinDate = new Date(data.dateOfJoining);
            const today = new Date();
            let currentDate = startOfMonth(joinDate);

            while(isBefore(currentDate, startOfMonth(addMonths(today, 1)))) {
                allPossibleMonths.push(format(currentDate, 'yyyy-MM'));
                currentDate = addMonths(currentDate, 1);
            }
            
            const sortedMonths = allPossibleMonths.sort((a,b) => b.localeCompare(a));
            setAdvanceMonths(sortedMonths);


            setEmployee({ ...data, salaryAdvance: salaryAdvanceData });
            setProductConfig(pConfig);
            
            const monthStart = startOfMonth(today);
            const monthEnd = endOfMonth(today);
            const attendanceData = await getAttendanceForDateRange(monthStart, monthEnd, id);
            
            const employeeAttendance: Record<string, AttendanceRecord> = {};
            Object.entries(attendanceData).forEach(([dateStr, dailyData]) => {
                if (dailyData && dailyData[id]) {
                    employeeAttendance[dateStr] = dailyData[id];
                }
            });

            setAttendance(employeeAttendance);
            
        } catch (error) {
            toast({ title: "Error", description: "Could not fetch employee details.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [id, toast, router]);

    React.useEffect(() => {
        fetchEmployeeData();
    }, [fetchEmployeeData]);

     React.useEffect(() => {
        if (!carouselApi) return;
        
        const onSelect = (api: CarouselApi) => {
            setCurrentMonthIndex(api.selectedScrollSnap());
        };

        onSelect(carouselApi);
        carouselApi.on("select", onSelect);

        return () => {
            carouselApi.off("select", onSelect);
        };
    }, [carouselApi]);

    const proRataSalary = React.useMemo(() => {
        if (!employee?.salary) return 0;
        const today = new Date();
        const daysInMonth = getDaysInMonth(today);
        
        const presentDays = Object.values(attendance).filter(
            (record) => record.status === 'Present'
        ).length;

        const totalOvertimeHours = Object.values(attendance).reduce((sum, record) => sum + (record.overtimeHours || 0), 0);
        const dailySalary = employee.salary / daysInMonth;
        const hourlyRate = dailySalary > 0 ? dailySalary / 12 : 0; // Assuming 12 hour workday
        const overtimePay = totalOvertimeHours * hourlyRate;

        const baseProRata = (employee.salary / daysInMonth) * presentDays;
        return baseProRata + overtimePay;

    }, [employee, attendance]);
    
    const selectedMonthKey = advanceMonths[currentMonthIndex];
    const selectedMonthData = employee?.salaryAdvance?.[selectedMonthKey];

    const totalDisbursedThisMonth = React.useMemo(() => {
        if (!selectedMonthData) return 0;
        return Object.values(selectedMonthData.advanceTakenThisMonth || {})
            .filter(r => r.status === 'Dispatched')
            .reduce((sum, r) => sum + r.amount, 0);
    }, [selectedMonthData]);
    
    const previousMonthBalance = selectedMonthData?.previousAdvanceBalance || 0;

    const netSalary = proRataSalary - totalDisbursedThisMonth - previousMonthBalance;

    const proceedWithRequest = async (request: AdvanceFormValues) => {
        if (!employee) return;
        setIsSubmitting(true);
        try {
            await requestSalaryAdvance(employee.id, request.amount, request.date);
            toast({ title: "Success", description: "Salary advance request submitted." });
            fetchEmployeeData();
            setIsRequestModalOpen(false);
            form.reset({ amount: undefined, date: new Date()});
        } catch (error) {
            console.error(error);
            toast({ title: "Error", description: "Failed to submit request.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
            setPendingRequestData(null);
            setIsConfirmAlertOpen(false);
        }
    };

    const handleRequestSubmit = async (data: AdvanceFormValues) => {
        if (data.amount > netSalary) {
            setPendingRequestData(data);
            setIsConfirmAlertOpen(true);
        } else {
            await proceedWithRequest(data);
        }
    };
    
    const handleStatusUpdate = async (advanceId: string, monthKey: string, newStatus: SalaryAdvanceStatus) => {
        if (!employee) return;
        try {
            await updateSalaryAdvanceStatus(employee.id, advanceId, monthKey, newStatus);
            toast({ title: "Success", description: `Advance status updated to ${newStatus}.` });
            fetchEmployeeData();
        } catch (error) {
             console.error(error);
             toast({ title: "Error", description: "Failed to update status.", variant: "destructive" });
        }
    }
        
    const managerApprovalLimit = productConfig?.managerAdvanceApprovalLimit || 0;

    const advanceRequests = selectedMonthData?.advanceTakenThisMonth 
        ? Object.entries(selectedMonthData.advanceTakenThisMonth)
            .map(([id, req]) => ({ id, ...req }))
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        : [];


    if (loading || !employee) {
        return (
            <MainLayout>
                <div className="flex justify-center items-center h-full">
                    <Loader2 className="h-8 w-8 animate-spin" />
                </div>
            </MainLayout>
        );
    }
    
    const pageTitle = isManagerOrAdmin ? "Salary Advance Details" : "My Salary Advance";
    const pageDescription = isManagerOrAdmin ? `${employee.firstName} ${employee.lastName}` : "View your advance history and details.";


    return (
        <MainLayout>
            <Dialog open={isRequestModalOpen} onOpenChange={setIsRequestModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Request Salary Advance</DialogTitle>
                        <DialogDescription>
                            Enter the amount you want to request for {employee.firstName}. The request will be sent for approval.
                        </DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(handleRequestSubmit)} className="space-y-4">
                             <FormField
                                control={form.control}
                                name="date"
                                render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                    <FormLabel>Request Date</FormLabel>
                                    <Popover>
                                        <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button
                                            variant={"outline"}
                                            className={cn(
                                                "pl-3 text-left font-normal",
                                                !field.value && "text-muted-foreground"
                                            )}
                                            >
                                            {field.value ? (
                                                format(field.value, "PPP")
                                            ) : (
                                                <span>Pick a date</span>
                                            )}
                                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                            </Button>
                                        </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start">
                                        <Calendar
                                            mode="single"
                                            selected={field.value}
                                            onSelect={field.onChange}
                                            disabled={(date) => date > new Date()}
                                            initialFocus
                                        />
                                        </PopoverContent>
                                    </Popover>
                                    <FormMessage />
                                    </FormItem>
                                )}
                                />
                            <FormField
                                control={form.control}
                                name="amount"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Amount</FormLabel>
                                        <FormControl>
                                            <Input 
                                                type="number" 
                                                placeholder="Enter amount" 
                                                {...field}
                                             />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setIsRequestModalOpen(false)}>Cancel</Button>
                                <Button type="submit" disabled={isSubmitting}>
                                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Request
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>
             <AlertDialog open={isConfirmAlertOpen} onOpenChange={setIsConfirmAlertOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Confirm Advance Request</AlertDialogTitle>
                        <AlertDialogDescription>
                            Requested amount is more than the net salary receivable. Do you want to continue?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setPendingRequestData(null)}>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => {
                            if (pendingRequestData) {
                                proceedWithRequest(pendingRequestData);
                            }
                        }}>
                            Yes
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <div className="flex flex-col gap-4">
                <div className="flex items-start justify-between flex-wrap gap-4">
                    <PageHeader
                        title={pageTitle}
                        description={pageDescription}
                    />
                     {isManagerOrAdmin && (
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href="/accounts/salary-advance">
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back to List
                            </Link>
                        </Button>
                    )}
                </div>
                 <Card>
                    <CardHeader className="flex flex-row items-center gap-4 space-y-0">
                         <Avatar className="h-16 w-16">
                            <AvatarImage src={employee.photoURL} alt={employee.firstName}/>
                            <AvatarFallback>{employee.firstName?.[0]}{employee.lastName?.[0]}</AvatarFallback>
                        </Avatar>
                        <div className="grid gap-1">
                            <CardTitle>{employee.firstName} {employee.lastName}</CardTitle>
                            <CardDescription>Joined on {format(new Date(employee.dateOfJoining), 'PPP')}</CardDescription>
                        </div>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
                         <div><span className="font-semibold">Salary:</span> ₹{employee.salary?.toLocaleString('en-IN') || 'N/A'}</div>
                         <div><span className="font-semibold">Pro-Rata (incl OT):</span> ₹{proRataSalary.toLocaleString('en-IN', {maximumFractionDigits: 0})}</div>
                         <div><span className="font-semibold">Disbursed (This month):</span> ₹{totalDisbursedThisMonth.toLocaleString('en-IN')}</div>
                         <div><span className="font-semibold text-destructive">Prev. Month Balance:</span> ₹{previousMonthBalance.toLocaleString('en-IN')}</div>
                         <div className="font-bold"><span className="font-semibold text-primary">Net Salary:</span> ₹{netSalary.toLocaleString('en-IN', {maximumFractionDigits: 0})}</div>
                    </CardContent>
                </Card>

                <Card>
                     <CardHeader className="flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="flex-1 flex justify-center w-full">
                             <Carousel setApi={setCarouselApi} className="w-full max-w-xs sm:max-w-sm">
                                <CarouselContent>
                                    {advanceMonths.map((monthKey) => (
                                        <CarouselItem key={monthKey} className="text-center">
                                            <div className="p-1">
                                                <CardTitle>{format(parse(monthKey, 'yyyy-MM', new Date()), 'MMMM yyyy')}</CardTitle>
                                            </div>
                                        </CarouselItem>
                                    ))}
                                </CarouselContent>
                                <CarouselPrevious className="absolute left-0 top-1/2 -translate-y-1/2" />
                                <CarouselNext className="absolute right-0 top-1/2 -translate-y-1/2" />
                            </Carousel>
                        </div>
                        {selectedMonthKey === currentMonthKey && isManagerOrAdmin && (
                             <Button onClick={() => setIsRequestModalOpen(true)} className="w-full sm:w-auto">
                                <PlusCircle className="mr-2 h-4 w-4"/>
                                Request Advance
                            </Button>
                        )}
                    </CardHeader>
                    <CardContent>
                        <div className="border rounded-md">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Amount</TableHead>
                                    <TableHead>Status</TableHead>
                                    {isManagerOrAdmin && <TableHead className="text-right">Actions</TableHead>}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {advanceRequests.length === 0 ? (
                                    <TableRow><TableCell colSpan={isManagerOrAdmin ? 4 : 3} className="text-center h-24">No advance requests this month.</TableCell></TableRow>
                                ) : (
                                    advanceRequests.map(req => {
                                        const canManagerApprove = userDetails?.role === 'Manager' && req.amount <= managerApprovalLimit;
                                        const canAdminApprove = userDetails?.role === 'Admin';
                                        
                                        return (
                                            <TableRow key={req.id}>
                                                <TableCell>{format(new Date(req.date), 'PPP')}</TableCell>
                                                <TableCell>₹{req.amount.toLocaleString('en-IN')}</TableCell>
                                                <TableCell>
                                                    <span className={cn("capitalize text-xs font-semibold px-2 py-1 rounded-full border", statusColors[req.status])}>
                                                        {req.status}
                                                    </span>
                                                </TableCell>
                                                {isManagerOrAdmin && (
                                                    <TableCell className="text-right space-x-2">
                                                        {req.status === 'Pending Approval' && (canAdminApprove || canManagerApprove) && (
                                                            <Button size="sm" variant="outline" onClick={() => handleStatusUpdate(req.id, selectedMonthKey, 'Approved')}>
                                                                <CheckCircle className="h-4 w-4 text-green-600"/>
                                                            </Button>
                                                        )}
                                                        {req.status === 'Approved' && (userDetails?.role === 'Admin' || userDetails?.role === 'Manager') && (
                                                            <Button size="sm" variant="outline" onClick={() => handleStatusUpdate(req.id, selectedMonthKey, 'Dispatched')}>
                                                                <IndianRupee className="h-4 w-4 text-blue-600"/>
                                                            </Button>
                                                        )}
                                                        {(req.status === 'Pending Approval' || req.status === 'Approved') && userDetails?.role === 'Admin' && (
                                                            <Button size="sm" variant="destructive" onClick={() => handleStatusUpdate(req.id, selectedMonthKey, 'Rejected')}>
                                                                <XCircle className="h-4 w-4"/>
                                                            </Button>
                                                        )}
                                                    </TableCell>
                                                )}
                                            </TableRow>
                                        )
                                    })
                                )}
                            </TableBody>
                        </Table>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    )
}
