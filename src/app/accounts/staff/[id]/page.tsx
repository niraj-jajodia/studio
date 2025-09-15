

"use client";

import * as React from "react";
import * as z from "zod";
import { useForm, useFieldArray, FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Loader2, Copy, AlertTriangle } from "lucide-react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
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
import {
    Dialog,
    DialogContent,
    DialogDescription as DialogDescriptionComponent,
    DialogFooter as DialogFooterComponent,
    DialogHeader as DialogHeaderComponent,
    DialogTitle as DialogTitleComponent
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { Employee, EmployeeStatus, IdProofDocument, UserRole, ProductConfig } from "@/lib/types";
import { EmployeeFormValues, employeeSchema } from "@/lib/employee-schema";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import { addEmployee, updateEmployee, getEmployee, deleteEmployee, uploadEmployeeFile, deleteEmployeeIdProof, getNextEmployeeNumber, deleteEmployeeProfilePicture } from "@/data/employee-data";
import { getProductConfig } from "@/data/firebase-data";
import { EmployeeFormActions } from "@/components/employees/employee-form-actions";
import { EmployeeFormPersonalDetails } from "@/components/employees/employee-form-personal-details";
import { EmployeeFormEmploymentDetails } from "@/components/employees/employee-form-employment-details";
import { EmployeeFormBankDetails } from "@/components/employees/employee-form-bank-details";
import { EmployeeFormIdProof } from "@/components/employees/employee-form-id-proof";
import { format } from "date-fns";


export default function EmployeeFormPage() {
    const router = useRouter();
    const params = useParams();
    const { userDetails, setIsNavigating } = useAuth();
    const { toast } = useToast();
    const id = params.id as string;
    const isEditMode = id !== 'add';

    const [employee, setEmployee] = React.useState<Employee | null>(null);
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [loading, setLoading] = React.useState(isEditMode);
    const [isSaving, setIsSaving] = React.useState(false);
    const [isDeleting, setIsDeleting] = React.useState(false);
    const [isAlertOpen, setIsAlertOpen] = React.useState(false);
    const [profilePicFile, setProfilePicFile] = React.useState<File | null>(null);
    const [profilePicPreview, setProfilePicPreview] = React.useState<string | null>(null);
    const profilePicInputRef = React.useRef<HTMLInputElement>(null);
    const [isGeneratingCard, setIsGeneratingCard] = React.useState(false);
    const [isGeneratingForm, setIsGeneratingForm] = React.useState(false);
    const [isGeneratingResignationForm, setIsGeneratingResignationForm] = React.useState(false);
    const [isDobPickerOpen, setIsDobPickerOpen] = React.useState(false);
    const [isDojPickerOpen, setIsDojPickerOpen] = React.useState(false);
    const [errorDetails, setErrorDetails] = React.useState<string | null>(null);
    const [idCardError, setIdCardError] = React.useState<string | null>(null);
    
    const form = useForm<EmployeeFormValues>({
        resolver: zodResolver(employeeSchema),
        defaultValues: {
            firstName: '',
            middleName: '',
            lastName: '',
            locale: 'Local',
            employmentType: 'Permanent',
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
            setLoading(true);
            const pConfig = await getProductConfig();
            setProductConfig(pConfig);

            if (isEditMode) {
                const data = await getEmployee(id);
                if (data) {
                    setEmployee(data);
                    form.reset({
                        ...data,
                        salary: data.salary ?? undefined,
                        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
                        dateOfJoining: data.dateOfJoining ? new Date(data.dateOfJoining) : undefined,
                        idProofs: data.idProofs || [],
                        email: data.email || '',
                    });
                } else {
                    toast({ title: "Error", description: "Employee not found.", variant: "destructive" });
                    router.push('/accounts/staff');
                }
            } else {
                const nextNumber = await getNextEmployeeNumber();
                form.setValue('employeeNumber', nextNumber);
                form.setValue('employeeStatus', 'Draft');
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


    const onFormError = (errors: FieldErrors<EmployeeFormValues>) => {
        const firstErrorField = Object.keys(errors)[0];
        if (firstErrorField) {
            const element = document.getElementsByName(firstErrorField)[0];
            if (element) {
                element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                toast({
                    title: "Invalid Form",
                    description: "Please correct the highlighted errors.",
                    variant: "destructive",
                });
            }
        }
    };


    const onSubmit = async (data: EmployeeFormValues) => {
        setIsSaving(true);
        setErrorDetails(null);
        try {
            let finalData = { ...data };

            if (profilePicFile) {
                const employeeId = isEditMode ? id : `new_${data.employeeNumber}`;
                const { downloadUrl } = await uploadEmployeeFile(employeeId, profilePicFile, 'profile');
                finalData.photoURL = downloadUrl;
            }

            const uploadPromises = data.idProofs.map(async (proof) => {
                 let updatedProof: Omit<IdProofDocument, 'file'> = {
                    id: proof.id,
                    type: proof.type,
                    url: proof.url,
                    fileName: proof.fileName,
                };
    
                if (proof.file) {
                    const employeeId = isEditMode ? id : `new_${data.employeeNumber}`;
                    const { downloadUrl, fileName } = await uploadEmployeeFile(employeeId, proof.file, 'idProof', proof.id);
                    updatedProof.url = downloadUrl;
                    updatedProof.fileName = fileName;
                }
                
                return updatedProof;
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
        } catch (error: any) {
            console.error("Failed to save employee", error);
            const errorMessage = error.code === 'auth/email-already-in-use'
                ? "This email address is already in use by another account."
                : (error.message || "Could not save employee details.");
            setErrorDetails(errorMessage);
        } finally {
            setIsSaving(false);
        }
    };
    
    const handleStatusUpdate = async (newStatus: EmployeeStatus) => {
        if (!isEditMode) return;
        setIsSaving(true);
        try {
            // First, ensure the latest form data is saved before changing status
            const isValid = await form.trigger();
            if (!isValid) {
                 toast({ title: "Invalid Form", description: "Please correct the errors before submitting.", variant: "destructive" });
                 onFormError(form.formState.errors);
                 setIsSaving(false);
                 return;
            }
            
            await onSubmit(form.getValues());

            // Then, update the status
            await updateEmployee(id, { employeeStatus: newStatus });
            toast({ title: "Status Updated", description: `Employee status changed to ${newStatus}.` });
            fetchEmployeeData(); // Refresh data to show new status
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
        const proofToRemove = idProofFields[index] as IdProofDocument;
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
    
    const handleGenerateJoiningForm = async () => {
        setIsGeneratingForm(true);
        
        try {
            const { default: jsPDF } = await import('jspdf');
            
            const data = form.getValues();
            const doc = new jsPDF({ compress: true });

            // Letterhead
            doc.addImage("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAEJIAABdwCAYAAAD5eE+MAAAACXBIWXMAAE7lAABO5QHh1TXSAAAE52lUWHRYTUw6Y29tLmFkb2JlLnhtcAAAAAAAPD94cGFja2V0IGJlZ2luPSfvu78nIGlkPSdXNU0wTXBDZWhpSHpyZVN6TlRjemtjOWQnPz4KPHg6eG1wbWV0YSB4bWxuczp4PSdhZG9iZTpuczptZXRhLyc+CjxyZGY6UkRGIHhtbG5zOnJkZj0naHR0cDovL3d3dy53My5vcmcvMTk5OS8wMi8yMi1yZGYtc3ludGF4LW5zIyc+CgogPHJkZjpEZXNjcmlwdGlvbiByZGY6YWJvdXQ9JycKICB4bWxuczpBdHRyaWI9J2h0dHA6Ly9ucy5hdHRyaWJ1dGlvbi5jb20vYWRzLzEuMC8nPgogIDxBdHRyaWI6QWRzPgogICA8cmRmOlNlcT4KICAgIDxyZGY6bGkgcmRmOnBhcnNlVHlwZT0nUmVzb3VyY2UnPgogICAgIDxBdHRyaWI6Q3JlYXRlZD4yMDI1LTA4LTIxPC9BdHRyaWI6Q3JlYXRlZD4KICAgICA8QXR0cmliOkV4dElkPjc0NDQ4NGY4LWRiNWUtNDI4Ny1hZmZmLTU2MDI2YjAzMDVlMjwvQXR0cmliOkV4dElkPgogICAgIDxBdHRyaWI6RmJJZD41MjUyNjU5MTQxNzk1ODA8L0F0dHJpYjpGYklkPgogICAgIDxBdHRyaWI6VG91Y2hUeXBlPjI8L0F0dHJpYjpUb3VjaFR5cGU+CiAgICA8L3JkZjpsaT4KICAgPC9yZGY6U2VxPgogIDwvQXR0cmliOkFkcz4KIDwvcmRmOkRlc2NyaXB0aW9uPgoKIDxyZGY6RGVzY3JpcHRpb24gcmRmOmFib3V0PScnCiAgeG1sbnM6ZGM9J2h0dHA6Ly9wdXJsLm9yZy9kYy9lbGVtZW50cy8xLjEvJz4KICA8ZGM6dGl0bGU+CiAgIDxyZGY6QWx0PgogICAgPHJkZjpsaSB4bWw6bGFuZz0neC1kZWZhdWx0Jz5Db3B5IG9mIEpVUG9seW1lciBMZXR0ZXJoZWFkIC0gNDwvcmRmOmxpPgogICA8L3JkZjpBbHQ+CiAgPC9kYzp0aXRsZT4KIDwvcmRmOkRlc2NyaXB0aW9uPgoKIDxyZGY6RGVzY3JpcHRpb24gcmRmOmFib3V0PScnCiAgeG1sbnM6cGRmPSdodHRwOi8vbnMuYWRvYmUuY29tL3BkZi8xLjMvJz4KICA8cGRmOkF1dGhvcj5OaXJhaiBKYWpvZGlhPC9wZGY6QXV0aG9yPgogPC9yZGY6RGVzY3JpcHRpb24+CgogPHJkZjpEZXNjcmlwdGlvbiByZGY6YWJvdXQ9JycKICB4bWxuczp4bXA9J2h0dHA6Ly9ucy5hZG9iZS5jb20veGFwLzEuMC8nPgogIDx4bXA6Q3JlYXRvclRvb2w+Q2FudmEgKFJlbmRlcmVyKSBkb2M9REFHbmxUa2V4MVkgdXNlcj1VQUR2bWNVNE5FZyBicmFuZD1CQUR2bWFVSU5kbyB0ZW1wbGF0ZT1NaW5pbWFsaXN0IEJ1c2luZXNzIExldHRlcmhlYWQ8L3htcDpDcmVhdG9yVG9vbD4KIDwvcmRmOkRlc2NyaXB0aW9uPgo8L3JkZjpSREY+CjwveDp4bXBtZXRhPgo8P3hwYWNrZXQgZW5kPSdyJz8+ttW6NQAGOWdJREFUeJzs3AENACEQwLDn/Xs+TJAQllbBFGzNzHwAAAAAAAAAAAAAAAAAAAAAPO+/HQAAAAAAAAAAAAAAAAAAAADAGUYSAAAAAAAAAAAAAAAAAAAAABFGEgAAAAAAAAAAAAAAAAAAAAARRhIAAAAAAAAAAAAAAAAAAAAAEUYSAAAAAAAAAAAAAAAAAAAAABFGEgAAAAAAAAAAAAAAAAAAAAARRhIAAAAAAAAAAAAAAAAAAAAAEUYSAAAAAAAAAAAAAAAAAAAAABFGEgAAAAAAAAAAAAAAAAAAAAARRhIAAAAAAAAAAAAAAAAAAAAAEUYSAAAAAAAAAAAAAAAAAAAAABFGEgAAAAAAAAAAAAAAAAAAAAARRhIAAAAAAAAAAAAAAAAAAAAAEUYSAAAAAAAAAAAAAAAAAAAAABEbAAD//+zcgQwAAADAIH/re3wFkkgCAAAAAAAAAAAAAAAAAAAAYEIkAQAAAAAAAAAAAAAAAAAAADAhkgAAAAAAAAAAAAAAAAAAAACYEEkAAAAAAAAAAAAAAAAAAAAATIgkAAAAAAAAAAAAAAAAAAAAACZEEgAAAAAAAAAAAAAAAAAAAAATIgkAAAAAAAAAAAAAAAAAAACACZEEAAAAAAAAAAAAAAAAAAAAwIRIAgAAAAAAAAAAAAAAAAAAAGBCJAEAAAAAAAAAAAAAAAAAAAAwIZIAAAAAAAAAAAAAAAAAAAAAmBBJAAAAAAAAAAAAAAAAAAAAAEyIJAAAAAAAAAAAAAAAAAAAAAAmRBIAAAAAAAAAAAAAAAAAAAAAEyIJAAAAAAAAAAAAAAAAAAAAgIkAAAD//+zcgQwAAADAIH/re3wFkkgCAAAAAAAAAAAAAAAAAAAAYEIkAQAAAAAAAAAAAAAAAAAAADAhkgAAAAAAAAAAAAAAAAAAAACYEEkAAAAAAAAAAAAAAAAAAAAATIgkAAAAAAAAAAAAAAAAAAAAACZEEgAAAAAAAAAAAAAAAAAAAAATIgkAAAAAAAAAAAAAAAAAAACACZEEAAAAAAAAAAAAAAAAAAAAwIRIAgAAAAAAAAAAAAAAAAAAAGBCJAEAAAAAAAAAAAAAAAAAAAAwIZIAAAAAAAAAAAAAAAAAAAAAmBBJAAAAAAAAAAAAAAAAAAAAAEyIJAAAAAAAAAAAAAAAAAAAAAAmRBIAAAAAAAAAAAAAAAAAAAAAEyIJAAAAAAAAAAAAAAAAAAAAgAmRBAAAAAAAAAAAAAAAAAAAAMBEAAAA///s3IEMAAAAwCB/63t8BZJIAgAAAAAAAAAAAAAAAAAAAGBCJAEAAAAAAAAAAAAAAAAAAAAwIZIAAAAAAAAAAAAAAAAAAAAAmBBJAAAAAAAAAAAAAAAAAAAAAEyIJAAAAAAAAAAAAAAAAAAAAAAmRBIAAAAAAAAAAAAAAAAAAAAAEyIJAAAAAAAAAAAAAAAAAAAAgAmRBAAAAAAAAAAAAAAAAAAAAMCESAIAAAAAAAAAAAAAAAAAAABgQiQBAAAAAAAAAAAAAAAAAAAAMCGSAAAAAAAAAAAAAAAAAAAAAJgQSQAAAAAAAAAAAAAAAAAAAABMiCQAAAAAAAAAAAAAAAAAAAAAJkQSAAAAAAAAAAAAAAAAAAAAABMiCQAAAAAAAAAAAAAAAAAAAIAJkQQAAAAAAAAAAAAAAAAAAADARAAAAP//7NyBDAAAAMAgf+t7fAWSSAIAAAAAAAAAAAAAAAAAAABgQiQBAAAAAAAAAAAAAAAAAAAAMCGSAAAAAAAAAAAAAAAAAAAAAJgQSQAAAAAAAAAAAAAAAAAAAABMiCQAAAAAAAAAAAAAAAAAAAAAJkQSAAAAAAAAAAAAAAAAAAAAABMiCQAAAAAAAAAAAAAAAAAAAIAJkQQAAAAAAAAAAAAAAAAAAADAhEgCAAAAAAAAAAAAAAAAAAAAYEIkAQAAAAAAAAAAAAAAAAAAADAhkgAAAAAAAAAAAAAAAAAAAACYEEkAAAAAAAAAAAAAAAAAAAAATIgkAAAAAAAAAAAAAAAAAAAAACZEEgAAAAAAAAAAAAAAAAAAAAATIgkAAAAAAAAAAAAAAAAAAACAiQAAAP//7NyBDAAAAMAgf+t7fAWSSAIAAAAAAAAAAAAAAAAAAABgQiQBAAAAAAAAAAAAAAAAAAAAMCGSAAAAAAAAAAAAAAAAAAAAAJgQSQAAAAAAAAAAAAAAAAAAAABMiCQAAAAAAAAAAAAAAAAAAAAAJkQSAAAAAAAAAAAAAAAAAAAAABMiCQAAAAAAAAAAAAAAAAAAAIAJkQQAAAAAAAAAAAAAAAAAAADAhEgCAAAAAAAAAAAAAAAAAAAAYEIkAQAAAAAAAAAAAAAAAAAAADAhkgAAAAAAAAAAAAAAAAAAAACYEEkAAAAAAAAAAAAAAAAAAAAATIgkAAAAAAAAAAAAAAAAAAAAACZEEgAAAAAAAAAAAAAAAAAAAAATIgkAAAAAAAAAAAAAAAAAAACACZEEAAAAAAAAAAAAAAAAAAAAwEQAAAD//+zcgQwAAADAIH/re3wFkkgCAAAAAAAAAAAAAAAAAAAAYEIkAQAAAAAAAAAAAAAAAAAAADAhkgAAAAAAAAAAAAAAAAAAAACYEEkAAAAAAAAAAAAAAAAAAAAATIgkAAAAAAAAAAAAAAAAAAAAACZEEgAAAAAAAAAAAAAAAAAAAAATIgkAAAAAAAAAAAAAAAAAAACACZEEAAAAAAAAAAAAAAAAAAAAwIRIAgAAAAAAAAAAAAAAAAAAAGBCJAEAAAAAAAAAAAAAAAAAAAAwIZIAAAAAAAAAAAAAAAAAAAAAmBBJAAAAAAAAAAAAAAAAAAAAAEyIJAAAAAAAAAAAAAAAAAAAAAAmRBIAAAAAAAAAAAAAAAAAAAAAEyIJAAAAAAAAAAAAAAAAAAAAgIkAAAD//+zcgQwAAADAIH/re3wFkkgCAAAAAAAAAAAAAAAAAAAAYEIkAQAAAAAAAAAAAAAAAAAAADAhkgAAAAAAAAAAAAAAAAAAAACYEEkAAAAAAAAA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",'PNG', 0, 0, 210, 297);
    
            // ----- Introduction Section -----
            let y = 65;
            const leftMargin = 15;
            const rightMargin = 115;
            const pageRightMargin = 210 - leftMargin;
            const lineHeight = 6;
            
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(12);
            doc.text("Subject: Joining Confirmation Letter", leftMargin, y);
            y += lineHeight * 2;
    
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(11);
            const fullName = `${data.firstName} ${data.middleName || ''} ${data.lastName}`.trim();
            doc.text(`Dear ${fullName},`, leftMargin, y);
            y += lineHeight * 2;
    
            const introParagraph1 = `We are pleased to confirm your joining as a ${data.jobTitle} at our factory in Rani, Guwahati, effective from ${format(data.dateOfJoining, 'PPP')}.`;
            const introLines1 = doc.splitTextToSize(introParagraph1, pageRightMargin - leftMargin);
            doc.text(introLines1, leftMargin, y);
            y += introLines1.length * lineHeight;
            y += lineHeight;

            if (data.salary) {
                const introParagraph2 = `Your starting monthly salary will be Rs. ${data.salary.toLocaleString()}/-, subject to deductions as per company policy and applicable laws. We look forward to your valuable contribution and wish you a successful career with us.`;
                const introLines2 = doc.splitTextToSize(introParagraph2, pageRightMargin - leftMargin);
                doc.text(introLines2, leftMargin, y);
                y += introLines2.length * lineHeight;
            }
            y += lineHeight * 2;

            // ----- Details Section -----
            doc.setFontSize(10);
            let yCol1 = y;
            let yCol2 = y;
    
            const addSection = (title: string, column: 'left' | 'right') => {
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(11);
                const x = column === 'left' ? leftMargin : rightMargin;
                let currentY = column === 'left' ? yCol1 : yCol2;
                doc.text(title, x, currentY);
                doc.line(x, currentY + 1, x + 80, currentY + 1);
                currentY += lineHeight * 1.5;
                doc.setFontSize(10);
                 if (column === 'left') yCol1 = currentY; else yCol2 = currentY;
            };

            const addField = (label: string, value: string | undefined, column: 'left' | 'right') => {
                if (!value) return;
                const xLabel = column === 'left' ? leftMargin : rightMargin;
                const xValue = xLabel + 35;
                let currentY = column === 'left' ? yCol1 : yCol2;

                doc.setFont('helvetica', 'bold');
                doc.text(`${label}:`, xLabel, currentY);
                doc.setFont('helvetica', 'normal');
                doc.text(value, xValue, currentY);
                currentY += lineHeight;
                 if (column === 'left') yCol1 = currentY; else yCol2 = currentY;
            };

            // Column 1: Personal Details
            addSection("Personal Details", 'left');
            addField("Date of Birth", format(data.dateOfBirth, 'PPP'), 'left');
            addField("Gender", data.gender, 'left');
            addField("Contact", data.contactNumber, 'left');
            addField("Father's Name", data.fatherName, 'left');
            addField("Mother's Name", data.motherName, 'left');
            
            const addressLines = doc.splitTextToSize(data.residentialAddress || '', 55);
            if (data.residentialAddress) {
                doc.setFont('helvetica', 'bold');
                doc.text("Address:", leftMargin, yCol1);
                doc.setFont('helvetica', 'normal');
                doc.text(addressLines, leftMargin + 35, yCol1);
                yCol1 += addressLines.length * lineHeight;
            }
            

            // Column 2: Employment & Bank Details
            addSection("Employment Details", 'right');
            addField("Employee No", data.employeeNumber, 'right');
            addField("Referred By", data.referredBy, 'right');
            yCol2 += lineHeight; 

            if (data.bankName || data.accountNumber) {
                addSection("Bank Details", 'right');
                addField("Acc. Holder", data.accountHolderName, 'right');
                addField("Bank Name", data.bankName, 'right');
                addField("Acc. Number", data.accountNumber, 'right');
                addField("IFSC Code", data.ifscCode, 'right');
            }

            // Move final Y position to the bottom of the longest column
            y = Math.max(yCol1, yCol2) + lineHeight * 3;
            
            // ----- Closing -----
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(11);
            doc.text("Welcome to the team!", leftMargin, y);
            y += lineHeight * 4;

            doc.setFontSize(10);
            doc.line(leftMargin, y, leftMargin + 60, y);
            doc.line(rightMargin, y, rightMargin + 60, y);
            y += 5;
            doc.setFont('helvetica', 'bold');
            doc.text("Employee's Signature", leftMargin, y);
            doc.text("For JU POLYMERS", rightMargin, y);
    
            doc.save(`JoiningForm-${data.employeeNumber}-${data.firstName}.pdf`);
    
        } catch (error) {
            console.error("PDF generation failed", error);
            toast({ title: "Error", description: "Could not generate PDF.", variant: "destructive"});
        } finally {
            setIsGeneratingForm(false);
        }
    };


    const handleGenerateIdCard = async () => {
        setIsGeneratingCard(true);
        setIdCardError(null);
        const data = form.getValues();

        const loadImage = (src: string): Promise<HTMLImageElement> => {
            return new Promise((resolve, reject) => {
                const img = new Image();
                img.onload = () => resolve(img);
                img.onerror = (e) => {
                    console.error("Image failed to load:", src, e);
                    reject(new Error(`Failed to load image from ${src}. This may be a CORS issue if the image is from another domain.`));
                };
                
                 fetch(src, { mode: 'no-cors' })
                 .then(response => {
                     return response.blob();
                 })
                 .then(blob => {
                     const objectURL = URL.createObjectURL(blob);
                     img.src = objectURL;
                 })
                 .catch(error => {
                     console.error('Fetch with no-cors failed, falling back to direct src:', error);
                     // Fallback to direct assignment which might still be blocked by CORS
                     // but is the last resort.
                     img.src = src;
                 });
            });
        };


        try {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                setIdCardError("Canvas not supported by your browser.");
                setIsGeneratingCard(false);
                return;
            }
            const logoUrl = "https://img1.wsimg.com/isteam/ip/e9d35c00-7097-44c7-b6ce-a35f0a588585/Logo-9619b9d.png";
            const photoUrl = data.photoURL || 'https://placehold.co/400x400.png';
            
            const [logoImg, profilePicImg] = await Promise.all([
                loadImage(logoUrl),
                loadImage(photoUrl)
            ]);

            const cardWidth = 600;
            const cardHeight = 950;
            const primaryColor = "#004A99";
            const secondaryColor = "#6c757d";

            canvas.width = cardWidth;
            canvas.height = cardHeight;

            // --- Drawing Logic ---
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, cardWidth, cardHeight);

            // Header Shapes
            ctx.fillStyle = primaryColor;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(cardWidth, 0);
            ctx.lineTo(cardWidth, 60);
            ctx.lineTo(0, 110);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = secondaryColor;
            ctx.beginPath();
            ctx.moveTo(0, 120);
            ctx.lineTo(cardWidth, 70);
            ctx.lineTo(cardWidth, 90);
            ctx.lineTo(0, 140);
            ctx.closePath();
            ctx.fill();
            
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 145, cardWidth, 5);

            // Footer Shapes
            const footerY = 820;
            ctx.fillStyle = primaryColor;
            ctx.beginPath();
            ctx.moveTo(0, footerY + 20);
            ctx.lineTo(cardWidth, footerY - 30);
            ctx.lineTo(cardWidth, cardHeight);
            ctx.lineTo(0, cardHeight);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = secondaryColor;
            ctx.beginPath();
            ctx.moveTo(0, footerY);
            ctx.lineTo(cardWidth, footerY - 50);
            ctx.lineTo(cardWidth, footerY - 25);
            ctx.lineTo(0, footerY + 25);
            ctx.closePath();
            ctx.fill();

            // Logo
            const logoAspectRatio = logoImg.width / logoImg.height;
            const logoHeight = 70;
            const logoWidth = logoHeight * logoAspectRatio;
            ctx.drawImage(logoImg, (cardWidth - logoWidth) / 2, 200, logoWidth, logoHeight);

            // Profile Picture
            const picSize = 250;
            const picX = (cardWidth - picSize) / 2;
            const picY = 300;
            ctx.save();
            ctx.beginPath();
            ctx.arc(picX + picSize / 2, picY + picSize / 2, picSize / 2, 0, Math.PI * 2, true);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(profilePicImg, picX, picY, picSize, picSize);
            ctx.beginPath();
            ctx.arc(picX + picSize / 2, picY + picSize / 2, picSize / 2, 0, Math.PI * 2, true);
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 10;
            ctx.stroke();
            ctx.restore();
            
            // Text Content
            let textYStart = picY + picSize + 60;
            ctx.textAlign = 'center';
            
            const fullName = `${data.firstName} ${data.middleName || ''} ${data.lastName}`.replace(/ +/g, ' ');

            // Employee Number
            ctx.font = 'bold 36px Arial';
            ctx.fillStyle = primaryColor;
            ctx.fillText(`[${data.employeeNumber}]`, cardWidth / 2, textYStart);
            textYStart += 50;

            // Name
            ctx.font = 'bold 42px Arial';
            ctx.fillStyle = '#000000';
            ctx.fillText(fullName.toUpperCase(), cardWidth / 2, textYStart);
            textYStart += 35;

            // Job Title
            ctx.font = '28px Arial';
            ctx.fillStyle = '#555555';
            ctx.fillText(`[${data.jobTitle}]`, cardWidth / 2, textYStart);
            textYStart += 35;

            // Contact Number
            if (data.contactNumber) {
                ctx.fillText(`[${data.contactNumber}]`, cardWidth / 2, textYStart);
                textYStart += 35;
            }

            // Email
            if (data.email) {
                ctx.fillText(`[${data.email}]`, cardWidth / 2, textYStart);
                textYStart += 35;
            }

            // Website
            textYStart += 10; // Extra space
            ctx.font = '24px Arial';
            ctx.fillStyle = '#000000';
            ctx.fillText('www.jupolymers.com', cardWidth / 2, textYStart);
            
            const dataUri = canvas.toDataURL('image/png');
            const link = document.createElement('a');
            link.download = `ID-Card-${data.employeeNumber}-${data.firstName}.png`;
            link.href = dataUri;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            toast({ 
                title: "ID Card Generated", 
                description: "The ID card has been downloaded to your computer.",
            });

        } catch (error: any) {
             console.error("ID card generation failed", error);
             setIdCardError(error.message || 'An unknown error occurred during ID card generation.');
        } finally {
            setIsGeneratingCard(false);
        }
    };

    const handleGenerateResignationForm = async () => {
        setIsGeneratingResignationForm(true);
        try {
            const { default: jsPDF } = await import('jspdf');
            const data = form.getValues();
            const doc = new jsPDF({ compress: true });

            const leftMargin = 20;
            const rightMargin = 210 - leftMargin;
            let y = 30; // Start higher up
            const lineHeight = 7;
            const paraSpacing = lineHeight * 1.5;

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(12);
            
            // Address block
            const address = [
                'To The Director',
                'J.U. Polymers Pvt. Ltd.',
                'Rani Industrial Area, Rani, Kamrup R',
                'Guwahati Assam, Pin Code 781131'
            ];
            doc.text(address, leftMargin, y);
            y += (address.length * lineHeight) + paraSpacing * 2;

            doc.setFont('helvetica', 'bold');
            doc.text('Subject - Resignation Letter', leftMargin, y);
            y += paraSpacing;

            doc.setFont('helvetica', 'normal');
            doc.text('Dear Sir / Madam', leftMargin, y);
            y += paraSpacing;
            
            const para1 = `I ______________________________ regret to submit my resignation from the company on __________________ due to unforeseen personal circumstances. I would like to further add that I do not have any pending salary / wages or any other claims which need to be settled by the company. I am grateful for my time here.`;
            const para1Lines = doc.splitTextToSize(para1, rightMargin - leftMargin);
            doc.text(para1Lines, leftMargin, y);
            y += (para1Lines.length * lineHeight) + paraSpacing;

            const para2 = 'Thank you for the opportunities and support during my time here. I’ve appreciated being part of the team and wish the company continued success.';
            const para2Lines = doc.splitTextToSize(para2, rightMargin - leftMargin);
            doc.text(para2Lines, leftMargin, y);
            y += (para2Lines.length * lineHeight) + paraSpacing * 2;

            doc.text('Sincerely', leftMargin, y);
            y += paraSpacing * 3;

            doc.text('______________________________', leftMargin, y);

            doc.save(`ResignationForm-${data.employeeNumber}-${data.firstName}.pdf`);
            toast({ title: "Success", description: "Resignation form generated." });

        } catch (error) {
            console.error("PDF generation failed", error);
            toast({ title: "Error", description: "Could not generate resignation form PDF.", variant: "destructive"});
        } finally {
            setIsGeneratingResignationForm(false);
        }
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
    
    const isLocked = form.watch('employeeStatus') === 'Pending Approval to Join' && userDetails?.role !== 'Admin';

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
            
            <Dialog open={!!errorDetails} onOpenChange={() => setErrorDetails(null)}>
                <DialogContent>
                    <DialogHeaderComponent>
                        <DialogTitleComponent className="flex items-center gap-2">
                           <AlertTriangle className="text-destructive"/> Save Failed
                        </DialogTitleComponent>
                        <DialogDescriptionComponent>
                           There was an error trying to save the employee record.
                        </DialogDescriptionComponent>
                    </DialogHeaderComponent>
                    <div className="p-4 bg-muted text-destructive rounded-md text-sm font-mono max-h-60 overflow-y-auto">
                        {errorDetails}
                    </div>
                    <DialogFooterComponent>
                        <Button onClick={() => setErrorDetails(null)}>Close</Button>
                    </DialogFooterComponent>
                </DialogContent>
            </Dialog>

             <Dialog open={!!idCardError} onOpenChange={() => setIdCardError(null)}>
                <DialogContent>
                    <DialogHeaderComponent>
                        <DialogTitleComponent className="flex items-center gap-2">
                           <AlertTriangle className="text-destructive"/> ID Card Generation Failed
                        </DialogTitleComponent>
                        <DialogDescriptionComponent>
                           There was an error trying to generate the ID card.
                        </DialogDescriptionComponent>
                    </DialogHeaderComponent>
                    <div className="p-4 bg-muted text-destructive rounded-md text-sm font-mono max-h-60 overflow-y-auto">
                        {idCardError}
                    </div>
                    <DialogFooterComponent>
                        <Button onClick={() => setIdCardError(null)}>Close</Button>
                    </DialogFooterComponent>
                </DialogContent>
            </Dialog>

            <Form {...form}>
                <form>
                    <div className="flex items-start md:items-center justify-between flex-col md:flex-row gap-4">
                        <PageHeader
                            title={isEditMode ? "Edit Employee" : "Add New Employee"}
                            description="Fill in the details below."
                        />
                        <EmployeeFormActions
                            isEditMode={isEditMode}
                            isSaving={isSaving}
                            isDeleting={isDeleting}
                            isLocked={isLocked}
                            isGeneratingCard={isGeneratingCard}
                            isGeneratingForm={isGeneratingForm}
                            isGeneratingResignationForm={isGeneratingResignationForm}
                            employeeStatus={form.watch('employeeStatus')}
                            userRole={userDetails?.role}
                            onDelete={() => setIsAlertOpen(true)}
                            onGenerateIdCard={handleGenerateIdCard}
                            onGenerateJoiningForm={handleGenerateJoiningForm}
                            onGenerateResignationForm={handleGenerateResignationForm}
                            onStatusUpdate={handleStatusUpdate}
                            onSaveChanges={form.handleSubmit(onSubmit, onFormError)}
                            onNavClick={() => setIsNavigating(true)}
                        />
                    </div>

                    <div className="space-y-8 mt-8">
                        <EmployeeFormPersonalDetails
                            form={form}
                            profilePicPreview={profilePicPreview}
                            profilePicInputRef={profilePicInputRef}
                            onProfilePicChange={handleProfilePicChange}
                            onDeleteProfilePic={handleDeleteProfilePic}
                            isDisabled={isLocked}
                            isEditMode={isEditMode}
                            isDobPickerOpen={isDobPickerOpen}
                            setIsDobPickerOpen={setIsDobPickerOpen}
                        />

                        <EmployeeFormEmploymentDetails
                            form={form}
                            isEditMode={isEditMode}
                            isDisabled={isLocked}
                            isDojPickerOpen={isDojPickerOpen}
                            setIsDojPickerOpen={setIsDojPickerOpen}
                        />
                        
                        <EmployeeFormBankDetails form={form} isDisabled={isLocked} />

                        <EmployeeFormIdProof
                            form={form}
                            productConfig={productConfig}
                            fields={idProofFields}
                            onAppend={() => appendIdProof({ id: `new_${Date.now()}`, type: productConfig?.idProofOptions[0]?.value || 'Aadhar Card', url: '', fileName: '', file: undefined })}
                            onRemove={handleRemoveIdProof}
                            isDisabled={isLocked}
                        />
                    </div>
                </form>
            </Form>
        </MainLayout>
    );
}
