

"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import { addCustomerFirebase, updateCustomerFirebase, getCustomersFirebase } from "@/data/firebase-data";
import { Customer } from "@/lib/types";
import { Loader2, Save } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";

const formSchema = z.object({
  name: z.string().min(1, "Customer name is required"),
  contactNumber: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

interface CustomerFormProps {
    customer?: Customer | null;
}

export function CustomerForm({ customer }: CustomerFormProps) {
    const { toast } = useToast();
    const router = useRouter();
    const { setIsNavigating } = useAuth();
    const [customers, setCustomers] = React.useState<Customer[]>([]);
    const [isSaving, setIsSaving] = React.useState(false);
    const [loadingCustomers, setLoadingCustomers] = React.useState(true);

    const isEditMode = !!customer;

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: customer ? { name: customer.name, contactNumber: customer.contactNumber || '' } : { name: "", contactNumber: "" },
    });

    React.useEffect(() => {
        const fetchCustomers = async () => {
            const data = await getCustomersFirebase();
            setCustomers(data);
            setLoadingCustomers(false);
        };
        fetchCustomers();
    }, []);
    
    const onSubmit = async (data: FormValues) => {
        setIsSaving(true);
        try {
            if (isEditMode && customer) {
                const isNameChanged = data.name.toLowerCase() !== customer.name.toLowerCase();
                if (isNameChanged && customers.some(c => c.name.toLowerCase() === data.name.toLowerCase())) {
                    form.setError("name", { type: "manual", message: "This customer name already exists."});
                    setIsSaving(false);
                    return;
                }
                await updateCustomerFirebase(customer.id, data);
                toast({ title: "Success", description: "Customer details updated." });
            } else {
                 if (customers.some(c => c.name.toLowerCase() === data.name.toLowerCase())) {
                    form.setError("name", { type: "manual", message: "This customer name already exists."});
                    setIsSaving(false);
                    return;
                }
                await addCustomerFirebase(data);
                toast({ title: "Success", description: "New customer added." });
            }
            router.push("/parties");
        } catch (error) {
            toast({ title: "Error", description: "Failed to save customer details.", variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };
    
    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)}>
                 <Card>
                    <CardHeader>
                        <CardTitle>Customer Information</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Customer Name</FormLabel>
                                    <FormControl><Input placeholder="John Doe" {...field} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="contactNumber"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Contact Number</FormLabel>
                                    <FormControl><Input placeholder="+91..." {...field} value={field.value ?? ''} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </CardContent>
                </Card>
                 <div className="flex justify-end gap-2 mt-4">
                    <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                        <Link href="/parties">Cancel</Link>
                    </Button>
                    <Button type="submit" disabled={isSaving || loadingCustomers}>
                        {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Save Customer
                    </Button>
                </div>
            </form>
        </Form>
    )
}
