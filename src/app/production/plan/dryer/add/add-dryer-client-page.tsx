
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
import { PaperRollStockItem, ProductConfig, AcRoomPaperStockItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { addDryerPlanEntry, updateBlockedWeightForDesign } from "@/data/production-plan-data";
import { useRouter, useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { useAuth } from "@/context/auth-context";
import { getPaperRollStock, getAcRoomPaperStock } from "@/data/inventory-data";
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
    const [paperRollStock, setPaperRollStock] = React.useState<Record<string, PaperRollStockItem>>({});
    const [acRoomPaperStock, setAcRoomPaperStock] = React.useState<Record<string, AcRoomPaperStockItem>>({});
    const [loadingConfig, setLoadingConfig] = React.useState(true);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isPopoverOpen, setIsPopoverOpen] = React.useState(false);
    const [isWarningAlertOpen, setIsWarningAlertOpen] = React.useState(false);
    const [formDataToSubmit, setFormDataToSubmit] = React.useState<DryerPlanFormValues | null>(null);

    
    const form = useForm<DryerPlanFormValues>({
        resolver: zodResolver(dryerPlanSchema),
        defaultValues: {
            design: "",
            quantity: undefined,
        },
    });
    
    const watchedDesign = form.watch('design');
    const watchedQuantity = form.watch('quantity');

    React.useEffect(() => {
        const fetchInitialData = async () => {
            try {
                const [config, rollStock, acStock] = await Promise.all([
                    getProductConfig(),
                    getPaperRollStock(),
                    getAcRoomPaperStock(),
                ]);
                setProductConfig(config);
                setPaperRollStock(rollStock);
                setAcRoomPaperStock(acStock);
            } catch (error) {
                toast({ title: "Error", description: "Could not load design options or stock.", variant: "destructive" });
            } finally {
                setLoadingConfig(false);
            }
        };
        fetchInitialData();
    }, [toast]);


    const proceedWithSubmit = async (data: DryerPlanFormValues) => {
        if (!dateParam) {
            toast({ title: "Error", description: "No date selected for the plan.", variant: "destructive" });
            return;
        }
        setIsSubmitting(true);
        try {
            await addDryerPlanEntry(dateParam, data);
            
            const weightToBlock = (data.quantity || 0) * 0.2;
            await updateBlockedWeightForDesign(data.design, weightToBlock);

            toast({
                title: "Plan Saved",
                description: `Added ${data.quantity} pcs of ${data.design} to the dryer plan and blocked ${weightToBlock.toFixed(2)} kgs of stock.`,
            });

            setIsNavigating(true);
            router.push(`/production/plan/dryer?date=${dateParam}`);
        } catch (error) {
            toast({ title: "Error", description: "Failed to save plan entry.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
            setFormDataToSubmit(null);
            setIsWarningAlertOpen(false);
        }
    };
    
    const { netWeight, grossWeight } = React.useMemo(() => {
        if (!watchedDesign || !paperRollStock) return { netWeight: 0, grossWeight: 0 };
        
        const safeDesignValue = watchedDesign.replace(/\./g, '_');
        const key4ft = `${safeDesignValue}-4`;
        const key3ft = `${safeDesignValue}-3`;
        
        const stock4ft = paperRollStock[key4ft];
        const stock3ft = paperRollStock[key3ft];
        
        let totalNetWeight = 0;
        let totalGrossWeight = 0;

        if(stock4ft) {
            const gross = (stock4ft.totalProcured || 0) - (stock4ft.usedWeight || 0) - (stock4ft.damagedWeight || 0);
            totalGrossWeight += gross;
            totalNetWeight += gross - (stock4ft.blockedWeight || 0);
        }
        if(stock3ft) {
            const gross = (stock3ft.totalProcured || 0) - (stock3ft.usedWeight || 0) - (stock3ft.damagedWeight || 0);
            totalGrossWeight += gross;
            totalNetWeight += gross - (stock3ft.blockedWeight || 0);
        }
        
        return { netWeight: totalNetWeight, grossWeight: totalGrossWeight };

    }, [watchedDesign, paperRollStock]);
    
    const acRoomStockQuantity = React.useMemo(() => {
        if (!watchedDesign || !acRoomPaperStock) return 0;
        
        return Object.values(acRoomPaperStock)
            .filter(item => item.designName === watchedDesign)
            .reduce((sum, item) => sum + (item.quantity || 0), 0);
            
    }, [watchedDesign, acRoomPaperStock]);

    const requiredWeight = React.useMemo(() => {
        if (!watchedQuantity) return 0;
        return watchedQuantity * 0.2;
    }, [watchedQuantity]);

    const onSubmit = async (data: DryerPlanFormValues) => {
        if (netWeight - 5 < requiredWeight) {
            setFormDataToSubmit(data);
            setIsWarningAlertOpen(true);
        } else {
            await proceedWithSubmit(data);
        }
    };

    return (
        <MainLayout>
             <AlertDialog open={isWarningAlertOpen} onOpenChange={setIsWarningAlertOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Insufficient Weight</AlertDialogTitle>
                        <AlertDialogDescription>
                            Available weight may not be enough for the planned quantity. Do you want to proceed anyway?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setFormDataToSubmit(null)}>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => formDataToSubmit && proceedWithSubmit(formDataToSubmit)}>
                            Ignore and Proceed
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                    <PageHeader 
                        title="Add to Dryer Plan"
                        description={`Select a design for ${format(selectedDate, 'PPP')}`}
                    />
                    <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                        <Link href={`/production/plan/dryer?date=${dateParam}`}>
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Plan
                        </Link>
                    </Button>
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
                                                    {watchedDesign && (
                                                         <div className="text-xs text-muted-foreground mt-1 space-y-1">
                                                            <p>(Gross Wt: {grossWeight.toFixed(2)} kgs / Net Wt: {netWeight.toFixed(2)} kgs)</p>
                                                            <p>(AC Room Stock - {acRoomStockQuantity.toLocaleString()} pcs)</p>
                                                         </div>
                                                    )}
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
                                                     {watchedQuantity > 0 && (
                                                        <p className="text-xs text-muted-foreground mt-1">
                                                            (Required Weight ~ {requiredWeight.toFixed(2)} kgs)
                                                        </p>
                                                    )}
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
