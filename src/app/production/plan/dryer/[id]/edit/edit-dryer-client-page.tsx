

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
import { PaperRollStockItem, ProductConfig, AcRoomPaperStockItem, DryerPlanEntry } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { updateDryerPlanEntry, getDryerPlanEntry } from "@/data/production-plan-data";
import { useRouter, useSearchParams, useParams } from "next/navigation";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";


const dryerPlanSchema = z.object({
  design: z.string().min(1, "Design is required."),
  width: z.coerce.number().min(1, "Width is required."),
  paperSize: z.string().min(1, "Paper size is required."),
  quantity: z.coerce.number().min(1, "Quantity must be at least 1."),
});

type DryerPlanFormValues = z.infer<typeof dryerPlanSchema>;

const widthOptions = [3, 4];
const paperSizeOptions: Record<number, string[]> = {
    3: ["8x3", "7x3", "6x3", "5x3"],
    4: ["8x4", "7x4", "6x4", "5x4"],
};

export function EditDryerDesignClientPage() {
    const { toast } = useToast();
    const router = useRouter();
    const searchParams = useSearchParams();
    const params = useParams();
    const id = params.id as string;
    const { setIsNavigating } = useAuth();
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [originalEntry, setOriginalEntry] = React.useState<DryerPlanEntry | null>(null);
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [paperRollStock, setPaperRollStock] = React.useState<Record<string, PaperRollStockItem>>({});
    const [acRoomPaperStock, setAcRoomPaperStock] = React.useState<Record<string, AcRoomPaperStockItem>>({});
    const [loading, setLoading] = React.useState(true);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isPopoverOpen, setIsPopoverOpen] = React.useState(false);
    const [isWarningAlertOpen, setIsWarningAlertOpen] = React.useState(false);
    const [formDataToSubmit, setFormDataToSubmit] = React.useState<DryerPlanFormValues | null>(null);

    
    const form = useForm<DryerPlanFormValues>({
        resolver: zodResolver(dryerPlanSchema),
    });
    
    const watchedValues = form.watch();

    React.useEffect(() => {
        const fetchInitialData = async () => {
            if (!dateParam) {
                toast({ title: "Error", description: "Date is missing from URL.", variant: "destructive" });
                router.push("/production/plan");
                return;
            }
            try {
                const [config, rollStock, acStock, entry] = await Promise.all([
                    getProductConfig(),
                    getPaperRollStock(),
                    getAcRoomPaperStock(),
                    getDryerPlanEntry(dateParam, id),
                ]);
                setProductConfig(config);
                setPaperRollStock(rollStock);
                setAcRoomPaperStock(acStock);

                if (entry) {
                    setOriginalEntry(entry);
                    form.reset(entry);
                } else {
                    toast({ title: "Error", description: "Plan entry not found.", variant: "destructive" });
                    router.push(`/production/plan/dryer?date=${dateParam}`);
                }

            } catch (error) {
                toast({ title: "Error", description: "Could not load required data.", variant: "destructive" });
            } finally {
                setLoading(false);
            }
        };
        fetchInitialData();
    }, [toast, id, dateParam, router, form]);


    const proceedWithSubmit = async (data: DryerPlanFormValues) => {
        if (!dateParam || !originalEntry) {
            toast({ title: "Error", description: "Original data is missing.", variant: "destructive" });
            return;
        }
        setIsSubmitting(true);
        try {
            await updateDryerPlanEntry(dateParam, originalEntry, data);

            toast({
                title: "Plan Updated",
                description: `Updated plan for ${data.design}.`,
            });

            setIsNavigating(true);
            router.push(`/production/plan/dryer?date=${dateParam}`);
        } catch (error) {
            toast({ title: "Error", description: "Failed to update plan entry.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
            setFormDataToSubmit(null);
            setIsWarningAlertOpen(false);
        }
    };
    
    const { netWeight, grossWeight } = React.useMemo(() => {
        if (!watchedValues.design || !watchedValues.width || !paperRollStock) return { netWeight: 0, grossWeight: 0 };
        
        const key = `${watchedValues.design.replace(/[.$#\[\]\/]/g, '_')}-${watchedValues.width}`;
        
        const stock = paperRollStock[key];
        
        if (stock) {
            const gross = (stock.totalProcured || 0) - (stock.usedWeight || 0) - (stock.damagedWeight || 0);
            const net = gross - (stock.blockedWeight || 0);
            return { netWeight: net, grossWeight: gross };
        }

        return { netWeight: 0, grossWeight: 0 };

    }, [watchedValues.design, watchedValues.width, paperRollStock]);
    
     const acRoomStockDisplay = React.useMemo(() => {
        if (!watchedValues.design || !watchedValues.paperSize || !productConfig || !acRoomPaperStock) return null;
        
        const [reqLength, reqWidth] = watchedValues.paperSize.split('x').map(Number);
        if (isNaN(reqLength) || isNaN(reqWidth)) return null;

        // Step 1: Find all possible stock sizes that can fulfill the request
        const allPossibleSizes = productConfig.paperSizeOptions.map(p => p.value);
        const usableSizes = allPossibleSizes.filter(size => {
            const [stockLength, stockWidth] = size.split('x').map(Number);
            if (isNaN(stockLength) || isNaN(stockWidth)) return false;
            
            const canFitAsIs = stockLength >= reqLength && stockWidth >= reqWidth;
            const canFitRotated = stockLength >= reqWidth && stockWidth >= reqLength;
            return canFitAsIs || canFitRotated;
        });

        const parts: string[] = [];

        // Step 2 & 3: Generate keys and lookup stock
        usableSizes.forEach(size => {
            const key = `${watchedValues.design}-${size}`;
            const stock = acRoomPaperStock[key];
            if (stock) {
                const netQuantity = (stock.quantity || 0) - (stock.blocked || 0);
                if (netQuantity > 0) {
                    parts.push(`${size} - ${netQuantity.toLocaleString()} pcs`);
                }
            }
        });
        
        parts.sort((a,b) => a.localeCompare(b));

        if (parts.length === 0) return null;

        return `(Net AC Room: ${parts.join('; ')})`;
    }, [watchedValues.design, watchedValues.paperSize, acRoomPaperStock, productConfig]);


    const calculateWeight = (data: { quantity?: number; paperSize?: string }): number => {
        if (!data.quantity || !data.paperSize) return 0;
        const parts = data.paperSize.split('x');
        if (parts.length !== 2) return 0;
        
        const length = parseFloat(parts[0]);
        const width = parseFloat(parts[1]);

        if (isNaN(length) || isNaN(width)) return 0;
        
        const areaPerPiece = length * width;
        const weightPerSqFt = 0.00625;
        
        return data.quantity * areaPerPiece * weightPerSqFt;
    };

    const requiredWeight = React.useMemo(() => {
       return calculateWeight(form.getValues());
    }, [watchedValues.quantity, watchedValues.paperSize, form]);

    const onSubmit = async (data: DryerPlanFormValues) => {
        if (!originalEntry) return;

        const originalRequiredWeight = calculateWeight(originalEntry);
        const currentAvailableWeight = netWeight + originalRequiredWeight;
        
        if (currentAvailableWeight - 5 < requiredWeight) {
            setFormDataToSubmit(data);
            setIsWarningAlertOpen(true);
        } else {
            await proceedWithSubmit(data);
        }
    };

    if (loading) {
        return (
            <MainLayout>
                <div className="flex justify-center items-center h-full">
                    <Loader2 className="h-8 w-8 animate-spin" />
                </div>
            </MainLayout>
        )
    }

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
                        title="Edit Dryer Plan Entry"
                        description={`Editing plan for ${format(selectedDate, 'PPP')}`}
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
                                <CardTitle>Edit Dryer Entry</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-6">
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
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <FormField
                                            control={form.control}
                                            name="width"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Width</FormLabel>
                                                    <Select onValueChange={(value) => field.onChange(Number(value))} value={String(field.value ?? '')} disabled={!watchedValues.design}>
                                                        <FormControl>
                                                            <SelectTrigger><SelectValue placeholder="Select width" /></SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent>
                                                            {widthOptions.map(w => <SelectItem key={w} value={String(w)}>{w} feet</SelectItem>)}
                                                        </SelectContent>
                                                    </Select>
                                                     {watchedValues.design && watchedValues.width > 0 && (
                                                        <p className="text-xs text-muted-foreground mt-1">
                                                            (Gross: {grossWeight.toFixed(2)} kgs / Net: {netWeight.toFixed(2)} kgs)
                                                        </p>
                                                    )}
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                         <FormField
                                            control={form.control}
                                            name="paperSize"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Paper Size</FormLabel>
                                                    <Select onValueChange={field.onChange} value={field.value} disabled={!watchedValues.width}>
                                                        <FormControl>
                                                            <SelectTrigger><SelectValue placeholder="Select paper size" /></SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent>
                                                            {(paperSizeOptions[watchedValues.width] || []).map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                                        </SelectContent>
                                                    </Select>
                                                     {acRoomStockDisplay && (
                                                         <p className="text-xs text-muted-foreground mt-1">{acRoomStockDisplay}</p>
                                                    )}
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </div>

                                    <FormField
                                        control={form.control}
                                        name="quantity"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Planned Quantity (pcs)</FormLabel>
                                                <FormControl>
                                                    <Input type="number" placeholder="Enter quantity" {...field} value={field.value ?? ""} disabled={!watchedValues.paperSize} />
                                                </FormControl>
                                                 {watchedValues.quantity > 0 && (
                                                    <p className="text-xs text-muted-foreground mt-1">
                                                        (Required Weight ~ {requiredWeight.toFixed(2)} kgs)
                                                    </p>
                                                )}
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </>
                            </CardContent>
                            <CardFooter className="flex justify-end">
                                <Button type="submit" disabled={loading || isSubmitting}>
                                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Save Changes
                                </Button>
                            </CardFooter>
                        </form>
                    </Form>
                </Card>
            </div>
        </MainLayout>
    );
}
