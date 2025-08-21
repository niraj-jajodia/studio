
"use client";

import * as React from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Loader2 } from "lucide-react";
import jsPDF from "jspdf";
import { format } from "date-fns";
import { useRouter, useParams } from "next/navigation";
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
import { Form } from "@/components/ui/form";
import { Employee, EmployeeStatus } from "@/lib/types";
import { EmployeeFormValues, employeeSchema } from "@/lib/employee-schema";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import { addEmployee, updateEmployee, getEmployee, deleteEmployee, uploadEmployeeFile, deleteEmployeeIdProof, getNextEmployeeNumber, deleteEmployeeProfilePicture } from "@/data/employee-data";
import { letterheadDataUri } from "@/lib/letterhead";
import { EmployeeFormActions } from "@/components/employees/employee-form-actions";
import { EmployeeFormPersonalDetails } from "@/components/employees/employee-form-personal-details";
import { EmployeeFormEmploymentDetails } from "@/components/employees/employee-form-employment-details";
import { EmployeeFormBankDetails } from "@/components/employees/employee-form-bank-details";
import { EmployeeFormIdProof } from "@/components/employees/employee-form-id-proof";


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
                        <EmployeeFormActions
                            isEditMode={isEditMode}
                            isSaving={isSaving}
                            isDeleting={isDeleting}
                            employeeStatus={employee?.employeeStatus}
                            userRole={userDetails?.role}
                            onDelete={() => setIsAlertOpen(true)}
                            onGeneratePdf={handleGeneratePdf}
                            onStatusUpdate={handleStatusUpdate}
                        />
                    </div>

                    <EmployeeFormPersonalDetails
                        form={form}
                        profilePicPreview={profilePicPreview}
                        profilePicInputRef={profilePicInputRef}
                        onProfilePicChange={handleProfilePicChange}
                        onDeleteProfilePic={handleDeleteProfilePic}
                    />

                    <EmployeeFormEmploymentDetails
                        form={form}
                        isEditMode={isEditMode}
                    />
                    
                    <EmployeeFormBankDetails form={form} />

                    <EmployeeFormIdProof
                        control={form.control}
                        fields={idProofFields}
                        onAppend={() => appendIdProof({ id: `new_${Date.now()}`, type: 'Aadhar Card', url: '', fileName: '', file: undefined })}
                        onRemove={handleRemoveIdProof}
                    />
                </form>
            </Form>
        </MainLayout>
    );
}
