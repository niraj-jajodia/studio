
"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft, Save, Trash2 } from "lucide-react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ContractVendor } from "@/lib/types";
import { getContractVendor, addContractVendor, updateContractVendor, deleteContractVendor } from "@/data/contract-vendor-data";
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
import { Textarea } from "@/components/ui/textarea";

const vendorSchema = z.object({
  name: z.string().min(1, "Vendor name is required"),
  contactNumber: z.string().min(1, "Contact number is required"),
  address: z.string().optional(),
  gstNumber: z.string().optional(),
  vendorType: z.enum(["Firewood", "Loading/Unloading", "Water Can"], { required_error: "Vendor type is required" }),
  bankDetails: z.object({
    accountHolderName: z.string().optional(),
    bankName: z.string().optional(),
    ifscCode: z.string().optional(),
    accountNumber: z.string().optional(),
  }).optional(),
});

type VendorFormValues = z.infer<typeof vendorSchema>;

export default function VendorFormPage() {
    const router = useRouter();
    const params = useParams();
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const id = params.id as string;
    const isEditMode = id !== 'add';

    const [vendor, setVendor] = React.useState<ContractVendor | null>(null);
    const [loading, setLoading] = React.useState(isEditMode);
    const [isSaving, setIsSaving] = React.useState(false);
    const [isDeleting, setIsDeleting] = React.useState(false);
    const [isAlertOpen, setIsAlertOpen] = React.useState(false);

    const form = useForm<VendorFormValues>({
        resolver: zodResolver(vendorSchema),
        defaultValues: {
            name: '',
            contactNumber: '',
            address: '',
            gstNumber: '',
            vendorType: undefined,
            bankDetails: {
                accountHolderName: '',
                bankName: '',
                ifscCode: '',
                accountNumber: '',
            }
        },
    });

    React.useEffect(() => {
        if (isEditMode) {
            const fetchVendor = async () => {
                const data = await getContractVendor(id);
                if (data) {
                    setVendor(data);
                    form.reset(data);
                } else {
                    toast({ title: "Error", description: "Vendor not found.", variant: "destructive" });
                    router.push('/accounts/contract-vendors/manage');
                }
                setLoading(false);
            }
            fetchVendor();
        }
    }, [id, isEditMode, router, toast, form]);


    const onSubmit = async (data: VendorFormValues) => {
        setIsSaving(true);
        try {
            if (isEditMode) {
                await updateContractVendor(id, data);
                toast({ title: "Success", description: "Vendor details updated." });
            } else {
                const newVendor = await addContractVendor(data);
                toast({ title: "Success", description: "New vendor saved." });
                router.push(`/accounts/contract-vendors/manage/${newVendor.id}`);
            }
        } catch (error) {
            toast({ title: "Error", description: "Could not save vendor details.", variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    }
    
    const handleDelete = async () => {
        if (!isEditMode) return;
        setIsDeleting(true);
        try {
            await deleteContractVendor(id);
            toast({ title: "Success", description: "Vendor record deleted.", variant: "destructive"});
            router.push('/accounts/contract-vendors/manage');
        } catch (error) {
             toast({ title: "Error", description: "Could not delete vendor.", variant: "destructive"});
        } finally {
            setIsDeleting(false);
            setIsAlertOpen(false);
        }
    }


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
                            This action cannot be undone. This will permanently delete the record for {vendor?.name}.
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
                <form onSubmit={form.handleSubmit(onSubmit)}>
                    <div className="flex items-start justify-between flex-wrap gap-4 mb-8">
                        <PageHeader
                            title={isEditMode ? "Edit Contract Vendor" : "Add New Vendor"}
                            description="Fill in the vendor's details below."
                        />
                        <div className="flex gap-2">
                             <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                                <Link href="/accounts/contract-vendors/manage">
                                    <ArrowLeft className="mr-2 h-4 w-4" />
                                    Back to List
                                </Link>
                            </Button>
                            {isEditMode && (
                                <Button type="button" variant="destructive" onClick={() => setIsAlertOpen(true)} disabled={isDeleting}>
                                    {isDeleting ? <Loader2 className="animate-spin" /> : <Trash2/>}
                                </Button>
                            )}
                            <Button type="submit" disabled={isSaving}>
                                {isSaving ? <Loader2 className="animate-spin" /> : <Save />}
                                <span>{isEditMode ? 'Save Changes' : 'Save Vendor'}</span>
                            </Button>
                        </div>
                    </div>
                    
                    <div className="space-y-4">
                        <Card>
                            <CardHeader><CardTitle>Vendor Information</CardTitle></CardHeader>
                            <CardContent className="space-y-6">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Vendor Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                    <FormField control={form.control} name="contactNumber" render={({ field }) => (<FormItem><FormLabel>Contact Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                    <FormField control={form.control} name="gstNumber" render={({ field }) => (<FormItem><FormLabel>GST Number (Optional)</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                                    <FormField control={form.control} name="vendorType" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Vendor Type</FormLabel>
                                            <Select onValueChange={field.onChange} value={field.value}>
                                                <FormControl><SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger></FormControl>
                                                <SelectContent>
                                                    <SelectItem value="Firewood">Firewood</SelectItem>
                                                    <SelectItem value="Loading/Unloading">Loading/Unloading</SelectItem>
                                                    <SelectItem value="Water Can">Water Can</SelectItem>
                                                </SelectContent>
                                            </Select>
                                            <FormMessage />
                                        </FormItem>
                                    )}/>
                                </div>
                                <FormField control={form.control} name="address" render={({ field }) => (<FormItem><FormLabel>Address (Optional)</FormLabel><FormControl><Textarea placeholder="Enter vendor's address" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                            </CardContent>
                        </Card>
                         <Card>
                            <CardHeader><CardTitle>Bank Details</CardTitle></CardHeader>
                            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField control={form.control} name="bankDetails.accountHolderName" render={({ field }) => (<FormItem><FormLabel>Name as per Bank (Optional)</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="bankDetails.bankName" render={({ field }) => (<FormItem><FormLabel>Bank Name (Optional)</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="bankDetails.ifscCode" render={({ field }) => (<FormItem><FormLabel>IFSC Code (Optional)</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="bankDetails.accountNumber" render={({ field }) => (<FormItem><FormLabel>Account Number (Optional)</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                            </CardContent>
                        </Card>
                    </div>

                </form>
            </Form>
        </MainLayout>
    );
}
