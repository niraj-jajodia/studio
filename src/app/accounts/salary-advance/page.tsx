
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Loader2, ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Employee } from "@/lib/types";
import { getEmployees } from "@/data/employee-data";
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Link from "next/link";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import { useRouter } from "next/navigation";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export default function SalaryAdvanceListPage() {
    const { userDetails, setIsNavigating } = useAuth();
    const router = useRouter();
    const [employees, setEmployees] = React.useState<Employee[]>([]);
    const [loading, setLoading] = React.useState(true);
    const { toast } = useToast();
    const currentMonthKey = format(new Date(), 'yyyy-MM');
    
    const isManagerOrAdmin = userDetails?.role === 'Manager' || userDetails?.role === 'Admin';


    React.useEffect(() => {
        const fetchAndRoute = async () => {
            if (!userDetails) return;
            
            if (!isManagerOrAdmin) {
                // Find employee record linked to the auth user
                const allEmployees = await getEmployees();
                const currentUserEmployee = allEmployees.find(e => e.uid === userDetails.uid);
                
                if (currentUserEmployee) {
                    setIsNavigating(true);
                    router.replace(`/accounts/salary-advance/${currentUserEmployee.id}`);
                } else {
                    toast({
                        title: "Employee Record Not Found",
                        description: "Your user account is not linked to an employee record.",
                        variant: "destructive",
                    });
                    router.replace("/accounts/dashboard");
                }
                return; // Stop further execution for non-admins
            }
            
            // For admins/managers, fetch all employees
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

        fetchAndRoute();
    }, [toast, userDetails, isManagerOrAdmin, router, setIsNavigating]);
    
     if (loading || !isManagerOrAdmin) {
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
                        title="Salary Advance"
                        description="Manage salary advance requests for active employees."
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
                                    {employees.map(employee => {
                                        const monthlyAdvance = employee.salaryAdvance?.[currentMonthKey];
                                        const advanceTakenThisMonth = monthlyAdvance?.advanceTakenThisMonth 
                                            ? Object.values(monthlyAdvance.advanceTakenThisMonth)
                                                .filter(a => a.status === 'Dispatched')
                                                .reduce((sum, a) => sum + a.amount, 0)
                                            : 0;
                                        const prevBalance = monthlyAdvance?.previousAdvanceBalance || 0;

                                        return (
                                            <Link 
                                                href={`/accounts/salary-advance/${employee.id}`} 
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
                                                    <div className="text-right">
                                                         <p className="text-sm font-semibold">₹{advanceTakenThisMonth.toLocaleString()}</p>
                                                         <p className="text-xs text-muted-foreground">Disbursed this month</p>
                                                         {prevBalance > 0 && <p className="text-xs text-destructive">Prev Bal: ₹{prevBalance.toLocaleString()}</p>}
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
