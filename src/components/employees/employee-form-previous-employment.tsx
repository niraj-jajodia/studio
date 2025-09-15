
"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { CalendarIcon, PlusCircle, Trash2 } from "lucide-react";
import type { UseFormReturn, useFieldArray } from "react-hook-form";
import type { EmployeeFormValues } from "@/lib/employee-schema";

interface PreviousEmploymentProps {
    form: UseFormReturn<EmployeeFormValues>;
    fields: ReturnType<typeof useFieldArray<EmployeeFormValues, "previousEmployment", "id">>['fields'];
    append: ReturnType<typeof useFieldArray<EmployeeFormValues, "previousEmployment", "id">>['append'];
    remove: ReturnType<typeof useFieldArray<EmployeeFormValues, "previousEmployment", "id">>['remove'];
    isDisabled: boolean;
}

export function EmployeeFormPreviousEmployment({ form, fields, append, remove, isDisabled }: PreviousEmploymentProps) {
    const [openPickers, setOpenPickers] = useState<Record<string, { start: boolean, end: boolean }>>({});

    const handlePickerOpen = (index: number, picker: 'start' | 'end', isOpen: boolean) => {
        setOpenPickers(prev => ({
            ...prev,
            [`${index}`]: { ...(prev[`${index}`] || {start: false, end: false}), [picker]: isOpen }
        }))
    }

    return (
        <fieldset disabled={isDisabled} className="group">
            <Card className="group-disabled:opacity-50 group-disabled:cursor-not-allowed">
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <CardTitle>Previous Employment History</CardTitle>
                        <CardDescription>All fields in this section are optional.</CardDescription>
                    </div>
                     <Button type="button" size="sm" onClick={() => append({ companyName: '', address: '', title: '', startDate: undefined, endDate: undefined })}>
                        <PlusCircle className="mr-2 h-4 w-4" /> Add Entry
                    </Button>
                </CardHeader>
                <CardContent className="space-y-4">
                     {fields.length === 0 && (
                        <div className="text-center text-muted-foreground p-4">No previous employment entries added.</div>
                    )}
                    {fields.map((field, index) => (
                        <div key={field.id} className="p-4 border rounded-lg space-y-4 relative">
                             <Button type="button" variant="ghost" size="icon" className="absolute top-1 right-1" onClick={() => remove(index)}>
                                <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField control={form.control} name={`previousEmployment.${index}.companyName`} render={({ field }) => (
                                    <FormItem><FormLabel>Company Name</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                                )} />
                                 <FormField control={form.control} name={`previousEmployment.${index}.title`} render={({ field }) => (
                                    <FormItem><FormLabel>Job Title</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                                )} />
                            </div>
                            <FormField control={form.control} name={`previousEmployment.${index}.address`} render={({ field }) => (
                                <FormItem><FormLabel>Company Address</FormLabel><FormControl><Textarea {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                 <FormField control={form.control} name={`previousEmployment.${index}.startDate`} render={({ field }) => (
                                    <FormItem className="flex flex-col"><FormLabel>Start Date</FormLabel>
                                    <Popover open={openPickers[`${index}`]?.start} onOpenChange={(isOpen) => handlePickerOpen(index, 'start', isOpen)}>
                                        <PopoverTrigger asChild><FormControl><Button variant="outline" className={cn("pl-3 text-left font-normal", !field.value && "text-muted-foreground")}>{field.value ? format(field.value, "PPP") : <span>Pick a date</span>}<CalendarIcon className="ml-auto h-4 w-4 opacity-50" /></Button></FormControl></PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" selected={field.value} onSelect={(d) => {field.onChange(d); handlePickerOpen(index, 'start', false)}} disabled={(date) => date > new Date()} captionLayout="dropdown" fromYear={1950} toYear={new Date().getFullYear()} /></PopoverContent>
                                    </Popover><FormMessage /></FormItem>
                                )}/>
                                 <FormField control={form.control} name={`previousEmployment.${index}.endDate`} render={({ field }) => (
                                    <FormItem className="flex flex-col"><FormLabel>End Date</FormLabel>
                                    <Popover open={openPickers[`${index}`]?.end} onOpenChange={(isOpen) => handlePickerOpen(index, 'end', isOpen)}>
                                        <PopoverTrigger asChild><FormControl><Button variant="outline" className={cn("pl-3 text-left font-normal", !field.value && "text-muted-foreground")}>{field.value ? format(field.value, "PPP") : <span>Pick a date</span>}<CalendarIcon className="ml-auto h-4 w-4 opacity-50" /></Button></FormControl></PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" selected={field.value} onSelect={(d) => {field.onChange(d); handlePickerOpen(index, 'end', false)}} disabled={(date) => date > new Date()} captionLayout="dropdown" fromYear={1950} toYear={new Date().getFullYear()} /></PopoverContent>
                                    </Popover><FormMessage /></FormItem>
                                )}/>
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>
        </fieldset>
    )
}
