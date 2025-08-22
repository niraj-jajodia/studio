
"use client";

import * as React from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Loader2 } from "lucide-react";
import { format } from "date-fns";
import { useRouter, useParams } from "next/navigation";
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
import { Form } from "@/components/ui/form";
import { Employee, EmployeeStatus } from "@/lib/types";
import { EmployeeFormValues, employeeSchema } from "@/lib/employee-schema";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import { addEmployee, updateEmployee, getEmployee, deleteEmployee, uploadEmployeeFile, deleteEmployeeIdProof, getNextEmployeeNumber, deleteEmployeeProfilePicture, uploadIdCard } from "@/data/employee-data";
import { EmployeeFormActions } from "@/components/employees/employee-form-actions";
import { EmployeeFormPersonalDetails } from "@/components/employees/employee-form-personal-details";
import { EmployeeFormEmploymentDetails } from "@/components/employees/employee-form-employment-details";
import { EmployeeFormBankDetails } from "@/components/employees/employee-form-bank-details";
import { EmployeeFormIdProof } from "@/components/employees/employee-form-id-proof";
import { letterheadDataUri } from "@/lib/letterhead";
import { Button } from "@/components/ui/button";
import { Copy } from "lucide-react";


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
    const [isGeneratingCard, setIsGeneratingCard] = React.useState(false);
    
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
                        email: data.email || '',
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
    
    const handleGenerateIdCard = async () => {
        setIsGeneratingCard(true);
        const data = form.getValues();
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            toast({ title: "Error", description: "Canvas not supported.", variant: "destructive" });
            setIsGeneratingCard(false);
            return;
        }

        const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => resolve(img);
            img.onerror = (e) => {
                console.error("Image failed to load:", src, e);
                reject(new Error(`Failed to load image from ${src}`));
            };
            img.src = src;
        });

        try {
            const logoUrl = "https://img1.wsimg.com/isteam/ip/e9d35c00-7097-44c7-b6ce-a35f0a588585/Logo-9619b9d.png";
            const photoUrl = data.photoURL || 'https://placehold.co/400x400.png';

            const [logoImg, profilePicImg] = await Promise.all([
                loadImage(logoUrl),
                loadImage(photoUrl)
            ]);

            const cardWidth = 540;
            const cardHeight = 856;
            const headerHeight = 220; // Increased header height
            canvas.width = cardWidth;
            canvas.height = cardHeight;

            // --- Drawing Logic ---
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, cardWidth, cardHeight);
            
            // Header bar
            ctx.fillStyle = '#E8EFFF';
            ctx.fillRect(0, 0, cardWidth, headerHeight);

            // Company Logo
            const logoAspectRatio = logoImg.width / logoImg.height;
            const logoHeight = 80;
            const logoWidth = logoHeight * logoAspectRatio;
            ctx.drawImage(logoImg, (cardWidth - logoWidth) / 2, 20, logoWidth, logoHeight);

            // "EMPLOYEE ID" text
            ctx.font = 'bold 30px Arial';
            ctx.fillStyle = '#004A99';
            ctx.textAlign = 'center';
            ctx.fillText("EMPLOYEE ID", cardWidth / 2, 145);

            // Profile picture
            const picSize = 200;
            const picX = (cardWidth - picSize) / 2;
            const picY = headerHeight - (picSize / 2); 
            ctx.save();
            ctx.beginPath();
            ctx.arc(picX + picSize / 2, picY + picSize / 2, picSize / 2, 0, Math.PI * 2, true);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(profilePicImg, picX, picY, picSize, picSize);
            ctx.beginPath();
            ctx.arc(picX + picSize / 2, picY + picSize / 2, picSize / 2, 0, Math.PI * 2, true);
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 8;
            ctx.stroke();
            ctx.restore();

            // Text content
            let textYStart = picY + picSize + 60;
            ctx.textAlign = 'center';
            
            const fullName = `${data.firstName} ${data.middleName || ''} ${data.lastName}`.replace(/ +/g, ' ');
            ctx.font = 'bold 48px Arial';
            ctx.fillStyle = '#000000';
            ctx.fillText(fullName, cardWidth / 2, textYStart);
            textYStart += 60;
            
            ctx.font = '36px Arial';
            ctx.fillStyle = '#555555';
            ctx.fillText(data.jobTitle, cardWidth / 2, textYStart);
            textYStart += 60;
            
            ctx.font = 'bold 36px Arial';
            ctx.fillStyle = '#004A99';
            ctx.fillText(data.employeeNumber, cardWidth / 2, textYStart);
            textYStart += 80;

            // Contact Info
            ctx.font = '24px Arial';
            ctx.fillStyle = '#333333';
            if(data.contactNumber) {
                 ctx.fillText(data.contactNumber, cardWidth / 2, textYStart);
                 textYStart += 35;
            }
            if(data.email) {
                 ctx.fillText(data.email, cardWidth / 2, textYStart);
                 textYStart += 35;
            }

            const dataUri = canvas.toDataURL('image/png');
            const { downloadUrl } = await uploadIdCard(id, dataUri);

            window.open(downloadUrl, '_blank');
            toast({ 
                title: "ID Card Generated", 
                description: "The card has been generated and opened in a new tab.",
                action: (
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            navigator.clipboard.writeText(downloadUrl);
                            toast({ description: "URL copied to clipboard!" });
                        }}
                    >
                        <Copy className="mr-2 h-4 w-4" />
                        Copy URL
                    </Button>
                ),
            });

        } catch (error) {
             console.error("ID card generation failed", error);
             toast({ title: "Error", description: "Could not generate ID card. An image failed to load.", variant: "destructive"});
        } finally {
            setIsGeneratingCard(false);
        }
    };


    const handleGenerateJoiningForm = async () => {
        const data = form.getValues();
        const doc = new jsPDF({ compress: true });
        
        const fullName = `${data.firstName} ${data.middleName || ''} ${data.lastName}`.replace(/ +/g, ' ');

        doc.addImage(letterheadDataUri, 'PNG', 0, 0, 210, 297);
        doc.setFontSize(11);
        doc.setFont('times');

        doc.text(`Date: ${format(new Date(), 'dd-MM-yyyy')}`, 160, 45);
        doc.text('To,', 20, 60);
        doc.text(fullName, 20, 65);
        doc.text(data.residentialAddress || 'Address not provided', 20, 70);

        doc.setFont('times', 'bold');
        doc.text('Subject: Joining Letter', 20, 85);
        doc.line(20, 86, 60, 86);

        doc.setFont('times', 'normal');
        doc.text(`Dear ${fullName},`, 20, 95);
        
        const body = `With reference to your application and subsequent interview, we are pleased to offer you the position of ${data.jobTitle} with M/s. JU Polymers. Your date of joining will be ${format(new Date(data.dateOfJoining), 'dd-MM-yyyy')}.`;
        const splitBody = doc.splitTextToSize(body, 170);
        doc.text(splitBody, 20, 105);

        doc.text('Your salary has been fixed at Rs. ' + (data.salary ? `${data.salary.toLocaleString()}/- per month.` : '[Not Specified]'), 20, 125);
        doc.text('You will be on probation for a period of one year.', 20, 135);
        doc.text('We welcome you to our organization and look forward to a long and successful association.', 20, 145);

        // -- Details Sections --
        let yPos = 165;

        // --- Column Layout ---
        const col1X = 20;
        const col2X = 110;
        const colWidth = 80;
        const labelOffset = 40;
        
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.text('Employee Details', 20, yPos);
        doc.line(20, yPos + 1, 190, yPos + 1);
        yPos += 7;

        doc.setFontSize(10);
        
        // Personal Details (Column 1)
        let yPosCol1 = yPos;
        doc.setFont('helvetica', 'bold');
        doc.text('Personal Details', col1X, yPosCol1);
        yPosCol1 += 5;
        doc.setFont('helvetica', 'normal');
        doc.text('Date of Birth:', col1X, yPosCol1);
        doc.text(data.dateOfBirth ? format(new Date(data.dateOfBirth), 'dd-MM-yyyy') : 'N/A', col1X + labelOffset, yPosCol1);
        yPosCol1 += 5;
        doc.text('Gender:', col1X, yPosCol1);
        doc.text(data.gender || 'N/A', col1X + labelOffset, yPosCol1);
        yPosCol1 += 5;
        doc.text("Father's Name:", col1X, yPosCol1);
        doc.text(data.fatherName || 'N/A', col1X + labelOffset, yPosCol1);
        yPosCol1 += 5;
        doc.text("Mother's Name:", col1X, yPosCol1);
        doc.text(data.motherName || 'N/A', col1X + labelOffset, yPosCol1);
        yPosCol1 += 5;
        doc.text('Contact Number:', col1X, yPosCol1);
        doc.text(data.contactNumber || 'N/A', col1X + labelOffset, yPosCol1);
        yPosCol1 += 5;
        doc.text('Email:', col1X, yPosCol1);
        doc.text(data.email || 'N/A', col1X + labelOffset, yPosCol1, { maxWidth: colWidth - labelOffset });

        // Employment & Bank Details (Column 2)
        let yPosCol2 = yPos;
        doc.setFont('helvetica', 'bold');
        doc.text('Employment Details', col2X, yPosCol2);
        yPosCol2 += 5;
        doc.setFont('helvetica', 'normal');
        doc.text('Employee Number:', col2X, yPosCol2);
        doc.text(data.employeeNumber || 'N/A', col2X + labelOffset, yPosCol2);
        yPosCol2 += 5;
        doc.text('Referred By:', col2X, yPosCol2);
        doc.text(data.referredBy || 'N/A', col2X + labelOffset, yPosCol2);
        yPosCol2 += 10;
        
        doc.setFont('helvetica', 'bold');
        doc.text('Bank Details', col2X, yPosCol2);
        yPosCol2 += 5;
        doc.setFont('helvetica', 'normal');
        doc.text('Account Holder:', col2X, yPosCol2);
        doc.text(data.accountHolderName || 'N/A', col2X + labelOffset, yPosCol2, { maxWidth: colWidth - labelOffset });
        yPosCol2 += 5;
        doc.text('Bank Name:', col2X, yPosCol2);
        doc.text(data.bankName || 'N/A', col2X + labelOffset, yPosCol2, { maxWidth: colWidth - labelOffset });
        yPosCol2 += 5;
        doc.text('Account Number:', col2X, yPosCol2);
        doc.text(data.accountNumber || 'N/A', col2X + labelOffset, yPosCol2);
        yPosCol2 += 5;
        doc.text('IFSC Code:', col2X, yPosCol2);
        doc.text(data.ifscCode || 'N/A', col2X + labelOffset, yPosCol2);

        // Find the bottom-most point of the two columns
        yPos = Math.max(yPosCol1, yPosCol2) + 15;

        // --- Thanking You Section ---
        doc.setFontSize(11);
        doc.setFont('times', 'normal');
        doc.text('Thanking you,', 20, yPos);
        yPos += 10;
        doc.text('For, JU Polymers', 20, yPos);

        doc.save(`${fullName}_Joining_Form.pdf`);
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
                    <div className="flex items-start md:items-center justify-between flex-col md:flex-row gap-4">
                        <PageHeader
                            title={isEditMode ? "Edit Employee" : "Add New Employee"}
                            description="Fill in the details below."
                        />
                        <EmployeeFormActions
                            isEditMode={isEditMode}
                            isSaving={isSaving}
                            isDeleting={isDeleting}
                            isGeneratingCard={isGeneratingCard}
                            employeeStatus={employee?.employeeStatus}
                            userRole={userDetails?.role}
                            onDelete={() => setIsAlertOpen(true)}
                            onGenerateIdCard={handleGenerateIdCard}
                            onGenerateJoiningForm={handleGenerateJoiningForm}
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
