
"use client";

import * as React from "react";
import { format } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Save, PowerOff, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getEmployees } from "@/data/employee-data";
import { getAttendanceForDate, saveAttendanceForDate, setDayAsShutdown } from "@/data/attendance-data";
import { Employee, AttendanceRecord, AttendanceStatus } from "@/lib/types";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/auth-context";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import Link from "next/link";

export default function AttendancePage() {
    const { toast } = useToast();
    const { userDetails, setIsNavigating } = useAuth();
    const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(new Date());
    const [employees, setEmployees] = React.useState<Employee[]>([]);
    const [attendance, setAttendance] = React.useState<Record<string, AttendanceRecord>>({});
    const [loading, setLoading] = React.useState(true);
    const [isSaving, setIsSaving] = React.useState(false);
    const [isShutdown, setIsShutdown] = React.useState(false);
    
    const isManagerOrAdmin = userDetails?.role === 'Manager' || userDetails?.role === 'Admin';

    const dateString = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";

    const fetchAllData = React.useCallback(async (date: Date) => {
        setLoading(true);
        const dateStr = format(date, "yyyy-MM-dd");
        try {
            const [allEmployees, attendanceData] = await Promise.all([
                getEmployees(),
                getAttendanceForDate(dateStr)
            ]);

            let relevantEmployees = allEmployees.filter(e => e.employeeStatus === 'Active');
            if (!isManagerOrAdmin) {
                // If not manager/admin, show only the logged-in user's record
                relevantEmployees = relevantEmployees.filter(e => e.uid === userDetails?.uid);
            }

            setEmployees(relevantEmployees);

            if (attendanceData?.isShutdown) {
                setIsShutdown(true);
                const shutdownAttendance = relevantEmployees.reduce((acc, emp) => {
                    acc[emp.id] = { status: 'Present', overtimeHours: 0 };
                    return acc;
                }, {} as Record<string, AttendanceRecord>);
                setAttendance(shutdownAttendance);
            } else {
                setIsShutdown(false);
                const initialAttendance = relevantEmployees.reduce((acc, emp) => {
                    acc[emp.id] = attendanceData?.[emp.id] || { status: null, overtimeHours: 0 };
                    return acc;
                }, {} as Record<string, AttendanceRecord>);
                setAttendance(initialAttendance);
            }

        } catch (error) {
            toast({ title: "Error", description: "Failed to load data.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast, isManagerOrAdmin, userDetails]);

    React.useEffect(() => {
        if (selectedDate) {
            fetchAllData(selectedDate);
        }
    }, [selectedDate, fetchAllData]);

    const handleAttendanceChange = (employeeId: string, status: AttendanceStatus) => {
        setAttendance(prev => ({
            ...prev,
            [employeeId]: { ...prev[employeeId], status, overtimeHours: status === 'Absent' ? 0 : prev[employeeId]?.overtimeHours || 0 }
        }));
    };

    const handleOvertimeChange = (employeeId: string, hours: string) => {
        const overtimeHours = hours === '' ? 0 : parseFloat(hours);
        if (isNaN(overtimeHours)) return;
        setAttendance(prev => ({
            ...prev,
            [employeeId]: { ...prev[employeeId], overtimeHours }
        }));
    };
    
    const handleShutdownToggle = async (checked: boolean) => {
        if (!selectedDate) return;
        setIsShutdown(checked);
        if (checked) {
            // Mark all active as present, reset OT
            const shutdownAttendance = employees.reduce((acc, emp) => {
                acc[emp.id] = { status: 'Present', overtimeHours: 0 };
                return acc;
            }, {} as Record<string, AttendanceRecord>);
            setAttendance(shutdownAttendance);
            await setDayAsShutdown(dateString, true);
            toast({ title: "Day Marked as Shut Down", description: "All active employees marked as present." });
        } else {
            // Revert to fetched data, or default to present
            await setDayAsShutdown(dateString, false);
            toast({ title: "Day Marked as Active", description: "Attendance can now be edited." });
            fetchAllData(selectedDate); // Refetch to get original data
        }
    };

    const handleSave = async () => {
        if (!selectedDate) return;

        setIsSaving(true);
        try {
            await saveAttendanceForDate(dateString, attendance);
            toast({ title: "Success", description: "Attendance has been saved." });
        } catch (error) {
            console.error("Failed to save attendance:", error);
            toast({ title: "Error", description: "Could not save attendance data.", variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                 <div className="flex items-center justify-between">
                    <PageHeader
                        title="Employee Attendance"
                        description={isManagerOrAdmin ? "Mark daily attendance and overtime for active staff." : "View your daily attendance and overtime."}
                    />
                    <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                        <Link href="/accounts/dashboard">
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Dashboard
                        </Link>
                    </Button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-1">
                        <Card>
                            <CardContent className="p-0">
                                <Calendar
                                    mode="single"
                                    selected={selectedDate}
                                    onSelect={setSelectedDate}
                                    disabled={(date) => date > new Date()}
                                    className="w-full"
                                    captionLayout="dropdown"
                                    fromYear={2010}
                                    toYear={new Date().getFullYear() + 1}
                                />
                            </CardContent>
                        </Card>
                    </div>
                    <div className="md:col-span-2">
                        <Card>
                            <CardHeader>
                                <div className="flex justify-between items-center">
                                    <div>
                                        <CardTitle>Attendance for {selectedDate ? format(selectedDate, "PPP") : '...'}</CardTitle>
                                        <CardDescription>{isManagerOrAdmin ? "Click to mark employees as Present or Absent." : "Your attendance record for the selected date."}</CardDescription>
                                    </div>
                                    {isManagerOrAdmin && (
                                        <div className="flex items-center space-x-2">
                                            <Label htmlFor="shutdown-switch" className="text-sm font-medium text-destructive">Shut Down</Label>
                                            <Switch
                                                id="shutdown-switch"
                                                checked={isShutdown}
                                                onCheckedChange={handleShutdownToggle}
                                                disabled={loading}
                                            />
                                        </div>
                                    )}
                                </div>
                            </CardHeader>
                            <CardContent>
                                {loading ? (
                                    <div className="flex justify-center items-center h-48"><Loader2 className="h-8 w-8 animate-spin" /></div>
                                ) : isShutdown ? (
                                     <div className="flex flex-col items-center justify-center text-center gap-4 p-8 rounded-lg bg-muted/50 border border-dashed h-48">
                                        <PowerOff className="h-10 w-10 text-destructive" />
                                        <h3 className="font-bold">Day Marked as Shut Down</h3>
                                        <p className="text-sm text-muted-foreground">All employees are marked as present.</p>
                                    </div>
                                ): (
                                    <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2">
                                        {employees.map(employee => (
                                            <div key={employee.id} className="flex items-center justify-between gap-4 p-2 border-b">
                                                <div className="flex items-center gap-3 flex-1">
                                                     <Avatar className="h-10 w-10">
                                                        <AvatarImage src={employee.photoURL} />
                                                        <AvatarFallback>{employee.firstName?.[0]}{employee.lastName?.[0]}</AvatarFallback>
                                                    </Avatar>
                                                    <span className="font-medium text-sm">{employee.firstName} {employee.lastName}</span>
                                                </div>
                                                <div className="flex items-center gap-4">
                                                     <div className="flex items-center space-x-2">
                                                        <Button
                                                            size="sm"
                                                            variant={attendance[employee.id]?.status === 'Present' ? 'default' : 'outline'}
                                                            className={cn("text-xs w-20", attendance[employee.id]?.status === 'Present' && "bg-green-600 hover:bg-green-700")}
                                                            onClick={() => handleAttendanceChange(employee.id, 'Present')}
                                                            disabled={!isManagerOrAdmin}
                                                        >
                                                          Present
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant={attendance[employee.id]?.status === 'Absent' ? 'destructive' : 'outline'}
                                                            className="text-xs w-20"
                                                            onClick={() => handleAttendanceChange(employee.id, 'Absent')}
                                                            disabled={!isManagerOrAdmin}
                                                        >
                                                           Absent
                                                        </Button>
                                                    </div>
                                                    <div className="grid gap-1.5 w-24">
                                                        <Label htmlFor={`overtime-${employee.id}`} className="text-xs">OT (hrs)</Label>
                                                        <Input
                                                            id={`overtime-${employee.id}`}
                                                            type="number"
                                                            placeholder="0"
                                                            step="0.5"
                                                            value={attendance[employee.id]?.overtimeHours || ''}
                                                            onChange={(e) => handleOvertimeChange(employee.id, e.target.value)}
                                                            className="h-8"
                                                            disabled={attendance[employee.id]?.status !== 'Present' || !isManagerOrAdmin}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                {isManagerOrAdmin && (
                                    <div className="flex justify-end mt-4">
                                        <TooltipProvider>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Button onClick={handleSave} disabled={isSaving || loading || isShutdown}>
                                                        {isSaving ? <Loader2 className="animate-spin" /> : <Save />}
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent>
                                                    <p>Save Attendance</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
