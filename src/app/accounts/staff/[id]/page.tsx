
"use client";

import * as React from "react";
import * as z from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useFieldArray } from "react-hook-form";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, Save, Trash2, CalendarIcon, File, Download, PlusCircle, FileText, Upload, Send, CheckCircle } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Employee, IdProofDocument, IdProofType, EmployeeStatus } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { useRouter, useParams } from "next/navigation";
import { addEmployee, updateEmployee, getEmployee, deleteEmployee, uploadEmployeeFile, deleteEmployeeIdProof, getNextEmployeeNumber, deleteEmployeeProfilePicture } from "@/data/employee-data";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import jsPDF from "jspdf";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/context/auth-context";
import { letterheadDataUri } from "@/lib/letterhead";

const idProofSchema = z.object({
    id: z.string(),
    type: z.enum(['Aadhar Card', 'PAN Card', 'Passport', 'Driving License'], { required_error: "Document type is required." }),
    url: z.string(),
    fileName: z.string(),
    file: z.instanceof(File).optional(),
});

const employeeSchema = z.object({
    firstName: z.string().min(1, "First name is required"),
    middleName: z.string().optional(),
    lastName: z.string().min(1, "Last name is required"),
    dateOfBirth: z.date({ required_error: "Date of birth is required." }),
    gender: z.enum(['Male', 'Female', 'Other'], { required_error: "Gender is required." }),
    fatherName: z.string().optional(),
    motherName: z.string().optional(),
    residentialAddress: z.string().optional(),
    photoURL: z.string().optional(),
    contactNumber: z.string().optional(),
    email: z.string().email({ message: "Invalid email address." }).optional().or(z.literal('')),
    employeeNumber: z.string().min(1, "Employee number is required"),
    jobTitle: z.string().min(1, "Job title is required"),
    dateOfJoining: z.date({ required_error: "Date of joining is required." }),
    referredBy: z.string().optional(),
    salary: z.coerce.number({ required_error: "Salary is required"}).min(0, "Salary cannot be negative").optional(),
    employeeStatus: z.enum(['Active', 'On Leave', 'Resigned', 'Draft', 'Pending Approval to Join']),
    accountHolderName: z.string().optional(),
    bankName: z.string().optional(),
    ifscCode: z.string().optional(),
    accountNumber: z.string().optional(),
    idProofs: z.array(idProofSchema),
});

type EmployeeFormValues = z.infer<typeof employeeSchema>;
const employeeStatuses: EmployeeStatus[] = ['Active', 'On Leave', 'Resigned', 'Draft', 'Pending Approval to Join'];


export default function EmployeeFormPage() {
    const router = useRouter();
    const params = useParams();
    const { userDetails } = useAuth();
    const { toast } = useToast();
    const id = params.id as string;
    const isEditMode = id !== 'add';

    const [employee, setEmployee] = React.useState<Employee | null>(null);
    const [loading, setLoading] = React.useState(isEditMode);
    const [isSaving, setIsSaving] = React.useState(false);
    const [isDeleting, setIsDeleting] = React.useState(false);
    const [isAlertOpen, setIsAlertOpen] = React.useState(false);
    const [profilePicFile, setProfilePicFile] = React.useState<File | null>(null);
    const [profilePicPreview, setProfilePicPreview] = React.useState<string | null>(null);
    const profilePicInputRef = React.useRef<HTMLInputElement>(null);
    
    const form = useForm<EmployeeFormValues>({
        resolver: zodResolver(employeeSchema),
        defaultValues: {
            firstName: '',
            middleName: '',
            lastName: '',
            dateOfBirth: undefined,
            gender: undefined,
            fatherName: '',
            motherName: '',
            residentialAddress: '',
            photoURL: '',
            contactNumber: '',
            email: '',
            employeeNumber: '',
            jobTitle: '',
            dateOfJoining: undefined,
            referredBy: '',
            salary: undefined,
            employeeStatus: 'Draft',
            accountHolderName: '',
            bankName: '',
            ifscCode: '',
            accountNumber: '',
            idProofs: [],
        }
    });

    const { fields: idProofFields, append: appendIdProof, remove: removeIdProof } = useFieldArray({
        control: form.control,
        name: "idProofs"
    });

    const fetchEmployeeData = React.useCallback(async () => {
            if (isEditMode) {
                setLoading(true);
                const data = await getEmployee(id);
                if (data) {
                    setEmployee(data);
                    form.reset({
                        ...data,
                        salary: data.salary ?? undefined,
                        dateOfBirth: new Date(data.dateOfBirth),
                        dateOfJoining: new Date(data.dateOfJoining),
                        idProofs: data.idProofs || [],
                    });
                } else {
                    toast({ title: "Error", description: "Employee not found.", variant: "destructive" });
                    router.push('/accounts/staff');
                }
            } else {
                const nextNumber = await getNextEmployeeNumber();
                form.setValue('employeeNumber', nextNumber);
            }
            setLoading(false);
        }, [id, isEditMode, router, toast, form]);


    React.useEffect(() => {
        fetchEmployeeData();
    }, [fetchEmployeeData]);

    const handleProfilePicChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            const file = e.target.files[0];
            setProfilePicFile(file);
            setProfilePicPreview(URL.createObjectURL(file));
        }
    };
    
    const handleDeleteProfilePic = async () => {
        if (employee) {
            await deleteEmployeeProfilePicture(employee);
            await updateEmployee(employee.id, { photoURL: '' });
            form.setValue('photoURL', '');
            setProfilePicFile(null);
            setProfilePicPreview(null);
            toast({ title: "Success", description: "Profile picture removed."});
        }
    }


    const onSubmit = async (data: EmployeeFormValues) => {
        setIsSaving(true);
        try {
            let finalData = { ...data };

            if (profilePicFile) {
                const employeeId = isEditMode ? id : `new_${data.employeeNumber}`;
                const { downloadUrl } = await uploadEmployeeFile(employeeId, profilePicFile, 'profile');
                finalData.photoURL = downloadUrl;
            }

            const uploadPromises = data.idProofs.map(async (proof, index) => {
                if (proof.file) {
                    const employeeId = isEditMode ? id : `new_${data.employeeNumber}`;
                    const { downloadUrl, fileName } = await uploadEmployeeFile(employeeId, proof.file, 'idProof', proof.id);
                    return { ...proof, url: downloadUrl, fileName, file: undefined };
                }
                return { ...proof, file: undefined };
            });
            const updatedProofs = await Promise.all(uploadPromises);

            const employeeData = {
                ...finalData,
                dateOfBirth: data.dateOfBirth.toISOString(),
                dateOfJoining: data.dateOfJoining.toISOString(),
                idProofs: updatedProofs,
            };

            if (isEditMode) {
                await updateEmployee(id, employeeData);
                toast({ title: "Success", description: "Employee details updated." });
                fetchEmployeeData();
            } else {
                const savedEmployee = await addEmployee(employeeData);
                toast({ title: "Success", description: "New employee draft saved." });
                router.push(`/accounts/staff/${savedEmployee.id}`);
            }
            router.refresh();
        } catch (error) {
            console.error("Failed to save employee", error);
            toast({ title: "Error", description: "Could not save employee details.", variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };
    
    const handleStatusUpdate = async (newStatus: EmployeeStatus) => {
        if (!isEditMode) return;
        setIsSaving(true);
        try {
            await updateEmployee(id, { employeeStatus: newStatus });
            toast({ title: "Status Updated", description: `Employee status changed to ${newStatus}.` });
            fetchEmployeeData();
        } catch (error) {
            console.error("Failed to update status", error);
            toast({ title: "Error", description: "Could not update status.", variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    }


    const handleRemoveIdProof = async (index: number) => {
        if (!isEditMode) {
            removeIdProof(index);
            return;
        }
        const proofToRemove = idProofFields[index];
        if (proofToRemove.url) {
            try {
                await deleteEmployeeIdProof(id, proofToRemove);
            } catch(e) {
                console.error("Failed to delete proof from storage", e);
                toast({ title: "Error", description: "Failed to delete old file from storage, but removing from record.", variant: "destructive" });
            }
        }
        removeIdProof(index);
    };


    const handleDelete = async () => {
        if (!isEditMode) return;
        setIsDeleting(true);
        try {
            await deleteEmployee(id);
            toast({ title: "Success", description: "Employee record deleted.", variant: "destructive"});
            router.push('/accounts/staff');
            router.refresh();
        } catch (error) {
            console.error("Failed to delete employee", error);
            toast({ title: "Error", description: "Could not delete employee.", variant: "destructive"});
        } finally {
            setIsDeleting(false);
            setIsAlertOpen(false);
        }
    };

    const formatSalary = (salary: number | undefined | null) => {
        if (salary === undefined || salary === null) return '';
        const formatter = new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0,
        });
        // Replace the symbol with "Rs."
        return formatter.format(salary).replace(/₹/g, 'Rs.');
    }

    const handleGeneratePdf = () => {
        const doc = new jsPDF({ compress: true });
        const data = form.getValues();
        const pageHeight = doc.internal.pageSize.height;
        const pageWidth = doc.internal.pageSize.width;
        const margin = 14;
        let y = 60; // Initial Y position after header

        // Add the letterhead background
        doc.addImage(letterheadDataUri, 'PNG', 0, 0, pageWidth, pageHeight);
        doc.setTextColor(0, 0, 0);

        // Subject
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.text("Subject: Joining Confirmation Letter", margin, y);
        y += 10;

        // Letter Body
        const fullName = `${data.firstName} ${data.middleName || ''} ${data.lastName}`.replace(/ +/g, ' ');
        const joiningDate = data.dateOfJoining ? format(data.dateOfJoining, 'PPP') : '[Joining Date]';
        const jobTitle = data.jobTitle || '[Job Title]';
        const salary = formatSalary(data.salary);

        const letterBody = [
            `Dear ${fullName},`,
            `We are pleased to confirm your joining as a ${jobTitle} at our factory in Rani, Guwahati, effective from ${joiningDate}.`,
            `Your starting monthly salary will be ${salary}, subject to deductions as per company policy and applicable laws. We look forward to your valuable contribution and wish you a successful career with us.`,
            `Welcome to the team!`
        ];

        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        
        const textLines = doc.splitTextToSize(letterBody.join('\n\n'), pageWidth - margin * 2);
        doc.text(textLines, margin, y);
        y += doc.getTextDimensions(textLines).h + 15;

        // Details Section
        const columnWidth = (pageWidth - 3 * margin) / 2;
        const column1X = margin;
        const column2X = margin + columnWidth + margin;

        let y1 = y;
        let y2 = y;

        const addSection = (title: string, details: Record<string, any>, col: 'left' | 'right' | 'full' = 'full') => {
            const startX = col === 'right' ? column2X : column1X;
            let currentY = col === 'right' ? y2 : y1;
            const endX = col === 'full' ? pageWidth - margin : startX + columnWidth;
            const labelX = startX + 2;
            const valueX = startX + 40;
            
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text(title, startX, currentY);
            currentY += 2;
            doc.setLineWidth(0.5);
            doc.line(startX, currentY, endX, currentY);
            currentY += 8;
            
            doc.setFontSize(10);
            Object.entries(details).forEach(([key, value]) => {
                if (value || value === 0) {
                    let displayValue = String(value);
                     if (key.toLowerCase().includes('salary')) {
                        displayValue = formatSalary(Number(value));
                    }
                    doc.setFont('helvetica', 'bold');
                    doc.text(`${key}:`, labelX, currentY);
                    doc.setFont('helvetica', 'normal');
                    doc.text(displayValue, valueX, currentY);
                    currentY += 7;
                }
            });
            currentY += 5;

            if (col === 'right') y2 = currentY;
            else y1 = currentY;
        };

        addSection("Personal Details", {
            "First Name": data.firstName,
            "Middle Name": data.middleName,
            "Last Name": data.lastName,
            "Date of Birth": data.dateOfBirth ? format(data.dateOfBirth, 'PPP') : '',
            "Gender": data.gender,
            "Father's Name": data.fatherName,
            "Mother's Name": data.motherName,
            "Residential Address": data.residentialAddress,
        }, 'left');

        addSection("Employment Details", {
            "Employee Number": data.employeeNumber,
            "Job Title": data.jobTitle,
            "Date of Joining": data.dateOfJoining ? format(data.dateOfJoining, 'PPP') : '',
            "Referred By": data.referredBy,
            "Salary": data.salary,
        }, 'right');

        y = Math.max(y1, y2);
        y1 = y;
        
        addSection("Bank Details", {
            "Name as per Bank": data.accountHolderName,
            "Bank Name": data.bankName,
            "IFSC Code": data.ifscCode,
            "Account Number": data.accountNumber,
        }, 'full');
        y = y1;


        y = pageHeight - 30;
        doc.setFont('helvetica', 'normal');
        doc.text("Signature:", margin, y);
        doc.line(35, y, 90, y);
        doc.text("Date:", 120, y);
        doc.line(130, y, 190, y);
        
        doc.save(`${data.firstName}_${data.lastName}_Joining_Form.pdf`);
    };

    if (loading) {
        return (
            <MainLayout>
                <div className="flex justify-center items-center h-full">
                    <Loader2 className="h-8 w-8 animate-spin" />
                </div>
            </MainLayout>
        );
    }
    
    return (
        <MainLayout>
            <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This action cannot be undone. This will permanently delete the employee record for {employee?.firstName} {employee?.lastName}.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90" disabled={isDeleting}>
                             {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                    <div className="flex items-center justify-between">
                        <PageHeader
                            title={isEditMode ? "Edit Employee" : "Add New Employee"}
                            description="Fill in the details below."
                        />
                        <div className="flex gap-2">
                             <Button asChild variant="outline">
                                <Link href="/accounts/staff">
                                    <ArrowLeft />
                                    <span>Back</span>
                                </Link>
                            </Button>
                            {isEditMode && (
                                <>
                                    <Button type="button" variant="destructive" onClick={() => setIsAlertOpen(true)} disabled={isDeleting}>
                                        <Trash2/>
                                        <span>Delete</span>
                                    </Button>
                                    <Button type="button" variant="secondary" onClick={handleGeneratePdf}>
                                        <FileText />
                                        <span>Generate Form</span>
                                    </Button>
                                </>
                            )}
                            {isEditMode && employee?.employeeStatus === 'Draft' && (
                                <Button type="button" onClick={() => handleStatusUpdate('Pending Approval to Join')} disabled={isSaving}>
                                    {isSaving ? <Loader2 className="animate-spin" /> : <Send />}
                                    <span>Request for Approval</span>
                                </Button>
                            )}
                             {isEditMode && employee?.employeeStatus === 'Pending Approval to Join' && userDetails?.role === 'Admin' && (
                                <Button type="button" onClick={() => handleStatusUpdate('Active')} disabled={isSaving} className="bg-green-600 hover:bg-green-700">
                                    {isSaving ? <Loader2 className="animate-spin" /> : <CheckCircle />}
                                    <span>Approve</span>
                                </Button>
                            )}
                             <Button type="submit" disabled={isSaving}>
                                {isSaving ? <Loader2 className="animate-spin" /> : <Save />}
                                <span>{isEditMode ? 'Save Changes' : 'Save as Draft'}</span>
                            </Button>
                        </div>
                    </div>

                    <Card>
                        <CardHeader>
                            <CardTitle>Personal Details</CardTitle>
                        </CardHeader>
                        <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            <div className="lg:col-span-3 flex flex-col md:flex-row items-center gap-6">
                                <Avatar className="h-24 w-24">
                                    <AvatarImage src={profilePicPreview || form.getValues('photoURL')} />
                                    <AvatarFallback>{form.getValues('firstName')?.charAt(0)}{form.getValues('lastName')?.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <div className="space-y-2">
                                     <Input type="file" ref={profilePicInputRef} className="hidden" accept="image/*" onChange={handleProfilePicChange} />
                                     <Button type="button" onClick={() => profilePicInputRef.current?.click()}><Upload className="mr-2 h-4 w-4" />Change Picture</Button>
                                     {form.getValues('photoURL') && <Button type="button" variant="destructive" size="sm" onClick={handleDeleteProfilePic}>Remove</Button>}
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
                             <FormField control={form.control} name="email" render={({ field }) => (
                                <FormItem><FormLabel>Email Address (Optional)</FormLabel><FormControl><Input type="email" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="dateOfBirth" render={({ field }) => (
                                <FormItem className="flex flex-col"><FormLabel>Date of Birth</FormLabel>
                                <Popover><PopoverTrigger asChild><FormControl>
                                    <Button variant="outline" className={cn("pl-3 text-left font-normal", !field.value && "text-muted-foreground")}>
                                        {field.value ? format(field.value, "PPP") : <span>Pick a date</span>}
                                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                    </Button>
                                </FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start">
                                    <Calendar mode="single" selected={field.value} onSelect={field.onChange} disabled={(date) => date > new Date() || date < new Date("1900-01-01")} initialFocus />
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

                     <Card>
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
                                    <Select onValueChange={field.onChange} value={field.value} disabled={field.value === 'Draft' || field.value === 'Pending Approval to Join'}>
                                        <FormControl><SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger></FormControl>
                                        <SelectContent>
                                            {employeeStatuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                        </SelectContent>
                                    </Select><FormMessage /></FormItem>
                                )} />
                            )}
                             <FormField control={form.control} name="dateOfJoining" render={({ field }) => (
                                <FormItem className="flex flex-col"><FormLabel>Date of Joining</FormLabel>
                                <Popover><PopoverTrigger asChild><FormControl>
                                    <Button variant="outline" className={cn("pl-3 text-left font-normal", !field.value && "text-muted-foreground")}>
                                        {field.value ? format(field.value, "PPP") : <span>Pick a date</span>}
                                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                    </Button>
                                </FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start">
                                    <Calendar mode="single" selected={field.value} onSelect={field.onChange} disabled={(date) => date > new Date()} initialFocus />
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

                     <Card>
                        <CardHeader>
                            <CardTitle>Bank Details</CardTitle>
                        </CardHeader>
                        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
                           <FormField control={form.control} name="accountHolderName" render={({ field }) => (
                                <FormItem><FormLabel>Name as per Bank (Optional)</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="bankName" render={({ field }) => (
                                <FormItem><FormLabel>Bank Name (Optional)</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="ifscCode" render={({ field }) => (
                                <FormItem><FormLabel>IFSC Code (Optional)</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="accountNumber" render={({ field }) => (
                                <FormItem><FormLabel>Account Number (Optional)</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Identification Proof</CardTitle>
                                <CardDescription>Add one or more identification documents.</CardDescription>
                            </div>
                            <Button type="button" size="sm" onClick={() => appendIdProof({ id: `new_${Date.now()}`, type: 'Aadhar Card', url: '', fileName: '', file: undefined })}>
                                <PlusCircle className="mr-2 h-4 w-4" /> Add Document
                            </Button>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {idProofFields.length === 0 && (
                                <div className="text-center text-muted-foreground p-4">No documents added.</div>
                            )}
                            {idProofFields.map((field, index) => (
                                <div key={field.id} className="p-4 border rounded-lg space-y-4 relative">
                                    <Button type="button" variant="ghost" size="icon" className="absolute top-1 right-1" onClick={() => handleRemoveIdProof(index)}>
                                        <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <FormField
                                            control={form.control}
                                            name={`idProofs.${index}.type`}
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Document Type</FormLabel>
                                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                                        <FormControl><SelectTrigger><SelectValue placeholder="Select a document type" /></SelectTrigger></FormControl>
                                                        <SelectContent>
                                                            {['Aadhar Card', 'PAN Card', 'Passport', 'Driving License'].map(type => <SelectItem key={type} value={type}>{type}</SelectItem>)}
                                                        </SelectContent>
                                                    </Select>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name={`idProofs.${index}.file`}
                                            render={({ field: { onChange, ...fieldProps} }) => (
                                                 <FormItem>
                                                    <FormLabel>Upload Document</FormLabel>
                                                    <FormControl>
                                                        <Input type="file" onChange={(e) => onChange(e.target.files?.[0])} accept="image/*,.pdf" value={undefined} {...fieldProps} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </div>
                                    {field.url && (
                                        <div className="flex items-center gap-2">
                                            <File className="h-4 w-4 text-muted-foreground" />
                                            <span className="text-sm text-muted-foreground">Current:</span>
                                            <Button asChild variant="link" size="sm" className="p-0 h-auto">
                                                <Link href={field.url} target="_blank" rel="noopener noreferrer">
                                                    {field.fileName} <Download className="ml-2 h-3 w-3" />
                                                </Link>
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </CardContent>
                    </Card>
                </form>
            </Form>
        </MainLayout>
    );
}


    