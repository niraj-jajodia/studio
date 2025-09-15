
"use client";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { UseFormReturn } from "react-hook-form";
import type { EmployeeFormValues } from "@/lib/employee-schema";

interface EmergencyContactProps {
    form: UseFormReturn<EmployeeFormValues>;
    isDisabled: boolean;
}

export function EmployeeFormEmergencyContact({ form, isDisabled }: EmergencyContactProps) {
    return (
        <fieldset disabled={isDisabled} className="group">
            <Card className="group-disabled:opacity-50 group-disabled:cursor-not-allowed">
                <CardHeader>
                    <CardTitle>Emergency Contact Information</CardTitle>
                    <CardDescription>All fields in this section are optional.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <FormField control={form.control} name="emergencyContact.fullName" render={({ field }) => (
                            <FormItem><FormLabel>Full Name</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="emergencyContact.contactNumber" render={({ field }) => (
                            <FormItem><FormLabel>Contact Number</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                     <FormField control={form.control} name="emergencyContact.relationship" render={({ field }) => (
                        <FormItem><FormLabel>Relationship</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="emergencyContact.address" render={({ field }) => (
                        <FormItem><FormLabel>Address</FormLabel><FormControl><Textarea {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                    )} />
                </CardContent>
            </Card>
        </fieldset>
    )
}
