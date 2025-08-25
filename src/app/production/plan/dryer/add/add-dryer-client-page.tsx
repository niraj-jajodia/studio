
"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ChevronsUpDown, Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { getProductConfig } from "@/data/firebase-data";
import { ProductConfig } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { addDryerPlanEntry } from "@/data/production-plan-data";
import { useRouter, useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { useAuth } from "@/context/auth-context";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const dryerPlanSchema = z.object({
  design: z.string().min(1, "Design is required."),
  quantity: z.coerce.number().min(1, "Quantity must be at least 1."),
});

type DryerPlanFormValues = z.infer<typeof dryerPlanSchema>;

export function AddDryerDesignClientPage() {
    const { toast } = useToast();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { setIsNavigating } = useAuth();
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [loadingConfig, setLoadingConfig] = React.useState(true);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isPopoverOpen, setIsPopoverOpen] = React.useState(false);
    
    React.useEffect(() => {
        const fetchConfig = async () => {
            try {
                const config = await getProductConfig();
                setProductConfig(config);
            } catch (error) {
                toast({ title: "Error", description: "Could not load design options.", variant: "destructive" });
            } finally {
                setLoadingConfig(false);
            }
        };
        fetchConfig();
    }, [toast]);

    const form = useForm<DryerPlanFormValues>({
        resolver: zodResolver(dryerPlanSchema),
        defaultValues: {
            design: "",
            quantity: undefined,
        },
    });

    const onSubmit = async (data: DryerPlanFormValues) => {
        if (!dateParam) {
             toast({ title: "Error", description: "No date selected for the plan.", variant: "destructive" });
             return;
        }
        setIsSubmitting(true);
        try {
            await addDryerPlanEntry(dateParam, data);
            toast({
                title: "Plan Saved",
                description: `Added ${data.quantity} pcs of ${data.design} to the dryer plan.`,
            });
            setIsNavigating(true);
            router.push(`/production/plan/dryer?date=${dateParam}`);
        } catch (error) {
            toast({ title: "Error", description: "Failed to save plan entry.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                    <PageHeader 
                        title="Add to Dryer Plan"
                        description={`Select a design for ${format(selectedDate, 'PPP')}`}
                    />
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button asChild variant="outline" size="icon" onClick={() => setIsNavigating(true)}>
                                    <Link href={`/production/plan/dryer?date=${dateParam}`} aria-label="Back to Plan">
                                        <ArrowLeft />
                                    </Link>
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>Back to Plan</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                </div>
                
                <Card>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)}>
                            <CardHeader>
                                <CardTitle>New Dryer Entry</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                {loadingConfig ? (
                                    <div className="flex items-center justify-center p-8">
                                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                        <p className="ml-4">Loading design options...</p>
                                    </div>
                                ) : (
                                    <>
                                        <FormField
                                            control={form.control}
                                            name="design"
                                            render={({ field }) => (
                                                <FormItem className="flex flex-col">
                                                    <FormLabel>Design Name</FormLabel>
                                                    <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
                                                        <PopoverTrigger asChild>
                                                            <FormControl>
                                                                <Button variant="outline" role="combobox" className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
                                                                    {field.value ? productConfig?.designOptions.find(d => d.value === field.value)?.value : "Select a design"}
                                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                                </Button>
                                                            </FormControl>
                                                        </PopoverTrigger>
                                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                            <Command>
                                                                <CommandInput placeholder="Search design..." />
                                                                <CommandList>
                                                                    <CommandEmpty>No design found.</CommandEmpty>
                                                                    <CommandGroup>
                                                                        {productConfig?.designOptions.map((design) => (
                                                                            <CommandItem value={design.value} key={design.id} onSelect={() => {
                                                                                form.setValue("design", design.value);
                                                                                setIsPopoverOpen(false);
                                                                            }}>
                                                                                <Check className={cn("mr-2 h-4 w-4", design.value === field.value ? "opacity-100" : "opacity-0")} />
                                                                                {design.value}
                                                                            </CommandItem>
                                                                        ))}
                                                                    </CommandGroup>
                                                                </CommandList>
                                                            </Command>
                                                        </PopoverContent>
                                                    </Popover>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="quantity"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Planned Quantity (pcs)</FormLabel>
                                                    <FormControl>
                                                        <Input type="number" placeholder="Enter quantity" {...field} value={field.value ?? ""} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </>
                                )}
                            </CardContent>
                            <CardFooter className="flex justify-end">
                                <Button type="submit" disabled={loadingConfig || isSubmitting}>
                                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Save Plan
                                </Button>
                            </CardFooter>
                        </form>
                    </Form>
                </Card>
            </div>
        </MainLayout>
    );
}
