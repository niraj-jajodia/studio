
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { PlusCircle, Loader2, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Employee, EmployeeStatus } from "@/lib/types";
import { getEmployees } from "@/data/employee-data";
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/auth-context";
import { StaffDemographicsChart } from "@/components/employees/staff-demographics-chart";
import { StaffSalaryDistributionChart } from "@/components/employees/staff-salary-distribution-chart";

const statusColors: Record<EmployeeStatus, string> = {
    Active: "border-green-500 text-green-500",
    'On Leave': "border-yellow-500 text-yellow-500",
    Resigned: "border-red-500 text-red-500",
    Draft: "border-gray-500 text-gray-500",
    'Pending Approval to Join': "border-blue-500 text-blue-500",
};


export default function StaffListPage() {
    const [employees, setEmployees] = React.useState<Employee[]>([]);
    const [loading, setLoading] = React.useState(true);
    const { toast } = useToast();
    const { setIsNavigating } = useAuth();

    React.useEffect(() => {
        const fetchEmployees = async () => {
            try {
                const data = await getEmployees();
                setEmployees(data);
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

    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Staff Management"
                        description={`You have ${employees.length} employees.`}
                    />
                    <div className="flex gap-2">
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href="/accounts/dashboard">
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back to Dashboard
                            </Link>
                        </Button>
                        <Button asChild onClick={() => setIsNavigating(true)}>
                            <Link href="/accounts/staff/add">
                                <PlusCircle className="mr-2 h-4 w-4" />
                                Add Employee
                            </Link>
                        </Button>
                    </div>
                </div>
                {loading ? (
                    <div className="flex items-center justify-center p-8">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : (
                    <>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <StaffDemographicsChart employees={employees} />
                            <StaffSalaryDistributionChart employees={employees} />
                        </div>
                        <Card>
                            <CardContent className="p-0">
                                {employees.length > 0 ? (
                                    <div className="space-y-2 p-4">
                                        {employees.map(employee => (
                                            <Link 
                                                href={`/accounts/staff/${employee.id}`} 
                                                key={employee.id} 
                                                className="block"
                                                onClick={() => setIsNavigating(true)}
                                            >
                                                <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50">
                                                    <div className="flex items-center gap-4">
                                                        <Avatar className="h-12 w-12">
                                                            <AvatarImage src={employee.photoURL} alt={[employee.firstName, employee.middleName, employee.lastName].filter(Boolean).join(' ')} />
                                                            <AvatarFallback>
                                                                {employee.firstName?.charAt(0)}{employee.lastName?.charAt(0)}
                                                            </AvatarFallback>
                                                        </Avatar>
                                                        <div>
                                                            <p className="font-semibold">{[employee.firstName, employee.middleName, employee.lastName].filter(Boolean).join(' ')}</p>
                                                            <p className="text-sm text-muted-foreground">{employee.jobTitle}</p>
                                                        </div>
                                                    </div>
                                                    <Badge variant="outline" className={cn("capitalize text-xs px-1.5 py-0", statusColors[employee.employeeStatus])}>
                                                        {employee.employeeStatus}
                                                    </Badge>
                                                </div>
                                            </Link>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="text-center p-8 text-muted-foreground">
                                        No employees found. Click "Add Employee" to get started.
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </>
                )}
            </div>
        </MainLayout>
    );
}
