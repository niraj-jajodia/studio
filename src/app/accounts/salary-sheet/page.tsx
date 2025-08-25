
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Loader2, ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Employee } from "@/lib/types";
import { getEmployees } from "@/data/employee-data";
import { getAttendanceForDateRange } from "@/data/attendance-data";
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Link from "next/link";
import { format, getDaysInMonth, startOfMonth, endOfMonth } from "date-fns";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

type EmployeeWithSalaryInfo = Employee & {
    proRataSalary: number;
    overtimePay: number;
    advanceTakenThisMonth: number;
    prevBalance: number;
    presentDays: number;
    currentMonthDays: number;
};

export default function SalarySheetListPage() {
    const { setIsNavigating } = useAuth();
    const [employees, setEmployees] = React.useState<EmployeeWithSalaryInfo[]>([]);
    const [loading, setLoading] = React.useState(true);
    const { toast } = useToast();
    const currentMonthKey = format(new Date(), 'yyyy-MM');
    const currentMonthDays = getDaysInMonth(new Date());

    React.useEffect(() => {
        const fetchEmployeesAndAttendance = async () => {
            try {
                const [allEmployees, monthlyAttendance] = await Promise.all([
                    getEmployees(),
                    getAttendanceForDateRange(startOfMonth(new Date()), endOfMonth(new Date()))
                ]);
                
                const activeEmployees = allEmployees.filter(e => e.employeeStatus === 'Active');
                
                const employeesWithSalaryInfo = activeEmployees.map(employee => {
                    const monthlyAdvanceData = employee.salaryAdvance?.[currentMonthKey];
                    const advanceTakenThisMonth = monthlyAdvanceData?.advanceTakenThisMonth 
                        ? Object.values(monthlyAdvanceData.advanceTakenThisMonth)
                            .filter(a => a.status === 'Dispatched')
                            .reduce((sum, a) => sum + a.amount, 0)
                        : 0;
                    const prevBalance = monthlyAdvanceData?.previousAdvanceBalance || 0;

                    const presentDays = Object.values(monthlyAttendance).filter(
                        dailyRecords => dailyRecords[employee.id]?.status === 'Present'
                    ).length;

                    const totalOvertimeHours = Object.values(monthlyAttendance).reduce((sum, record) => sum + (record[employee.id]?.overtimeHours || 0), 0);
                    const dailySalary = (employee.salary || 0) / currentMonthDays;
                    const hourlyRate = dailySalary / 12; // Assuming 12 hour workday
                    const overtimePay = totalOvertimeHours * hourlyRate;

                    const proRataSalary = ((employee.salary || 0) / currentMonthDays) * presentDays;
                    
                    return {
                        ...employee,
                        proRataSalary,
                        overtimePay,
                        advanceTakenThisMonth,
                        prevBalance,
                        presentDays,
                        currentMonthDays,
                    };
                });
                
                setEmployees(employeesWithSalaryInfo);

            } catch (error) {
                toast({
                    title: "Error fetching data",
                    description: "Could not load the required data. Please try again.",
                    variant: "destructive"
                });
            } finally {
                setLoading(false);
            }
        };

        fetchEmployeesAndAttendance();
    }, [toast, currentMonthDays, currentMonthKey]);
    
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
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Salary Sheet"
                        description="Generate salary sheets for active employees."
                    />
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button asChild variant="outline" size="icon">
                                    <Link href="/accounts/dashboard" aria-label="Back to Dashboard">
                                        <ArrowLeft />
                                    </Link>
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>Back to Dashboard</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                </div>
                {loading ? (
                    <div className="flex items-center justify-center p-8">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : (
                    <Card>
                        <CardContent className="p-0">
                            {employees.length > 0 ? (
                                <div className="space-y-2 p-4">
                                    {employees.map(employee => (
                                        <Link 
                                            href={`/accounts/salary-sheet/${employee.id}`} 
                                            key={employee.id} 
                                            className="block"
                                            onClick={() => setIsNavigating(true)}
                                        >
                                            <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50">
                                                <div className="flex items-center gap-4">
                                                    <Avatar className="h-12 w-12">
                                                        <AvatarImage src={employee.photoURL} alt={`${employee.firstName} ${employee.lastName}`} />
                                                        <AvatarFallback>
                                                            {employee.firstName?.charAt(0)}{employee.lastName?.charAt(0)}
                                                        </AvatarFallback>
                                                    </Avatar>
                                                    <div>
                                                        <p className="font-semibold">{employee.firstName} {employee.lastName}</p>
                                                        <p className="text-sm text-muted-foreground">{employee.jobTitle}</p>
                                                    </div>
                                                </div>
                                                <div className="text-right text-xs">
                                                     <p><span className="text-muted-foreground">Attendance:</span> {employee.presentDays}/{employee.currentMonthDays}</p>
                                                     <p><span className="text-muted-foreground">Pro-Rata:</span> ₹{employee.proRataSalary.toLocaleString('en-IN', {maximumFractionDigits: 0})}</p>
                                                     <p><span className="text-muted-foreground">OT Pay:</span> ₹{employee.overtimePay.toLocaleString('en-IN', {maximumFractionDigits: 0})}</p>
                                                     <p><span className="text-muted-foreground">Advance:</span> ₹{employee.advanceTakenThisMonth.toLocaleString()}</p>
                                                     {employee.prevBalance > 0 && <p className="text-destructive">Prev Bal: ₹{employee.prevBalance.toLocaleString()}</p>}
                                                </div>
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center p-8 text-muted-foreground">
                                    No active employees found.
                                </div>
                            )}
                        </CardContent>
                    </Card>
                )}
            </div>
        </MainLayout>
    );
}
