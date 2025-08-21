
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { PlusCircle, Loader2, User } from "lucide-react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Employee } from "@/lib/types";
import { getEmployees } from "@/data/employee-data";
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export default function StaffListPage() {
    const [employees, setEmployees] = React.useState<Employee[]>([]);
    const [loading, setLoading] = React.useState(true);
    const { toast } = useToast();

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
                    <Button asChild>
                        <Link href="/accounts/staff/add">
                            <PlusCircle />
                            <span>Add Employee</span>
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
                                    {employees.map(employee => (
                                        <Link href={`/accounts/staff/${employee.id}`} key={employee.id} className="block">
                                            <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50">
                                                <div className="flex items-center gap-4">
                                                    <Avatar className="h-12 w-12">
                                                        <AvatarImage src={employee.photoURL} alt={`${employee.firstName} ${employee.lastName}`} />
                                                        <AvatarFallback>
                                                            {employee.firstName.charAt(0)}{employee.lastName.charAt(0)}
                                                        </AvatarFallback>
                                                    </Avatar>
                                                    <div>
                                                        <p className="font-semibold">{employee.firstName} {employee.lastName}</p>
                                                        <p className="text-sm text-muted-foreground">{employee.jobTitle}</p>
                                                    </div>
                                                </div>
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
                )}
            </div>
        </MainLayout>
    );
}
