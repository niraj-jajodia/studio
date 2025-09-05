
"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Loader2, Save } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getProductConfig, updateProductConfig } from "@/data/firebase-data";
import { ProductConfig } from "@/lib/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useRouter } from "next/navigation";

const formSchema = z.object({
    managerAdvanceApprovalLimit: z.coerce.number().min(0, "Amount must be zero or greater."),
});

type FormValues = z.infer<typeof formSchema>;

export default function AdvanceLimitSettingsPage() {
    const { toast } = useToast();
    const router = useRouter();
    const [config, setConfig] = React.useState<ProductConfig | null>(null);
    const [loading, setLoading] = React.useState(true);
    const [saving, setSaving] = React.useState(false);

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            managerAdvanceApprovalLimit: 0,
        },
    });

    React.useEffect(() => {
        const fetchConfig = async () => {
            setLoading(true);
            try {
                const fetchedConfig = await getProductConfig();
                setConfig(fetchedConfig);
                form.reset({
                    managerAdvanceApprovalLimit: fetchedConfig.managerAdvanceApprovalLimit || 0
                });
            } catch (error) {
                toast({ title: "Error", description: "Could not load settings.", variant: "destructive" });
            } finally {
                setLoading(false);
            }
        };
        fetchConfig();
    }, [toast, form]);

    const handleSave = async (data: FormValues) => {
        if (!config) return;
        setSaving(true);
        try {
            await updateProductConfig({ 
                ...config, 
                managerAdvanceApprovalLimit: data.managerAdvanceApprovalLimit 
            });
            toast({ title: "Success", description: "Setting saved successfully." });
            router.push('/settings');
        } catch (error) {
            toast({ title: "Error", description: "Failed to save setting.", variant: "destructive" });
        } finally {
            setSaving(false);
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

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader
                    title="Salary Advance Limit"
                    description="Set the maximum amount a manager is allowed to approve for a salary advance."
                />
                
                <Card>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(handleSave)}>
                            <CardHeader>
                                <CardTitle>Manager Approval Limit</CardTitle>
                                <CardDescription>
                                    Requests for amounts greater than this will require Admin approval.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <FormField
                                    control={form.control}
                                    name="managerAdvanceApprovalLimit"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Amount (₹)</FormLabel>
                                            <FormControl>
                                                <Input type="number" placeholder="Enter amount" {...field} value={field.value ?? ''} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </CardContent>
                            <div className="p-6 pt-0 flex justify-end">
                                <Button type="submit" disabled={saving}>
                                    {saving ? <Loader2 className="animate-spin" /> : <Save />}
                                    <span>Save Setting</span>
                                </Button>
                            </div>
                        </form>
                    </Form>
                </Card>
            </div>
        </MainLayout>
    );
}
