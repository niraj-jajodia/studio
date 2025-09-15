

"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CalendarIcon, Upload, Trash2, Pencil } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import type { UseFormReturn } from "react-hook-form";
import type { EmployeeFormValues } from "@/lib/employee-schema";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";

interface PersonalDetailsProps {
    form: UseFormReturn<EmployeeFormValues>;
    profilePicPreview: string | null;
    profilePicInputRef: React.RefObject<HTMLInputElement>;
    onProfilePicChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onDeleteProfilePic: () => void;
    isDisabled: boolean;
    isEditMode: boolean;
    isDobPickerOpen: boolean;
    setIsDobPickerOpen: (isOpen: boolean) => void;
}

const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export function EmployeeFormPersonalDetails({
    form,
    profilePicPreview,
    profilePicInputRef,
    onProfilePicChange,
    onDeleteProfilePic,
    isDisabled,
    isEditMode,
    isDobPickerOpen,
    setIsDobPickerOpen
}: PersonalDetailsProps) {
    const hasPhoto = !!profilePicPreview || !!form.getValues('photoURL');
    return (
        <fieldset disabled={isDisabled} className="group">
            <Card className="group-disabled:opacity-50 group-disabled:cursor-not-allowed">
                <CardHeader>
                    <CardTitle>Personal Details</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-6">
                        <FormField
                            control={form.control}
                            name="locale"
                            render={({ field }) => (
                                <FormItem className="space-y-3">
                                    <FormLabel>Locale</FormLabel>
                                    <FormControl>
                                        <RadioGroup
                                            onValueChange={field.onChange}
                                            value={field.value}
                                            className="flex space-x-4"
                                            defaultValue="Local"
                                        >
                                            <FormItem className="flex items-center space-x-2 space-y-0">
                                                <FormControl><RadioGroupItem value="Local" /></FormControl>
                                                <FormLabel className="font-normal">Local</FormLabel>
                                            </FormItem>
                                            <FormItem className="flex items-center space-x-2 space-y-0">
                                                <FormControl><RadioGroupItem value="Non-Local" /></FormControl>
                                                <FormLabel className="font-normal">Non-Local</FormLabel>
                                            </FormItem>
                                        </RadioGroup>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                         <FormField
                            control={form.control}
                            name="employmentType"
                            render={({ field }) => (
                                <FormItem className="space-y-3">
                                    <FormLabel>Employment Type</FormLabel>
                                    <FormControl>
                                        <RadioGroup
                                            onValueChange={field.onChange}
                                            value={field.value}
                                            className="flex space-x-4"
                                            defaultValue="Permanent"
                                        >
                                            <FormItem className="flex items-center space-x-2 space-y-0">
                                                <FormControl><RadioGroupItem value="Permanent" /></FormControl>
                                                <FormLabel className="font-normal">Permanent</FormLabel>
                                            </FormItem>
                                            <FormItem className="flex items-center space-x-2 space-y-0">
                                                <FormControl><RadioGroupItem value="Contract" /></FormControl>
                                                <FormLabel className="font-normal">Contract</FormLabel>
                                            </FormItem>
                                        </RadioGroup>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </div>
                    <div className="lg:col-span-3 flex flex-col md:flex-row items-center gap-6">
                        <Avatar className="h-24 w-24">
                            <AvatarImage src={profilePicPreview || form.getValues('photoURL')} />
                            <AvatarFallback>{form.getValues('firstName')?.charAt(0)}{form.getValues('lastName')?.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <div className="space-y-2">
                            <div className="flex items-center gap-2">
                                <Button type="button" size="icon" variant="outline" onClick={() => profilePicInputRef.current?.click()}>
                                    <span className="sr-only">Change Picture</span>
                                    {hasPhoto ? <Pencil className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
                                </Button>
                                {hasPhoto && (
                                    <Button type="button" size="icon" variant="destructive" onClick={onDeleteProfilePic}>
                                        <span className="sr-only">Remove Picture</span>
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                )}
                            </div>
                            <Input type="file" ref={profilePicInputRef} className="hidden" accept="image/*" onChange={onProfilePicChange} />
                            <p className="text-xs text-muted-foreground">Recommended: Square image, under 1MB.</p>
                        </div>
                    </div>
                    <FormField control={form.control} name="firstName" render={({ field }) => (
                        <FormItem><FormLabel>First Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="middleName" render={({ field }) => (
                        <FormItem><FormLabel>Middle Name (Optional)</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="lastName" render={({ field }) => (
                        <FormItem><FormLabel>Last Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="contactNumber" render={({ field }) => (
                        <FormItem><FormLabel>Contact Number (Optional)</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                    )} />
                     <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Email Address (for login)</FormLabel>
                                <FormControl>
                                    <Input
                                        type="email"
                                        {...field}
                                        value={field.value ?? ''}
                                        readOnly={isEditMode}
                                        className={isEditMode ? "text-muted-foreground" : ""}
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField control={form.control} name="dateOfBirth" render={({ field }) => (
                        <FormItem className="flex flex-col"><FormLabel>Date of Birth</FormLabel>
                        <Popover open={isDobPickerOpen} onOpenChange={setIsDobPickerOpen}><PopoverTrigger asChild><FormControl>
                            <Button variant="outline" className={cn("pl-3 text-left font-normal", !field.value && "text-muted-foreground")}>
                                {field.value ? format(field.value, "PPP") : <span>Pick a date</span>}
                                <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                        </FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                                mode="single"
                                selected={field.value}
                                onSelect={(date) => { field.onChange(date); setIsDobPickerOpen(false); }}
                                disabled={(date) => date > new Date() || date < new Date("1900-01-01")}
                                initialFocus
                                captionLayout="dropdown" 
                                fromYear={1950} 
                                toYear={new Date().getFullYear()}
                            />
                        </PopoverContent></Popover><FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="gender" render={({ field }) => (
                        <FormItem><FormLabel>Gender</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl><SelectTrigger><SelectValue placeholder="Select gender" /></SelectTrigger></FormControl>
                            <SelectContent>
                                <SelectItem value="Male">Male</SelectItem>
                                <SelectItem value="Female">Female</SelectItem>
                                <SelectItem value="Other">Other</SelectItem>
                            </SelectContent>
                        </Select><FormMessage /></FormItem>
                    )} />
                     <FormField control={form.control} name="maritalStatus" render={({ field }) => (
                        <FormItem><FormLabel>Marital Status (Optional)</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ''}><FormControl><SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger></FormControl>
                        <SelectContent>
                            <SelectItem value="Single">Single</SelectItem>
                            <SelectItem value="Married">Married</SelectItem>
                            <SelectItem value="Other">Other</SelectItem>
                        </SelectContent></Select><FormMessage /></FormItem>
                    )} />
                     <FormField control={form.control} name="bloodGroup" render={({ field }) => (
                        <FormItem><FormLabel>Blood Group (Optional)</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ''}>
                            <FormControl><SelectTrigger><SelectValue placeholder="Select blood group" /></SelectTrigger></FormControl>
                            <SelectContent>
                                {bloodGroups.map(group => <SelectItem key={group} value={group}>{group}</SelectItem>)}
                            </SelectContent>
                        </Select><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="fatherName" render={({ field }) => (
                        <FormItem><FormLabel>Father's Name (Optional)</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="motherName" render={({ field }) => (
                        <FormItem><FormLabel>Mother's Name (Optional)</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="residentialAddress" render={({ field }) => (
                        <FormItem className="lg:col-span-3"><FormLabel>Residential Address (Optional)</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                </CardContent>
            </Card>
        </fieldset>
    )
}
