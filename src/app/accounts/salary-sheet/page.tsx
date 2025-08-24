
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Loader2, ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Employee, SalaryAdvanceRequest } from "@/lib/types";
import { getEmployees } from "@/data/employee-data";
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Link from "next/link";
import { format, getDaysInMonth, startOfMonth } from "date-fns";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";

export default function SalarySheetListPage() {
    const { setIsNavigating } = useAuth();
    const [employees, setEmployees] = React.useState<Employee[]>([]);
    const [loading, setLoading] = React.useState(true);
    const { toast } = useToast();
    const currentMonthKey = format(new Date(), 'yyyy-MM');
    const currentMonthDays = getDaysInMonth(new Date());

    React.useEffect(() => {
        const fetchEmployees = async () => {
            try {
                const allEmployees = await getEmployees();
                const activeEmployees = allEmployees.filter(e => e.employeeStatus === 'Active');
                setEmployees(activeEmployees);
            } catch (error) {
                toast({
                    title: "Error fetching employees",
                    description: "Could not load the employee list. Please try again.",
                    variant: "destructive"
                });
            } finally {
                setLoading(false);
            }
        };

        fetchEmployees();
    }, [toast]);
    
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
                     <Button asChild variant="outline" size="sm">
                        <Link href="/accounts/dashboard">
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Dashboard
                        </Link>
                    </Button>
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
                                    {employees.map(employee => {
                                        const monthlyAdvanceData = employee.salaryAdvance?.[currentMonthKey];
                                        const advanceTakenThisMonth = monthlyAdvanceData?.advanceTakenThisMonth 
                                            ? Object.values(monthlyAdvanceData.advanceTakenThisMonth)
                                                .filter(a => a.status === 'Dispatched')
                                                .reduce((sum, a) => sum + a.amount, 0)
                                            : 0;
                                        const prevBalance = monthlyAdvanceData?.previousAdvanceBalance || 0;
                                        
                                        // Simplified Pro-rata for list view. Detail view will have full calculation
                                        const proRataSalary = ((employee.salary || 0) / currentMonthDays) * new Date().getDate();

                                        return (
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
                                                         <p><span className="text-muted-foreground">Pro-Rata:</span> ₹{proRataSalary.toLocaleString('en-IN', {maximumFractionDigits: 0})}</p>
                                                         <p><span className="text-muted-foreground">Advance:</span> ₹{advanceTakenThisMonth.toLocaleString()}</p>
                                                         {prevBalance > 0 && <p className="text-destructive">Prev Bal: ₹{prevBalance.toLocaleString()}</p>}
                                                    </div>
                                                </div>
                                            </Link>
                                        )
                                    })}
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
