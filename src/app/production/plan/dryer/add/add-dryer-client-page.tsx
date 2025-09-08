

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
import { addDryerPlanEntry } from "@/data/production-plan-data";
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
            width: undefined as any,
            paperSize: "",
            quantity: undefined as any,
        },
    });
    
    const watchedDesign = form.watch('design');
    const watchedWidth = form.watch('width');
    const watchedPaperSize = form.watch('paperSize');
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
            
            const weightToBlock = calculateWeight(data);
            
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
        if (!watchedDesign || !watchedWidth || !paperRollStock) return { netWeight: 0, grossWeight: 0 };
        
        const key = `${watchedDesign.replace(/[.$#\[\]\/]/g, '_')}-${watchedWidth}`;
        
        const stock = paperRollStock[key];
        
        if (stock) {
            const gross = (stock.totalProcured || 0) - (stock.usedWeight || 0) - (stock.damagedWeight || 0) - (stock.inventoryAdjustment || 0);
            const net = gross - (stock.blockedWeight || 0);
            return { netWeight: net, grossWeight: gross };
        }

        return { netWeight: 0, grossWeight: 0 };

    }, [watchedDesign, watchedWidth, paperRollStock]);
    
     const acRoomStockDisplay = React.useMemo(() => {
        if (!watchedDesign || !watchedPaperSize || !productConfig || !acRoomPaperStock) return null;
        
        const [reqLength, reqWidth] = watchedPaperSize.split('x').map(Number);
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
            const key = `${watchedDesign}-${size}`;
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
    }, [watchedDesign, watchedPaperSize, acRoomPaperStock, productConfig]);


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
        const { quantity, paperSize } = form.getValues();
        return calculateWeight({ quantity, paperSize });
    }, [watchedQuantity, watchedPaperSize, form]);


    const onSubmit = async (data: DryerPlanFormValues) => {
        if (netWeight - 5 < requiredWeight) {
            setFormDataToSubmit(data);
            setIsWarningAlertOpen(true);
        } else {
            await proceedWithSubmit(data);
        }
    };

    const handleCancel = () => {
        setIsNavigating(true);
        router.push(`/production/plan/dryer?date=${dateParam}`);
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
                                                        <Select onValueChange={(value) => field.onChange(Number(value))} value={String(field.value ?? '')} disabled={!watchedDesign}>
                                                            <FormControl>
                                                                <SelectTrigger><SelectValue placeholder="Select width" /></SelectTrigger>
                                                            </FormControl>
                                                            <SelectContent>
                                                                {widthOptions.map(w => <SelectItem key={w} value={String(w)}>{w} feet</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                         {watchedDesign && watchedWidth > 0 && (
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
                                                        <Select onValueChange={field.onChange} value={field.value} disabled={!watchedWidth}>
                                                            <FormControl>
                                                                <SelectTrigger><SelectValue placeholder="Select paper size" /></SelectTrigger>
                                                            </FormControl>
                                                            <SelectContent>
                                                                {(paperSizeOptions[watchedWidth] || []).map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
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
                                                        <Input type="number" placeholder="Enter quantity" {...field} value={field.value ?? ""} disabled={!watchedPaperSize} />
                                                    </FormControl>
                                                     {watchedQuantity > 0 && (
                                                        <p className="text-xs text-muted-foreground mt-1">
                                                            (Approx Required Weight ~ {requiredWeight.toFixed(2)} kgs)
                                                        </p>
                                                    )}
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </>
                                )}
                            </CardContent>
                            <CardFooter className="flex justify-end gap-2">
                                <Button type="button" variant="outline" onClick={handleCancel}>Cancel</Button>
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
