
"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft, Save, BadgeEuro } from "lucide-react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import { getEmployee, updateEmployee } from "@/data/employee-data";
import { getAttendanceForDateRange } from "@/data/attendance-data";
import { Employee, AttendanceRecord } from "@/lib/types";
import { format, getDaysInMonth, startOfMonth, endOfMonth, isBefore, addMonths, subMonths } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, type CarouselApi } from "@/components/ui/carousel";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";

const formSchema = z.object({
  salaryBreakdown: z.object({
    basic: z.coerce.number().min(0).optional(),
    hra: z.coerce.number().min(0).optional(),
    travelling: z.coerce.number().min(0).optional(),
  }).optional(),
  epf: z.object({
    enrolled: z.boolean().optional(),
    uan: z.string().optional(),
    paidBy: z.enum(['Employee', 'Company']).optional(),
  }).optional(),
  esic: z.object({
    enrolled: z.boolean().optional(),
    uhid: z.string().optional(),
    paidBy: z.enum(['Employee', 'Company']).optional(),
  }).optional(),
  advanceDeductedThisMonth: z.coerce.number().min(0).optional(),
});

type FormValues = z.infer<typeof formSchema>;

export default function SalarySheetDetailPage() {
    const router = useRouter();
    const params = useParams();
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const id = params.id as string;

    const [employee, setEmployee] = React.useState<Employee | null>(null);
    const [monthlyAttendance, setMonthlyAttendance] = React.useState<Record<string, AttendanceRecord>>({});
    const [loading, setLoading] = React.useState(true);
    const [isSaving, setIsSaving] = React.useState(false);
    
    const [carouselApi, setCarouselApi] = React.useState<CarouselApi>();
    const [currentMonthIndex, setCurrentMonthIndex] = React.useState(0);
    const [availableMonths, setAvailableMonths] = React.useState<Date[]>([]);
    
    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            salaryBreakdown: { basic: 0, hra: 0, travelling: 0 },
            epf: { enrolled: false, uan: "", paidBy: 'Company' },
            esic: { enrolled: false, uhid: "", paidBy: 'Company' },
            advanceDeductedThisMonth: 0,
        },
    });
    
    const selectedMonth = availableMonths[currentMonthIndex] || new Date();
    const selectedMonthKey = format(selectedMonth, 'yyyy-MM');
    const prevMonthKey = format(subMonths(selectedMonth, 1), 'yyyy-MM');

    const prevMonthBalance = React.useMemo(() => {
        if (!employee) return 0;
        const prevMonthAdvance = employee.salaryAdvance?.[prevMonthKey];
        if (!prevMonthAdvance) return 0;

        const dispatched = Object.values(prevMonthAdvance.advanceTakenThisMonth || {})
            .filter(a => a.status === 'Dispatched')
            .reduce((sum, a) => sum + a.amount, 0);

        return dispatched;
    }, [employee, prevMonthKey]);

    const fetchEmployeeData = React.useCallback(async () => {
        setLoading(true);
        try {
            const data = await getEmployee(id);
            if (!data) {
                toast({ title: "Error", description: "Employee not found.", variant: "destructive" });
                router.push("/accounts/salary-sheet");
                return;
            } 
            
            const months: Date[] = [];
            const joinDate = new Date(data.dateOfJoining);
            let currentDate = startOfMonth(joinDate);
            while(isBefore(currentDate, addMonths(new Date(), 1))) {
                months.push(currentDate);
                currentDate = addMonths(currentDate, 1);
            }
            const sortedMonths = months.sort((a,b) => b.getTime() - a.getTime());
            setAvailableMonths(sortedMonths);

            setEmployee(data);
            
            const prevAdvanceBalance = data.salaryAdvance?.[prevMonthKey]?.advanceTakenThisMonth
                ? Object.values(data.salaryAdvance[prevMonthKey].advanceTakenThisMonth)
                      .filter(r => r.status === 'Dispatched')
                      .reduce((sum, r) => sum + r.amount, 0)
                : 0;

            form.reset({
                salaryBreakdown: data.salaryBreakdown || { basic: 0, hra: 0, travelling: 0 },
                epf: data.epf || { enrolled: false, uan: "", paidBy: 'Company' },
                esic: data.esic || { enrolled: false, uhid: "", paidBy: 'Company' },
                advanceDeductedThisMonth: prevAdvanceBalance,
            })
            
        } catch (error) {
            toast({ title: "Error", description: "Could not fetch employee details.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [id, toast, router, form, prevMonthKey]);

    const fetchAttendanceData = React.useCallback(async (month: Date) => {
        try {
            const monthStart = startOfMonth(month);
            const monthEnd = endOfMonth(month);
            const attendanceData = await getAttendanceForDateRange(monthStart, monthEnd, id);
            const employeeAttendance: Record<string, AttendanceRecord> = {};
            Object.values(attendanceData).forEach(dailyRecords => {
                const recordDate = Object.keys(attendanceData).find(d => attendanceData[d] === dailyRecords);
                if (recordDate && dailyRecords[id]) {
                     employeeAttendance[recordDate] = dailyRecords[id];
                }
            })

            const singleEmployeeAttendance: Record<string, AttendanceRecord> = {};
            Object.entries(attendanceData).forEach(([date, dailyRecords]) => {
                if (dailyRecords[id]) {
                    singleEmployeeAttendance[date] = dailyRecords[id];
                }
            })

            setMonthlyAttendance(singleEmployeeAttendance);
        } catch (error) {
             toast({ title: "Error", description: "Could not fetch attendance data for this month.", variant: "destructive" });
        }
    }, [id, toast])

    React.useEffect(() => {
        fetchEmployeeData();
    }, [fetchEmployeeData]);
    
    React.useEffect(() => {
        if(availableMonths.length > 0) {
            fetchAttendanceData(selectedMonth);
        }
    }, [availableMonths, selectedMonth, fetchAttendanceData]);


     React.useEffect(() => {
        if (!carouselApi) return;
        
        const onSelect = (api: CarouselApi) => {
            setCurrentMonthIndex(api.selectedScrollSnap());
        };

        onSelect(carouselApi);
        carouselApi.on("select", onSelect);

        return () => carouselApi.off("select", onSelect);
    }, [carouselApi]);
    
    const salaryBreakdown = form.watch('salaryBreakdown');
    const totalBreakdown = Number(salaryBreakdown?.basic || 0) + Number(salaryBreakdown?.hra || 0) + Number(salaryBreakdown?.travelling || 0);
    const breakdownMismatch = employee?.salary && totalBreakdown !== employee.salary;
    
    const epfDetails = form.watch('epf');
    const esicDetails = form.watch('esic');
    const advanceDeductedThisMonth = form.watch('advanceDeductedThisMonth') || 0;
    
    const calculations = React.useMemo(() => {
        if (!employee || !employee.salaryBreakdown) return null;
        
        const daysInSelectedMonth = getDaysInMonth(selectedMonth);
        const presentDays = Object.values(monthlyAttendance).filter(a => a.status === 'Present').length;
        
        const attendanceRatio = daysInSelectedMonth > 0 ? presentDays / daysInSelectedMonth : 0;
        
        const proRataSalary = (employee.salary || 0) * attendanceRatio;
        const proRataBasic = (employee.salaryBreakdown.basic || 0) * attendanceRatio;
        const proRataHra = (employee.salaryBreakdown.hra || 0) * attendanceRatio;
        const proRataTravelling = (employee.salaryBreakdown.travelling || 0) * attendanceRatio;

        const dailySalary = (employee.salary || 0) / daysInSelectedMonth;
        const hourlyRate = dailySalary > 0 ? dailySalary / 12 : 0;
        const totalOvertimeHours = Object.values(monthlyAttendance)
            .filter(record => record.status === 'Present' && record.overtimeHours)
            .reduce((sum, record) => sum + (record.overtimeHours || 0), 0);
        const overtimePay = totalOvertimeHours * hourlyRate;

        const advanceData = employee?.salaryAdvance?.[selectedMonthKey];
        const advanceTakenThisMonth = advanceData?.advanceTakenThisMonth 
            ? Object.values(advanceData.advanceTakenThisMonth).filter(r => r.status === 'Dispatched').reduce((s, r) => s + r.amount, 0)
            : 0;

        let epfContribution = 0;
        if (epfDetails?.enrolled && epfDetails.paidBy === 'Employee') {
            epfContribution = proRataBasic * 0.12;
        }

        let esicContribution = 0;
        if (esicDetails?.enrolled && esicDetails.paidBy === 'Employee') {
            esicContribution = proRataSalary * 0.0075;
        }
        
        const totalDeductions = epfContribution + esicContribution + advanceTakenThisMonth + advanceDeductedThisMonth;
        const netSalaryPayable = proRataSalary + overtimePay - totalDeductions;
        
        return {
            proRataSalary, 
            proRataBasic,
            proRataHra,
            proRataTravelling,
            overtimePay, 
            advanceTakenThisMonth, 
            prevMonthBalance, 
            advanceDeductedThisMonth,
            epfContribution, 
            esicContribution, 
            totalDeductions, 
            netSalaryPayable, 
            presentDays, 
            daysInSelectedMonth
        }
    }, [employee, selectedMonth, monthlyAttendance, epfDetails, esicDetails, prevMonthBalance, selectedMonthKey, advanceDeductedThisMonth]);


    const handleSave = async (data: FormValues) => {
        if (!employee) return;

        if (data.advanceDeductedThisMonth && data.advanceDeductedThisMonth > prevMonthBalance) {
            toast({
              title: "Invalid Deduction",
              description: "Deducted advance cannot be more than the previous month's balance.",
              variant: "destructive",
            });
            return;
        }

        setIsSaving(true);
        try {
            await updateEmployee(employee.id, {
                salaryBreakdown: data.salaryBreakdown,
                epf: data.epf,
                esic: data.esic,
            });
            toast({ title: "Success", description: "Employee settings updated." });
            fetchEmployeeData();
        } catch (error) {
             console.error(error);
             toast({ title: "Error", description: "Failed to update settings.", variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };
        
    if (loading || !employee) {
        return <MainLayout><div className="flex justify-center items-center h-full"><Loader2 className="h-8 w-8 animate-spin" /></div></MainLayout>;
    }
    
    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                <div className="flex items-start justify-between flex-wrap gap-4">
                    <PageHeader title="Salary Sheet" description={`${employee.firstName} ${employee.lastName}`} />
                    <Button asChild variant="outline" size="sm" onClick={() => setIsNavigating(true)}>
                        <Link href="/accounts/salary-sheet"><ArrowLeft className="mr-2 h-4 w-4" />Back to List</Link>
                    </Button>
                </div>

                <Card>
                    <CardHeader>
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                             <Carousel setApi={setCarouselApi} className="w-full sm:w-auto order-2 sm:order-1">
                                <CarouselContent>
                                    {availableMonths.map((month) => (
                                        <CarouselItem key={month.toISOString()} className="w-full">
                                            <div className="p-1 text-center"><CardTitle>{format(month, 'MMMM yyyy')}</CardTitle></div>
                                        </CarouselItem>
                                    ))}
                                </CarouselContent>
                                {availableMonths.length > 1 && (<><CarouselPrevious className="ml-2 sm:-ml-12" /><CarouselNext className="mr-2 sm:-mr-12" /></>)}
                            </Carousel>
                        </div>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                         <div><span className="font-semibold">Salary:</span> ₹{employee.salary?.toLocaleString() || 'N/A'}</div>
                         <div><span className="font-semibold">Pro-Rata:</span> ₹{calculations?.proRataSalary.toLocaleString('en-IN', {maximumFractionDigits: 0}) || 0}</div>
                         <div><span className="font-semibold text-destructive">Advance (Month):</span> ₹{calculations?.advanceTakenThisMonth.toLocaleString() || 0}</div>
                         <div><span className="font-semibold text-destructive">Prev. Month Advance:</span> ₹{calculations?.prevMonthBalance.toLocaleString() || 0}</div>
                    </CardContent>
                </Card>
                
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(handleSave)}>
                         <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="md:col-span-1 space-y-4">
                                <Card>
                                    <CardHeader>
                                        <CardTitle>Salary Breakdown & Contributions</CardTitle>
                                        <CardDescription>Define how the salary is structured and manage statutory contributions.</CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-6">
                                        <div className="space-y-4 p-4 border rounded-lg">
                                            <h3 className="font-semibold text-sm">Breakdown</h3>
                                            <FormField control={form.control} name="salaryBreakdown.basic" render={({ field }) => (<FormItem><FormLabel>Basic Salary</FormLabel><FormControl><Input type="number" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                                            <FormField control={form.control} name="salaryBreakdown.hra" render={({ field }) => (<FormItem><FormLabel>House Rent Allowance</FormLabel><FormControl><Input type="number" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                                            <FormField control={form.control} name="salaryBreakdown.travelling" render={({ field }) => (<FormItem><FormLabel>Travelling Allowance</FormLabel><FormControl><Input type="number" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                                            {breakdownMismatch && <p className="text-xs text-destructive">The sum of breakdown (₹{totalBreakdown.toLocaleString()}) does not match the total salary (₹{employee.salary?.toLocaleString()}).</p>}
                                        </div>
                                        <div className="space-y-4 p-4 border rounded-lg">
                                            <div className="flex items-center justify-between"><h3 className="font-semibold text-sm">EPF Contribution</h3><FormField control={form.control} name="epf.enrolled" render={({ field }) => (<FormItem><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl></FormItem>)} /></div>
                                            {epfDetails?.enrolled && (
                                                <div className="space-y-4">
                                                    <FormField control={form.control} name="epf.uan" render={({ field }) => (<FormItem><FormLabel>UAN Number</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl></FormItem>)} />
                                                    <FormField control={form.control} name="epf.paidBy" render={({ field }) => (<FormItem><Label>Paid By</Label><div className="flex items-center gap-4 pt-2"><div className="flex items-center space-x-2"><Switch id="epf-company" checked={field.value === 'Company'} onCheckedChange={(c) => field.onChange(c ? 'Company' : 'Employee')} /><Label htmlFor="epf-company">Company</Label></div><div className="flex items-center space-x-2"><Switch id="epf-employee" checked={field.value === 'Employee'} onCheckedChange={(c) => field.onChange(c ? 'Employee' : 'Company')} /><Label htmlFor="epf-employee">Employee</Label></div></div></FormItem>)} />
                                                </div>
                                            )}
                                        </div>
                                        <div className="space-y-4 p-4 border rounded-lg">
                                            <div className="flex items-center justify-between"><h3 className="font-semibold text-sm">ESIC Contribution</h3><FormField control={form.control} name="esic.enrolled" render={({ field }) => (<FormItem><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl></FormItem>)} /></div>
                                            {esicDetails?.enrolled && (
                                                <div className="space-y-4">
                                                    <FormField control={form.control} name="esic.uhid" render={({ field }) => (<FormItem><FormLabel>UHID Number</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl></FormItem>)} />
                                                    <FormField control={form.control} name="esic.paidBy" render={({ field }) => (<FormItem><Label>Paid By</Label><div className="flex items-center gap-4 pt-2"><div className="flex items-center space-x-2"><Switch id="esic-company" checked={field.value === 'Company'} onCheckedChange={(c) => field.onChange(c ? 'Company' : 'Employee')} /><Label htmlFor="esic-company">Company</Label></div><div className="flex items-center space-x-2"><Switch id="esic-employee" checked={field.value === 'Employee'} onCheckedChange={(c) => field.onChange(c ? 'Employee' : 'Company')} /><Label htmlFor="esic-employee">Employee</Label></div></div></FormItem>)} />
                                                </div>
                                            )}
                                        </div>
                                    </CardContent>
                                    <div className="p-6 pt-0 flex justify-end">
                                        <Button type="submit" disabled={isSaving || breakdownMismatch}>
                                            {isSaving ? <Loader2 className="animate-spin" /> : <Save />}
                                            <span>Save Settings</span>
                                        </Button>
                                    </div>
                                </Card>
                            </div>
                            
                            <div className="md:col-span-2 space-y-4">
                                <Card>
                                    <CardHeader>
                                        <CardTitle>Advance Deduction</CardTitle>
                                        <CardDescription>Specify the advance amount to deduct for this month.</CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <FormField
                                            control={form.control}
                                            name="advanceDeductedThisMonth"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Amount to Deduct (₹)</FormLabel>
                                                    <FormControl>
                                                        <Input 
                                                            type="number" 
                                                            placeholder="0" 
                                                            {...field}
                                                            max={prevMonthBalance}
                                                        />
                                                    </FormControl>
                                                    <p className="text-xs text-muted-foreground">
                                                        Previous month's balance is ₹{prevMonthBalance.toLocaleString()}.
                                                    </p>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </CardContent>
                                </Card>
                                <Card>
                                    <CardHeader>
                                        <CardTitle>Salary Calculation</CardTitle>
                                        <CardDescription>Based on attendance for {format(selectedMonth, 'MMMM yyyy')}.</CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <Table>
                                            <TableBody>
                                                <TableRow><TableCell>Salary (Pro-Rata)</TableCell><TableCell className="text-right">₹{calculations?.proRataSalary.toLocaleString('en-IN', {maximumFractionDigits: 2})}</TableCell></TableRow>
                                                <TableRow><TableCell className="pl-8 text-muted-foreground"><span className="text-xs">Based on {calculations?.presentDays}/{calculations?.daysInSelectedMonth} present days</span></TableCell><TableCell></TableCell></TableRow>
                                                <TableRow><TableCell className="pl-8 text-muted-foreground"><span className="text-xs">Basic: ₹{calculations?.proRataBasic.toLocaleString('en-IN', {maximumFractionDigits: 2})}</span></TableCell><TableCell></TableCell></TableRow>
                                                <TableRow><TableCell className="pl-8 text-muted-foreground"><span className="text-xs">HRA: ₹{calculations?.proRataHra.toLocaleString('en-IN', {maximumFractionDigits: 2})}</span></TableCell><TableCell></TableCell></TableRow>
                                                <TableRow><TableCell className="pl-8 text-muted-foreground"><span className="text-xs">Travelling: ₹{calculations?.proRataTravelling.toLocaleString('en-IN', {maximumFractionDigits: 2})}</span></TableCell><TableCell></TableCell></TableRow>

                                                <TableRow><TableCell>Overtime</TableCell><TableCell className="text-right">₹{calculations?.overtimePay.toLocaleString('en-IN', {maximumFractionDigits: 2})}</TableCell></TableRow>
                                                <TableRow className="font-semibold"><TableCell>Gross Total</TableCell><TableCell className="text-right">₹{((calculations?.proRataSalary || 0) + (calculations?.overtimePay || 0)).toLocaleString('en-IN', {maximumFractionDigits: 2})}</TableCell></TableRow>
                                                
                                                <TableRow><TableCell colSpan={2} className="font-semibold pt-4">Deductions</TableCell></TableRow>
                                                <TableRow><TableCell className="pl-8 text-muted-foreground">EPF Contribution</TableCell><TableCell className="text-right text-destructive">- ₹{calculations?.epfContribution.toLocaleString('en-IN', {maximumFractionDigits: 2})}</TableCell></TableRow>
                                                <TableRow><TableCell className="pl-8 text-muted-foreground">ESIC Contribution</TableCell><TableCell className="text-right text-destructive">- ₹{calculations?.esicContribution.toLocaleString('en-IN', {maximumFractionDigits: 2})}</TableCell></TableRow>
                                                <TableRow><TableCell className="pl-8 text-muted-foreground">Advance (This Month)</TableCell><TableCell className="text-right text-destructive">- ₹{(calculations?.advanceTakenThisMonth || 0).toLocaleString('en-IN', {maximumFractionDigits: 2})}</TableCell></TableRow>
                                                <TableRow><TableCell className="pl-8 text-muted-foreground">Advance (Previous Month)</TableCell><TableCell className="text-right text-destructive">- ₹{(calculations?.advanceDeductedThisMonth || 0).toLocaleString('en-IN', {maximumFractionDigits: 2})}</TableCell></TableRow>
                                                
                                                <TableRow className="font-bold text-lg border-t-2"><TableCell>Net Salary Payable</TableCell><TableCell className="text-right text-primary">₹{(calculations?.netSalaryPayable || 0).toLocaleString('en-IN', {maximumFractionDigits: 2})}</TableCell></TableRow>
                                            </TableBody>
                                        </Table>
                                    </CardContent>
                                </Card>
                            </div>
                         </div>
                    </form>
                </Form>
            </div>
        </MainLayout>
    )
}
