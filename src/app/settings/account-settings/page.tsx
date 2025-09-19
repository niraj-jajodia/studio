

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
import { SimpleListEditor } from "@/components/settings/products/simple-list-editor";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger, AccordionHeader } from "@/components/ui/accordion";
import { useAuth } from "@/context/auth-context";

const formSchema = z.object({
    managerAdvanceApprovalLimit: z.coerce.number().min(0, "Amount must be zero or greater."),
});

type FormValues = z.infer<typeof formSchema>;

const SIMPLE_CONFIG_KEYS = {
  incomeCategories: "Income Categories",
  expenseCategories: "Expense Categories",
  idProofOptions: "ID Proof Options",
};

export default function AccountSettingsPage() {
    const { toast } = useToast();
    const router = useRouter();
    const { setIsNavigating } = useAuth();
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

    const handleSave = async () => {
        if (!config) return;
        setSaving(true);
        try {
            const formData = form.getValues();
            const updatedConfig = { 
                ...config, 
                managerAdvanceApprovalLimit: formData.managerAdvanceApprovalLimit 
            };
            await updateProductConfig(updatedConfig);
            setConfig(updatedConfig);
            toast({ title: "Success", description: "Account settings saved successfully." });
            setIsNavigating(true);
            router.push('/settings');
        } catch (error) {
            toast({ title: "Error", description: "Failed to save settings.", variant: "destructive" });
        } finally {
            setSaving(false);
        }
    };
    
     const handleConfigChange = (newConfig: ProductConfig) => {
        setConfig(newConfig);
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
    
    if (!config) {
        return <MainLayout><div>Configuration data could not be loaded.</div></MainLayout>
    }

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                 <div className="flex items-center justify-between">
                    <PageHeader
                        title="Account Settings"
                        description="Manage general accounting and financial settings."
                    />
                    <Button onClick={handleSave} disabled={saving}>
                        {saving ? <Loader2 className="animate-spin" /> : <Save />}
                        <span>Save All Settings</span>
                    </Button>
                </div>
                
                <Card>
                    <Form {...form}>
                        <form>
                            <CardHeader>
                                <CardTitle>Manager Approval Limit</CardTitle>
                                <CardDescription>
                                    Set the maximum amount a manager is allowed to approve for a salary advance.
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
                                                <Input type="number" placeholder="Enter amount" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </CardContent>
                        </form>
                    </Form>
                </Card>

                 <Accordion type="multiple" className="w-full space-y-4">
                     {Object.entries(SIMPLE_CONFIG_KEYS).map(([key, label]) => (
                        <AccordionItem value={key} key={key} className="border-none">
                            <Card>
                                <AccordionHeader className="p-4 border-b">
                                    <AccordionTrigger className="p-0 hover:no-underline">
                                        <CardTitle>{label}</CardTitle>
                                    </AccordionTrigger>
                                </AccordionHeader>
                                <AccordionContent className="p-4 pt-0">
                                    <SimpleListEditor 
                                        configKey={key as keyof typeof SIMPLE_CONFIG_KEYS}
                                        label={label}
                                        config={config}
                                        onConfigChange={handleConfigChange}
                                    />
                                </AccordionContent>
                            </Card>
                        </AccordionItem>
                    ))}
                 </Accordion>
            </div>
        </MainLayout>
    );
}
