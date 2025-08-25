
"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft, Save } from "lucide-react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import { getEmployee, updateEmployeeSalaryAdvance } from "@/data/employee-data";
import { getAttendanceForDateRange } from "@/data/attendance-data";
import { Employee, AttendanceRecord } from "@/lib/types";
import { format, getDaysInMonth, startOfMonth, endOfMonth, isBefore, addMonths, subMonths, getYear, getMonth, setYear, setMonth, startOfYear, endOfYear, isAfter } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { updateEmployee } from "@/data/employee-data";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";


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

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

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
    
    const [selectedMonth, setSelectedMonth] = React.useState<Date>(startOfMonth(new Date()));
    const [availableYears, setAvailableYears] = React.useState<number[]>([]);
    
    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            salaryBreakdown: { basic: 0, hra: 0, travelling: 0 },
            epf: { enrolled: false, uan: "", paidBy: 'Company' },
            esic: { enrolled: false, uhid: "", paidBy: 'Company' },
            advanceDeductedThisMonth: 0,
        },
    });
    
    const selectedMonthKey = format(selectedMonth, 'yyyy-MM');
    const prevMonthKey = format(subMonths(selectedMonth, 1), 'yyyy-MM');
    const nextMonthKey = format(addMonths(selectedMonth, 1), 'yyyy-MM');

    const previousMonthBalance = React.useMemo(() => {
        if (!employee) return 0;
        const prevMonthData = employee.salaryAdvance?.[prevMonthKey];
        if (!prevMonthData) return 0;

        const dispatched = Object.values(prevMonthData.advanceTakenThisMonth || {})
            .filter(a => a.status === 'Dispatched')
            .reduce((sum, a) => sum + a.amount, 0);
        
        const balanceBroughtForward = prevMonthData.previousAdvanceBalance || 0;
        const amountDeductedLastMonth = prevMonthData.advanceDeductedThisMonth || 0;
        
        const totalPreviousMonthAdvance = dispatched + balanceBroughtForward;
        return totalPreviousMonthAdvance - amountDeductedLastMonth;
        
    }, [employee, prevMonthKey]);

    const advanceTakenThisMonth = React.useMemo(() => {
        if (!employee) return 0;
        const advanceData = employee?.salaryAdvance?.[selectedMonthKey];
        return advanceData?.advanceTakenThisMonth 
            ? Object.values(advanceData.advanceTakenThisMonth).filter(r => r.status === 'Dispatched').reduce((s, r) => s + r.amount, 0)
            : 0;
    }, [employee, selectedMonthKey]);
    
    const totalAdvanceBalance = previousMonthBalance + advanceTakenThisMonth;

    const fetchEmployeeData = React.useCallback(async () => {
        setLoading(true);
        try {
            const data = await getEmployee(id);
            if (!data) {
                toast({ title: "Error", description: "Employee not found.", variant: "destructive" });
                router.push("/accounts/salary-sheet");
                return;
            } 
            
            const joinDate = new Date(data.dateOfJoining);
            const limitDate = addMonths(new Date(), 1);
            const years: number[] = [];
            for (let y = getYear(joinDate); y <= getYear(limitDate); y++) {
                years.push(y);
            }
            setAvailableYears(years.sort((a, b) => b - a));

            setEmployee(data);
            
            const selectedMonthData = data.salaryAdvance?.[selectedMonthKey];
            
            form.reset({
                salaryBreakdown: data.salaryBreakdown || { basic: 0, hra: 0, travelling: 0 },
                epf: data.epf || { enrolled: false, uan: "", paidBy: 'Company' },
                esic: data.esic || { enrolled: false, uhid: "", paidBy: 'Company' },
                advanceDeductedThisMonth: selectedMonthData?.advanceDeductedThisMonth || totalAdvanceBalance,
            });
            form.trigger('advanceDeductedThisMonth'); // Trigger validation on load
            
        } catch (error) {
            toast({ title: "Error", description: "Could not fetch employee details.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [id, toast, router, form, selectedMonthKey, totalAdvanceBalance]);

    const fetchAttendanceData = React.useCallback(async (month: Date) => {
        try {
            const monthStart = startOfMonth(month);
            const monthEnd = endOfMonth(month);
            const attendanceData = await getAttendanceForDateRange(monthStart, monthEnd, id);
            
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
    }, [id, toast]);

    React.useEffect(() => {
        fetchEmployeeData();
    }, [fetchEmployeeData, selectedMonth]); // Refetch when month changes
    
    React.useEffect(() => {
        if (employee) {
            fetchAttendanceData(selectedMonth);
        }
    }, [selectedMonth, fetchAttendanceData, employee]);
    
    const salaryBreakdown = form.watch('salaryBreakdown');
    const totalBreakdown = Number(salaryBreakdown?.basic || 0) + Number(salaryBreakdown?.hra || 0) + Number(salaryBreakdown?.travelling || 0);
    const breakdownMismatch = employee?.salary && totalBreakdown !== employee.salary;
    
    const epfDetails = form.watch('epf');
    const esicDetails = form.watch('esic');
    const advanceDeductedThisMonth = form.watch('advanceDeductedThisMonth') || 0;
    
    const calculations = React.useMemo(() => {
        if (!employee) return null;
        
        const daysInSelectedMonth = getDaysInMonth(selectedMonth);
        const presentDays = Object.values(monthlyAttendance).filter(a => a.status === 'Present').length;
        
        const attendanceRatio = daysInSelectedMonth > 0 ? presentDays / daysInSelectedMonth : 0;
        
        const proRataSalary = (employee.salary || 0) * attendanceRatio;
        const proRataBasic = (employee.salaryBreakdown?.basic || 0) * attendanceRatio;
        const proRataHra = (employee.salaryBreakdown?.hra || 0) * attendanceRatio;
        const proRataTravelling = (employee.salaryBreakdown?.travelling || 0) * attendanceRatio;

        const dailySalary = (employee.salary || 0) / daysInSelectedMonth;
        const hourlyRate = dailySalary > 0 ? dailySalary / 12 : 0;
        const totalOvertimeHours = Object.values(monthlyAttendance)
            .filter(record => record.status === 'Present' && record.overtimeHours)
            .reduce((sum, record) => sum + (record.overtimeHours || 0), 0);
        const overtimePay = totalOvertimeHours * hourlyRate;

        let epfContribution = 0;
        if (epfDetails?.enrolled && epfDetails.paidBy === 'Employee') {
            epfContribution = proRataBasic * 0.12;
        }

        let esicContribution = 0;
        if (esicDetails?.enrolled && esicDetails.paidBy === 'Employee') {
            esicContribution = proRataSalary * 0.0075;
        }
        
        const totalDeductions = epfContribution + esicContribution + advanceDeductedThisMonth;
        const netSalaryPayable = proRataSalary + overtimePay - totalDeductions;
        
        return {
            proRataSalary, 
            proRataBasic,
            proRataHra,
            proRataTravelling,
            overtimePay, 
            advanceTakenThisMonth, 
            previousMonthBalance, 
            advanceDeductedThisMonth,
            epfContribution, 
            esicContribution, 
            totalDeductions, 
            netSalaryPayable, 
            presentDays, 
            daysInSelectedMonth
        }
    }, [employee, selectedMonth, monthlyAttendance, epfDetails, esicDetails, advanceDeductedThisMonth, advanceTakenThisMonth, previousMonthBalance]);

    const handleSave = async (data: FormValues) => {
        if (!employee) return;
        
        const deductionAmount = data.advanceDeductedThisMonth ?? 0;
        if (deductionAmount > totalAdvanceBalance) {
            form.setError("advanceDeductedThisMonth", {
                type: "manual",
                message: "Deducted amount cannot be more than the total advance balance.",
            });
            return;
        }
        form.clearErrors("advanceDeductedThisMonth");
        
        setIsSaving(true);
        try {
             const employeeUpdates: Partial<Employee> = {
                salaryBreakdown: data.salaryBreakdown,
                epf: data.epf,
                esic: data.esic,
            };
            
            await updateEmployee(employee.id, employeeUpdates);
            
            const remainingBalance = totalAdvanceBalance - deductionAmount;
            
            await updateEmployeeSalaryAdvance(employee.id, {
                [selectedMonthKey]: { advanceDeductedThisMonth: deductionAmount },
                [nextMonthKey]: { previousAdvanceBalance: remainingBalance },
            });


            toast({ title: "Success", description: "Employee settings and deductions updated." });
            fetchEmployeeData();
        } catch (error) {
             console.error(error);
             toast({ title: "Error", description: "Failed to update settings.", variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };
    
    const availableMonthsForYear = React.useMemo(() => {
        if (!employee) return [];
        const year = getYear(selectedMonth);
        const joinDate = new Date(employee.dateOfJoining);
        const limitDate = addMonths(new Date(), 1);
        const startMonth = (year === getYear(joinDate)) ? getMonth(joinDate) : 0;
        const endMonth = (year === getYear(limitDate)) ? getMonth(limitDate) : 11;
        
        return monthNames.map((name, index) => ({ name, index }))
            .filter(m => m.index >= startMonth && m.index <= endMonth);

    }, [employee, selectedMonth]);

    const handleYearChange = (yearStr: string) => {
        const year = Number(yearStr);
        let currentMonth = getMonth(selectedMonth);
        
        if (employee) {
            const joinDate = new Date(employee.dateOfJoining);
            const limitDate = addMonths(new Date(), 1);
            const joinYear = getYear(joinDate);
            const limitYear = getYear(limitDate);

            if (year === joinYear && currentMonth < getMonth(joinDate)) {
                currentMonth = getMonth(joinDate);
            }
            if (year === limitYear && currentMonth > getMonth(limitDate)) {
                currentMonth = getMonth(limitDate);
            }
        }
        setSelectedMonth(setMonth(setYear(new Date(), year), currentMonth));
    }
        
    if (loading || !employee) {
        return <MainLayout><div className="flex justify-center items-center h-full"><Loader2 className="h-8 w-8 animate-spin" /></div></MainLayout>;
    }
    
    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                <div className="flex items-start justify-between flex-wrap gap-4">
                    <PageHeader title="Salary Sheet" description={`${employee.firstName} ${employee.lastName}`} />
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button asChild variant="outline" size="icon" onClick={() => setIsNavigating(true)}>
                                    <Link href="/accounts/salary-sheet" aria-label="Back to List"><ArrowLeft /></Link>
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>Back to List</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                </div>

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle>Pay Period</CardTitle>
                        <div className="flex gap-2">
                             <Select
                                value={String(getMonth(selectedMonth))}
                                onValueChange={(m) => setSelectedMonth(setMonth(selectedMonth, Number(m)))}
                             >
                                <SelectTrigger className="w-[180px]">
                                    <SelectValue placeholder="Select Month" />
                                </SelectTrigger>
                                <SelectContent>
                                    {availableMonthsForYear.map(({name, index}) => (
                                        <SelectItem key={name} value={String(index)}>{name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                             <Select
                                value={String(getYear(selectedMonth))}
                                onValueChange={handleYearChange}
                            >
                                <SelectTrigger className="w-[120px]">
                                    <SelectValue placeholder="Select Year" />
                                </SelectTrigger>
                                <SelectContent>
                                     {availableYears.map(year => (
                                        <SelectItem key={year} value={String(year)}>{year}</SelectItem>
                                     ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                         <div><span className="font-semibold">Salary:</span> ₹{employee.salary?.toLocaleString() || 'N/A'}</div>
                         <div><span className="font-semibold">Pro-Rata (incl. OT):</span> ₹{((calculations?.proRataSalary || 0) + (calculations?.overtimePay || 0)).toLocaleString('en-IN', {maximumFractionDigits: 0}) || 0}</div>
                         <div><span className="font-semibold text-destructive">Advance (Month):</span> ₹{calculations?.advanceTakenThisMonth.toLocaleString() || 0}</div>
                         <div><span className="font-semibold text-destructive">Prev. Month Advance:</span> ₹{calculations?.previousMonthBalance.toLocaleString() || 0}</div>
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
                                            rules={{
                                                max: {
                                                    value: totalAdvanceBalance,
                                                    message: "Cannot deduct more than the total advance balance.",
                                                },
                                            }}
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Amount to Deduct (₹)</FormLabel>
                                                    <FormControl>
                                                        <Input 
                                                            type="number" 
                                                            placeholder="0" 
                                                            {...field}
                                                            onChange={(e) => {
                                                                const value = e.target.value === '' ? 0 : Number(e.target.value);
                                                                field.onChange(value);
                                                                if (value > totalAdvanceBalance) {
                                                                    form.setError("advanceDeductedThisMonth", { type: 'custom', message: "Cannot exceed total balance." });
                                                                } else {
                                                                    form.clearErrors("advanceDeductedThisMonth");
                                                                }
                                                            }}
                                                        />
                                                    </FormControl>
                                                    <p className="text-xs text-muted-foreground">
                                                        Total advance balance is ₹{totalAdvanceBalance.toLocaleString()}.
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
                                                <TableRow><TableCell className="pl-8 text-muted-foreground">Salary Advance</TableCell><TableCell className="text-right text-destructive">- ₹{(calculations?.advanceDeductedThisMonth || 0).toLocaleString('en-IN', {maximumFractionDigits: 2})}</TableCell></TableRow>
                                                
                                                <TableRow className="font-bold text-lg border-t-2"><TableCell>Net Salary Payable</TableCell><TableCell className="text-right text-primary">₹{(calculations?.netSalaryPayable || 0).toLocaleString('en-IN', {maximumFractionDigits: 2})}</TableCell></TableRow>
                                            </TableBody>
                                        </Table>
                                    </CardContent>
                                    <div className="p-6 pt-0 flex justify-end">
                                        <TooltipProvider>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Button type="submit" disabled={isSaving || breakdownMismatch || !!form.formState.errors.advanceDeductedThisMonth}>
                                                        {isSaving ? <Loader2 className="animate-spin" /> : <Save />}
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent>
                                                    <p>Save Changes</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    </div>
                                </Card>
                            </div>
                         </div>
                    </form>
                </Form>
            </div>
        </MainLayout>
    )
}

    
