
"use client";

import * as React from "react";
import { format } from "date-fns";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DryerPlanEntry, PackingPlanEntry, Press1PlanEntry, Press2PlanEntry, ProductionReportEntry, PaperRollStockItem, KettlePlanEntry, ReportChemicalUsage, ProductVariable } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Trash2, Pencil, AlertTriangle, PlusCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { addProductionReportEntry, getProductionReportEntry, deleteProductionReportEntry } from "@/data/production-reports-data";
import { getPaperRollStock } from "@/data/inventory-data";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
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
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from "../ui/tooltip";
import { Textarea } from "@/components/ui/textarea";
import { useOrderFormData } from "@/hooks/use-order-form-data";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { ChevronsUpDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Form, FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import * as z from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useFieldArray } from "react-hook-form";


type ItemType = DryerPlanEntry | Press1PlanEntry | Press2PlanEntry | PackingPlanEntry | KettlePlanEntry;
type MachineType = 'dryer' | 'press1' | 'press2' | 'packing' | 'kettle';

const reportSchema = z.object({
    producedQty: z.coerce.number().optional(),
    bGradeQty: z.coerce.number().optional(),
    paperUsed: z.coerce.number().optional(),
    paperWastage: z.coerce.number().optional(),
    phValue: z.coerce.number({ required_error: "pH Value is required." }).min(0, "pH cannot be negative."),
    waterTolerance: z.coerce.number({ required_error: "Water Tolerance is required." }).min(0, "Water Tolerance cannot be negative."),
    flowTime: z.coerce.number({ required_error: "Flow Time is required." }).min(0, "Flow Time cannot be negative."),
    notes: z.string().optional(),
    chemicalsUsed: z.array(z.object({
        id: z.string(),
        chemicalName: z.string().min(1, "Required"),
        weight: z.coerce.number().min(0.01, "Required"),
    })).optional()
});

type ReportFormValues = z.infer<typeof reportSchema>;


const calculateWeight = (quantity: number, paperSize: string): number => {
    if (!quantity || !paperSize) return 0;
    const parts = paperSize.split('x');
    if (parts.length !== 2) return 0;
    const length = parseFloat(parts[0]);
    const width = parseFloat(parts[1]);
    if (isNaN(length) || isNaN(width)) return 0;
    const areaPerPiece = length * width;
    const weightPerSqFt = 0.00625;
    return Math.round((quantity * areaPerPiece * weightPerSqFt) * 100) / 100;
};

function ErrorDetailModal({ error, onClose }: { error: string | null, onClose: () => void }) {
    if (!error) return null;
    return (
        <AlertDialog open={!!error} onOpenChange={onClose}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle className="flex items-center gap-2">
                        <AlertTriangle className="text-destructive" />
                        An Error Occurred
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        The following error was encountered during the operation. This might be due to incomplete data or a problem connecting to the database.
                        If a report was created before inventory mapping was implemented, it may need to be deleted and recreated.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="py-4 my-4 bg-muted text-muted-foreground p-4 rounded-lg text-sm overflow-y-auto max-h-60">
                    <p className="font-bold text-foreground">Error Details:</p>
                    <p>{error}</p>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Close</Button>
                </DialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}

interface ProductionReportCardProps {
    item: ItemType;
    machine: MachineType;
    date: Date;
}

export function ProductionReportCard({ item, machine, date }: ProductionReportCardProps) {
    const { toast } = useToast();
    const { productConfig } = useOrderFormData();
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [isLoading, setIsLoading] = React.useState(false);
    const [existingReport, setExistingReport] = React.useState<ProductionReportEntry | null>(null);
    const [openingWeight, setOpeningWeight] = React.useState(0);
    const [closingWeight, setClosingWeight] = React.useState(0);
    const [isDeleteAlertOpen, setIsDeleteAlertOpen] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);

    const dateString = format(date, "yyyy-MM-dd");
    
     const form = useForm<ReportFormValues>({
        resolver: zodResolver(reportSchema),
        defaultValues: {
            producedQty: undefined,
            bGradeQty: undefined,
            paperUsed: undefined,
            paperWastage: undefined,
            notes: '',
            chemicalsUsed: [],
            phValue: undefined,
            waterTolerance: undefined,
            flowTime: undefined,
        },
    });

    const { control, reset, handleSubmit, watch } = form;
    const { fields, append, remove } = useFieldArray({
        control, name: "chemicalsUsed"
    });
    
    const { producedQty, paperUsed, paperWastage } = watch();
    
    const producedWeight = React.useMemo(() => {
        if (machine === 'dryer') {
            return calculateWeight(Number(producedQty) || 0, (item as DryerPlanEntry).paperSize);
        }
        return 0;
    }, [producedQty, item, machine]);

    const fetchReport = React.useCallback(async () => {
        setIsLoading(true);
        const report = await getProductionReportEntry(dateString, machine, item.id);
        if (report) {
            setExistingReport(report);
            reset({
                producedQty: report.producedQty || undefined,
                bGradeQty: report.bGradeQty || undefined,
                paperUsed: report.paperUsed || undefined,
                paperWastage: report.paperWastage || undefined,
                notes: report.notes || '',
                chemicalsUsed: report.chemicalsUsed || [],
                phValue: report.phValue || undefined,
                waterTolerance: report.waterTolerance || undefined,
                flowTime: report.flowTime || undefined,
            });
        } else {
            setExistingReport(null);
            reset({
                producedQty: undefined,
                bGradeQty: undefined,
                paperUsed: undefined,
                paperWastage: undefined,
                notes: '',
                chemicalsUsed: [],
                phValue: undefined,
                waterTolerance: undefined,
                flowTime: undefined,
            });
        }

        if (machine === 'dryer') {
            const dryerItem = item as DryerPlanEntry;
            const stock = await getPaperRollStock();
            const stockKey = `${dryerItem.design.replace(/[.$#\[\]\/]/g, '_')}-${dryerItem.width}`;
            const paperStock = stock[stockKey];
            if (paperStock) {
                const gross = (paperStock.totalProcured || 0) - (paperStock.usedWeight || 0) - (paperStock.damagedWeight || 0);
                setOpeningWeight(gross + (report?.paperUsed || 0) + (report?.paperWastage || 0)); 
            }
        }
        setIsLoading(false);
    }, [dateString, machine, item, reset]);


    React.useEffect(() => {
        if(isModalOpen) {
            fetchReport();
        }
    }, [isModalOpen, fetchReport])

    React.useEffect(() => {
        const used = Number(paperUsed) || 0;
        const wastage = Number(paperWastage) || 0;
        setClosingWeight(openingWeight - used - wastage);
    }, [openingWeight, paperUsed, paperWastage]);

    const addChemicalRow = () => {
        append({ id: `new-${Date.now()}`, chemicalName: '', weight: 0 });
    };

    const handleFormSubmit = async (data: ReportFormValues) => {
        setIsLoading(true);
        let reportEntry: Omit<ProductionReportEntry, 'id'>;
        try {
            if(machine === 'dryer') {
                 const numericProduced = data.producedQty || 0;
                 const numericPaperUsed = data.paperUsed || 0;
                 if (!existingReport && openingWeight <= 0) {
                    toast({ title: "Stock Unavailable", description: "Paper stock is not available for production.", variant: "destructive"});
                    setIsLoading(false);
                    return;
                 }
                 if (!existingReport && closingWeight < 0) {
                     toast({ title: "Insufficient Stock", description: "Paper stock not enough for production.", variant: "destructive" });
                     setIsLoading(false);
                     return;
                 }

                 if (numericProduced <= 0 || numericPaperUsed <= 0) {
                     toast({ title: "Invalid Input", description: "Produced Quantity and Paper Used must be greater than zero.", variant: "destructive"});
                     setIsLoading(false);
                     return;
                 }
                reportEntry = {
                    id: item.id,
                    planId: item.id,
                    producedQty: numericProduced,
                    paperUsed: numericPaperUsed,
                    paperWastage: data.paperWastage || 0,
                    openingWeight: openingWeight,
                    closingWeight: closingWeight,
                    notes: data.notes || "",
                };
            } else if (machine === 'kettle') {
                const numericProduced = data.producedQty || 0;
                if(numericProduced <= 0) {
                     toast({ title: "Invalid Quantity", description: "Please enter a valid production quantity.", variant: "destructive"});
                     setIsLoading(false);
                     return;
                }
                if (!data.phValue || !data.waterTolerance || !data.flowTime) {
                    toast({ title: "Missing Fields", description: "pH, Water Tolerance, and Flow Time are mandatory.", variant: "destructive"});
                    setIsLoading(false);
                    return;
                }
                reportEntry = {
                    id: item.id,
                    planId: item.id,
                    producedQty: numericProduced,
                    batchWeight: (item as KettlePlanEntry).batchWeight,
                    chemicalsUsed: data.chemicalsUsed?.map(c => ({...c, weight: Number(c.weight)})).filter(c => c.chemicalName && c.weight > 0),
                    notes: data.notes || "",
                    phValue: data.phValue,
                    waterTolerance: data.waterTolerance,
                    flowTime: data.flowTime,
                };
            } else {
                const numericProduced = data.producedQty;
                if (!numericProduced || numericProduced <= 0) {
                    toast({ title: "Invalid Quantity", description: "Please enter a valid production quantity.", variant: "destructive"});
                    setIsLoading(false);
                    return;
                }
                reportEntry = {
                    id: item.id,
                    planId: item.id,
                    producedQty: numericProduced,
                    bGradeQty: data.bGradeQty || 0,
                    notes: data.notes || "",
                };
            }

            await addProductionReportEntry(dateString, machine, item.id, reportEntry, item);
            toast({ title: "Success", description: "Production report has been saved." });
            setIsModalOpen(false);
            fetchReport(); // Refetch to update the card display
        } catch (error: any) {
            console.error("Failed to save production report", error);
            setError(error.message || "An unknown error occurred while saving.");
        } finally {
            setIsLoading(false);
        }
    }
    
    const handleDelete = async () => {
        setIsLoading(true);
        try {
            await deleteProductionReportEntry(dateString, machine, item.id);
            toast({ title: "Report Deleted", description: "The production entry has been removed." });
            fetchReport(); // Refetch to reset the card
        } catch(error: any) {
             console.error("Failed to delete report entry", error);
             setError(error.message || "An unknown error occurred during deletion.");
        } finally {
            setIsLoading(false);
            setIsDeleteAlertOpen(false);
        }
    };
    
    const getTitle = () => {
        if (machine === 'kettle') return `Production: ${(item as KettlePlanEntry).productionType}`;
        if ('designName' in item) return `${item.designName} - ${item.paperSize}`; // For DryerPlanEntry
        if ('item' in item) return `${item.item.boardType} - ${item.item.thickness}mm - ${item.item.size}ft`;
        return 'Unknown Item';
    }

    const getDetails = () => {
        if (machine === 'kettle') return `Planned Batch: ${(item as KettlePlanEntry).batchWeight} MT`;
        if ('item' in item) {
            const details = [item.item.lamination];
            if (item.item.laminateFinish) details.push(item.item.laminateFinish);
            
            const shouldShowSide2 = item.item.side2Design && !(item.item.lamination === 'BSL' && item.item.side1Design === item.item.side2Design);
            details.push(`${item.item.side1Design}${shouldShowSide2 ? ` / ${item.item.side2Design}` : ''}`);
            return details.join(' - ');
        }
        return `Width: ${item.width}ft`;
    }
    
    const getModalDescription = () => {
        if (machine === 'kettle') return `Log production for the ${(item as KettlePlanEntry).batchWeight} MT batch.`;
        if ('item' in item) { // For Press and Packing
            return (
                <div className="space-y-1 text-sm">
                    <div>{getTitle()}</div>
                    <div className="text-muted-foreground">{getDetails()}</div>
                </div>
            );
        }
        // For Dryer
        return getTitle();
    };

    const plannedQty = 'plannedQuantity' in item ? item.plannedQuantity : ('quantity' in item ? item.quantity : (item as KettlePlanEntry).batchWeight);
    const isCompleted = existingReport && existingReport.producedQty >= plannedQty;

    const totalPaperUsed = (existingReport?.paperUsed || 0) + (existingReport?.paperWastage || 0);

    return (
        <>
            <ErrorDetailModal error={error} onClose={() => setError(null)} />

            <AlertDialog open={isDeleteAlertOpen} onOpenChange={setIsDeleteAlertOpen}>
                <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                    <AlertDialogDescription>
                    This action will permanently delete the production report entry for this item. This cannot be undone.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
                </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Add Production Report</DialogTitle>
                        <DialogDescription asChild>{getModalDescription()}</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={handleSubmit(handleFormSubmit)}>
                             {machine === 'kettle' ? (
                                <ScrollArea className="max-h-[60vh] -mx-6 px-6">
                                     <Card className="border-none shadow-none">
                                        <CardContent className="p-0 space-y-4 pt-4">
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <FormField control={control} name="producedQty" render={({ field }) => (<FormItem><FormLabel>Production Quantity (MT)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                                <FormField control={control} name="phValue" render={({ field }) => (<FormItem><FormLabel>pH Value</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                                <FormField control={control} name="waterTolerance" render={({ field }) => (<FormItem><FormLabel>Water Tolerance</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                                <FormField control={control} name="flowTime" render={({ field }) => (<FormItem><FormLabel>Flow Time</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                            </div>
                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between">
                                                    <FormLabel>Chemicals Used</FormLabel>
                                                    <Button type="button" size="sm" variant="outline" onClick={addChemicalRow}><PlusCircle className="mr-2 h-4 w-4" /> Add</Button>
                                                </div>
                                                <div className="space-y-2">
                                                    {fields.map((chem: any, index: number) => (
                                                        <div key={chem.id || index} className="grid grid-cols-12 gap-2 items-center">
                                                            <div className="col-span-7">
                                                            <FormField control={control} name={`chemicalsUsed.${index}.chemicalName`} render={({ field }) => (<FormItem><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select chemical" /></SelectTrigger></FormControl><SelectContent>{productConfig?.chemicalNames.map(c => <SelectItem key={c.id} value={c.value}>{c.value}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>)} />
                                                        </div>
                                                        <div className="col-span-4">
                                                                <FormField control={control} name={`chemicalsUsed.${index}.weight`} render={({ field }) => (<FormItem><FormControl><Input type="number" placeholder="Weight (kgs)" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                                        </div>
                                                        <Button type="button" variant="ghost" size="icon" className="col-span-1" onClick={() => remove(index)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                                    </div>
                                                ))}
                                                </div>
                                            </div>
                                            <FormField control={control} name="notes" render={({ field }) => (<FormItem><FormLabel>Notes</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </CardContent>
                                    </Card>
                                </ScrollArea>
                            ) : (
                               <div className="space-y-4 py-4">
                                 {machine === 'dryer' && (
                                    <Table>
                                        <TableBody>
                                            <TableRow><TableCell className="font-medium">Opening Weight</TableCell><TableCell className="text-right">{openingWeight.toFixed(2)} kgs</TableCell></TableRow>
                                            <TableRow><TableCell className="font-medium text-blue-600">Approx Required Weight</TableCell><TableCell className="text-right text-blue-600">{producedWeight.toFixed(2)} kgs</TableCell></TableRow>
                                            <TableRow><TableCell className="font-medium">Closing Weight</TableCell><TableCell className="text-right">{closingWeight.toFixed(2)} kgs</TableCell></TableRow>
                                        </TableBody>
                                    </Table>
                                 )}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <FormField control={control} name="producedQty" render={({ field }) => (<FormItem><Label>Production (pcs)</Label><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                    {machine === 'dryer' ? (
                                        <>
                                            <FormField control={control} name="paperUsed" render={({ field }) => (<FormItem><Label>Paper Used (kgs)</Label><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                            <FormField control={control} name="paperWastage" render={({ field }) => (<FormItem><Label>Paper Wastage (kgs)</Label><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </>
                                    ) : (
                                         <FormField control={control} name="bGradeQty" render={({ field }) => (<FormItem><Label>B-Grade Qty (pcs)</Label><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                    )}
                                </div>
                                <FormField control={control} name="notes" render={({ field }) => (<FormItem><Label>Notes</Label><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>)} />
                                </div>
                            )}
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                                <Button type="submit" disabled={isLoading}>
                                    {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Save Report
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

            <Card>
                <CardHeader className="flex flex-row items-start justify-between p-3">
                    <div>
                        <CardTitle className="text-sm">{getTitle()}</CardTitle>
                        <CardDescription className="text-xs">{getDetails()}</CardDescription>
                    </div>
                     <div className="flex items-center gap-1">
                        <TooltipProvider>
                            {existingReport && (
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button variant="ghost" size="icon" onClick={() => setIsDeleteAlertOpen(true)} disabled={isLoading}>
                                            <Trash2 className="h-4 w-4 text-destructive" />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent><p>Delete Report</p></TooltipContent>
                                </Tooltip>
                            )}
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button variant="ghost" size="icon" onClick={() => setIsModalOpen(true)}>
                                        <Pencil className="h-4 w-4" />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent><p>{existingReport ? "Edit Report" : "Add Report"}</p></TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    </div>
                </CardHeader>
                <CardContent className="p-3 pt-0">
                    <div className="flex justify-between items-center text-xs">
                        {machine === 'kettle' ? (
                            <>
                                <Badge variant={isCompleted ? "default" : "secondary"}>
                                    Planned Batch: {plannedQty} MT
                                </Badge>
                                <Badge variant="outline">
                                    Prod Batch: {existingReport?.producedQty || 0} MT
                                </Badge>
                            </>
                        ) : (
                            <>
                                <Badge variant={isCompleted ? "default" : "secondary"}>
                                    Plan: {plannedQty} pcs
                                </Badge>
                                <Badge variant="outline">
                                    Prod: {existingReport?.producedQty || 0} pcs
                                </Badge>
                            </>
                        )}
                        
                        {machine === 'dryer' ? (
                            <Badge variant="outline" className="text-blue-600">
                                Used: {totalPaperUsed.toFixed(1)}kg
                            </Badge>
                        ) : machine !== 'kettle' ? (
                            <Badge variant="outline" className="text-destructive">
                                B-Grade: {existingReport?.bGradeQty || 0}
                            </Badge>
                        ) : null}
                    </div>
                </CardContent>
            </Card>
        </>
    );
}
