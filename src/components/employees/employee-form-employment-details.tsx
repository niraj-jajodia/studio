
"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CalendarIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import type { UseFormReturn } from "react-hook-form";
import type { EmployeeFormValues } from "@/lib/employee-schema";
import type { EmployeeStatus } from "@/lib/types";

const employeeStatuses: EmployeeStatus[] = ['Active', 'On Leave', 'Resigned', 'Draft', 'Pending Approval to Join'];

interface EmploymentDetailsProps {
    form: UseFormReturn<EmployeeFormValues>;
    isEditMode: boolean;
    isDisabled: boolean;
    isDojPickerOpen: boolean;
    setIsDojPickerOpen: (isOpen: boolean) => void;
}

export function EmployeeFormEmploymentDetails({ form, isEditMode, isDisabled, isDojPickerOpen, setIsDojPickerOpen }: EmploymentDetailsProps) {
    return (
        <fieldset disabled={isDisabled} className="group">
            <Card className="group-disabled:opacity-50 group-disabled:cursor-not-allowed">
                <CardHeader>
                    <CardTitle>Employment Details</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    <FormField control={form.control} name="employeeNumber" render={({ field }) => (
                        <FormItem><FormLabel>Employee Number</FormLabel><FormControl><Input {...field} readOnly className="text-muted-foreground" /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="jobTitle" render={({ field }) => (
                        <FormItem><FormLabel>Job Title</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    {isEditMode && (
                        <FormField control={form.control} name="employeeStatus" render={({ field }) => (
                            <FormItem><FormLabel>Employee Status</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value} disabled={field.value === 'Draft' || field.value === 'Pending Approval to Join' || isDisabled}>
                                <FormControl><SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger></FormControl>
                                <SelectContent>
                                    {employeeStatuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                </SelectContent>
                            </Select><FormMessage /></FormItem>
                        )} />
                    )}
                    <FormField control={form.control} name="dateOfJoining" render={({ field }) => (
                        <FormItem className="flex flex-col"><FormLabel>Date of Joining</FormLabel>
                        <Popover open={isDojPickerOpen} onOpenChange={setIsDojPickerOpen}><PopoverTrigger asChild><FormControl>
                            <Button variant="outline" className={cn("pl-3 text-left font-normal", !field.value && "text-muted-foreground")}>
                                {field.value ? format(field.value, "PPP") : <span>Pick a date</span>}
                                <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                        </FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start">
                            <Calendar mode="single" selected={field.value} onSelect={(date) => { field.onChange(date); setIsDojPickerOpen(false); }} disabled={(date) => date > new Date()} initialFocus captionLayout="dropdown-nav" fromYear={2010} toYear={new Date().getFullYear()} />
                        </PopoverContent></Popover><FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="referredBy" render={({ field }) => (
                        <FormItem><FormLabel>Referred By (Optional)</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField
                        control={form.control}
                        name="salary"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Salary (Monthly)</FormLabel>
                                <FormControl>
                                    <Input
                                        type="number"
                                        {...field}
                                        value={field.value ?? ''}
                                        onChange={(e) => field.onChange(e.target.value === '' ? undefined : Number(e.target.value))}
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </CardContent>
            </Card>
        </fieldset>
    )
}
