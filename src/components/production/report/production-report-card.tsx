
"use client";

import * as React from "react";
import { format } from "date-fns";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DryerPlanEntry, PackingPlanEntry, Press1PlanEntry, Press2PlanEntry, ProductionReportEntry, PaperRollStockItem, KettlePlanEntry, ReportChemicalUsage, ProductVariable } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Trash2, Pencil, AlertTriangle, PlusCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { addProductionReportEntry, getProductionReportEntry, deleteProductionReportEntry } from "@/data/production-reports-data";
import { calculateWeight, findMappingByPlanId, getProductionPlanEntries } from "@/data/production-plan-data";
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
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { Textarea } from "@/components/ui/textarea";
import { useOrderFormData } from "@/hooks/use-order-form-data";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { ChevronsUpDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import * as z from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useFieldArray } from "react-hook-form";


type ItemType = DryerPlanEntry | Press1PlanEntry | Press2PlanEntry | PackingPlanEntry | KettlePlanEntry;
type MachineType = 'dryer' | 'press1' | 'press2' | 'packing' | 'kettle';

const baseReportSchema = z.object({
    machine: z.enum(['dryer', 'press1', 'press2', 'packing', 'kettle']),
    notes: z.string().optional(),
});

const nonKettleReportSchema = baseReportSchema.extend({
    producedQty: z.coerce.number().min(1, "Production quantity must be greater than 0."),
    bGradeQty: z.coerce.number().optional(),
    paperUsed: z.coerce.number().optional(),
    paperWastage: z.coerce.number().optional(),
});

const kettleReportSchema = baseReportSchema.extend({
    producedQty: z.coerce.number({ required_error: "Production quantity is required." }).min(0.01, "Production must be greater than zero."),
    phValue: z.coerce.number({ required_error: "pH Value is required." }).min(0, "pH cannot be negative."),
    waterTolerance: z.coerce.number({ required_error: "Water Tolerance is required." }).min(0, "Water Tolerance cannot be negative."),
    flowTime: z.coerce.number({ required_error: "Flow Time is required." }).min(0, "Flow Time cannot be negative."),
    chemicalsUsed: z.array(z.object({
        id: z.string(),
        chemicalName: z.string().min(1, "Required"),
        weight: z.coerce.number().min(0.01, "Required"),
    })).optional()
});

const reportSchema = z.discriminatedUnion("machine", [
  nonKettleReportSchema.extend({ machine: z.literal("dryer") }),
  nonKettleReportSchema.extend({ machine: z.literal("press1") }),
  nonKettleReportSchema.extend({ machine: z.literal("press2") }),
  nonKettleReportSchema.extend({ machine: z.literal("packing") }),
  kettleReportSchema.extend({ machine: z.literal("kettle") }),
]);


type ReportFormValues = z.infer<typeof reportSchema>;

function ErrorDetailModal({ error, data, onClose }: { error: string | null; data?: any; onClose: () => void }) {
    if (!error) return null;
    return (
        <AlertDialog open={!!error} onOpenChange={(open) => !open && onClose()}>
            <AlertDialogContent className="max-w-2xl">
                <AlertDialogHeader>
                    <AlertDialogTitle className="flex items-center gap-2">
                       <AlertTriangle className="text-destructive"/> An Error Occurred
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                       There was an issue saving the report. Please see the details below.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="p-4 bg-muted text-destructive rounded-md text-sm space-y-4 font-mono max-h-60 overflow-y-auto">
                    <p className="font-bold text-foreground">Error Message:</p>
                    <p>{error}</p>
                    {data && (
                        <>
                            <p className="font-bold pt-2">Data Sent:</p>
                            <ScrollArea className="max-h-60">
                                <pre className="font-mono text-xs whitespace-pre-wrap">{JSON.stringify(data, null, 2)}</pre>
                            </ScrollArea>
                        </>
                    )}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Close</Button>
                </DialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

interface ProductionReportCardProps {
    item: ItemType;
    machine: MachineType;
    date: Date;
    report?: ProductionReportEntry;
    isFrozen?: boolean;
}

export function ProductionReportCard({ item, machine, date, report: initialReport, isFrozen = false }: ProductionReportCardProps) {
    const { toast } = useToast();
    const { productConfig } = useOrderFormData();
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [isLoading, setIsLoading] = React.useState(false);
    const [existingReport, setExistingReport] = React.useState<ProductionReportEntry | null>(initialReport || null);
    const [openingWeight, setOpeningWeight] = React.useState(0);
    const [closingWeight, setClosingWeight] = React.useState(0);
    const [isDeleteAlertOpen, setIsDeleteAlertOpen] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);
    const [errorData, setErrorData] = React.useState<any>(null);
    const producedQtyRef = React.useRef<HTMLInputElement>(null);

    const dateString = format(date, "yyyy-MM-dd");
    
     const form = useForm<ReportFormValues>({
        resolver: zodResolver(reportSchema),
        defaultValues: {
            machine: machine,
            producedQty: 0,
            bGradeQty: 0,
            paperUsed: 0,
            paperWastage: 0,
            notes: '',
            chemicalsUsed: [],
            phValue: 0,
            waterTolerance: 0,
            flowTime: 0,
        },
    });

    const { control, reset, handleSubmit, watch, trigger } = form;
    const { fields, append, remove } = useFieldArray({
        control, name: "chemicalsUsed"
    });
    
    const { paperUsed, paperWastage } = watch();

    const totalPaperUsedInForm = parseFloat(((Number(paperUsed) || 0) + (Number(paperWastage) || 0)).toFixed(2));

    const fetchReport = React.useCallback(async () => {
        setIsLoading(true);
        try {
            const report = await getProductionReportEntry(dateString, machine, item.id);
            if (report) {
                setExistingReport(report);
                reset({
                    machine: machine,
                    producedQty: report.producedQty || 0,
                    bGradeQty: report.bGradeQty || 0,
                    paperUsed: report.paperUsed || 0,
                    paperWastage: report.paperWastage || 0,
                    notes: report.notes || '',
                    chemicalsUsed: report.chemicalsUsed || [],
                    phValue: report.phValue || 0,
                    waterTolerance: report.waterTolerance || 0,
                    flowTime: report.flowTime || 0,
                });
            } else {
                setExistingReport(null);
                reset({
                    machine: machine, producedQty: 0, bGradeQty: 0, paperUsed: 0, paperWastage: 0,
                    notes: '', chemicalsUsed: [], phValue: 0, waterTolerance: 0, flowTime: 0,
                });
            }

            if (machine === 'dryer') {
                const dryerPlan = item as DryerPlanEntry;
                const stock = await getPaperRollStock();
                const stockKey = `${dryerPlan.design.replace(/[.$#[\]/]/g, '_')}-${dryerPlan.width}`;
                const paperStock = stock[stockKey];
                let openingWeight = 0;
                if (paperStock) {
                    const gross = (paperStock.totalProcured || 0) - (paperStock.usedWeight || 0) - (paperStock.damagedWeight || 0) - (paperStock.inventoryAdjustment || 0);
                    openingWeight = gross + (report?.paperUsed || 0) + (report?.paperWastage || 0); 
                }
                setOpeningWeight(openingWeight);
            }
        } catch(e) {
            console.error("Error fetching report data for card:", e);
        } finally {
            setIsLoading(false);
        }
    }, [dateString, machine, item, reset]);


    React.useEffect(() => {
        setExistingReport(initialReport || null);
    }, [initialReport])

    React.useEffect(() => {
        if (isModalOpen) {
            fetchReport();
            // Use a short delay to ensure the element is rendered before focusing
            setTimeout(() => {
                producedQtyRef.current?.focus();
            }, 100);
        }
    }, [isModalOpen, fetchReport]);

    React.useEffect(() => {
        const used = Number(paperUsed) || 0;
        const wastage = Number(paperWastage) || 0;
        setClosingWeight(parseFloat((openingWeight - used - wastage).toFixed(2)));
    }, [openingWeight, paperUsed, paperWastage]);

    const addChemicalRow = () => {
        append({ id: `new-${Date.now()}`, chemicalName: '', weight: 0 });
    };

    const handleFormSubmit = async (data: ReportFormValues) => {
        setIsLoading(true);
        setError(null);
        setErrorData(null);
        try {
            await addProductionReportEntry(dateString, machine, item.id, data, existingReport, item);
            toast({ title: "Success", description: "Production report has been saved." });
            setIsModalOpen(false);
            // After saving, update the existingReport state to reflect the new data in the card
            fetchReport();
        } catch (error: any) {
            console.error("Failed to save production report", error);
            setError(error.message || "An unknown error occurred while saving.");
            setErrorData(data); // Pass failing data to the modal
        } finally {
            setIsLoading(false);
        }
    }
    
    const handleDelete = async () => {
        setIsLoading(true);
        try {
            await deleteProductionReportEntry(dateString, machine, item.id);
            toast({ title: "Report Deleted", description: "The production entry has been removed." });
            // After deleting, refetch to update the card state (existingReport will become null)
            fetchReport();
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
        if ('design' in item && item.design) return `${(item as DryerPlanEntry).design} - ${(item as DryerPlanEntry).paperSize}`;
        if ('item' in item) return `${item.item.boardType} - ${item.item.thickness}mm - ${item.item.size}ft`;
        return 'Unknown Item';
    }

    const getDetails = () => {
        if (machine === 'kettle') return `Planned Batch: ${(item as KettlePlanEntry).batchWeight.toFixed(2)} MT`;
        if ('item' in item) { // For Press and Packing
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
        
        const title = getTitle();
        const details = machine === 'dryer' ? '' : getDetails();

        return (
            <div className="space-y-1 text-sm">
                <div>{title}</div>
                {details && <div className="text-muted-foreground">{details}</div>}
            </div>
        );
    };

    const plannedQty = 'plannedQuantity' in item ? item.plannedQuantity : ('quantity' in item ? item.quantity : (item as KettlePlanEntry).batchWeight);
    const isCompleted = existingReport && existingReport.producedQty >= plannedQty;

    const totalPaperUsedReport = parseFloat(((existingReport?.paperUsed || 0) + (existingReport?.paperWastage || 0)).toFixed(2));

    return (
        <>
            <ErrorDetailModal error={error} data={errorData} onClose={() => { setError(null); setErrorData(null); }} />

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
                           <ScrollArea className="max-h-[70vh] -mx-6 px-6">
                            <Card className="border-none shadow-none">
                                <CardContent className="pt-6 space-y-4">
                                    {isLoading ? (
                                        <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                                    ) : machine === 'kettle' ? (
                                        <div className="space-y-4">
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <FormField control={control} name="producedQty" render={({ field }) => (<FormItem><FormLabel>Production Quantity (MT)</FormLabel><FormControl><Input ref={producedQtyRef} type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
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
                                                    {fields.map((chem, index) => (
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
                                        </div>
                                    ) : (
                                        <div className="space-y-4">
                                            {machine === 'dryer' && (
                                                <Table>
                                                    <TableBody>
                                                        <TableRow><TableCell className="font-medium">Opening Weight</TableCell><TableCell className="text-right">{openingWeight.toFixed(2)} kgs</TableCell></TableRow>
                                                        <TableRow><TableCell className="font-medium text-destructive">Total Used Weight</TableCell><TableCell className="text-right text-destructive">{totalPaperUsedInForm.toFixed(2)} kgs</TableCell></TableRow>
                                                        <TableRow><TableCell className="font-medium">Closing Weight</TableCell><TableCell className="text-right">{closingWeight.toFixed(2)} kgs</TableCell></TableRow>
                                                        <TableRow><TableCell className="font-medium text-blue-600">Approx Required Weight</TableCell><TableCell className="text-right text-blue-600">{watch('producedQty') ? calculateWeight({quantity: watch('producedQty'), paperSize: (item as DryerPlanEntry).paperSize}).toFixed(2) : 0} kgs</TableCell></TableRow>
                                                    </TableBody>
                                                </Table>
                                            )}
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
                                                <FormField control={control} name="producedQty" render={({ field }) => (<FormItem><FormLabel>Production (pcs)</FormLabel><FormControl><Input ref={producedQtyRef} type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                                {machine === 'dryer' ? (
                                                    <>
                                                        <FormField control={control} name="paperUsed" render={({ field }) => (<FormItem><FormLabel>Paper Used (kgs)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                                        <FormField control={control} name="paperWastage" render={({ field }) => (<FormItem><FormLabel>Paper Wastage (kgs)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                                    </>
                                                ) : (
                                                    <FormField control={control} name="bGradeQty" render={({ field }) => (<FormItem><FormLabel>B-Grade Qty (pcs)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                                )}
                                            </div>
                                             <FormField control={control} name="notes" render={({ field }) => (<FormItem><FormLabel>Notes</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                            </ScrollArea>
                            <DialogFooter className="pt-6">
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

            <Card className={isFrozen ? "border-blue-500/20 bg-blue-500/10" : ""}>
                <CardHeader className="flex flex-row items-start justify-between p-3">
                    <div>
                        <CardTitle className="text-sm">{getTitle()}</CardTitle>
                        <CardDescription className="text-xs">{getDetails()}</CardDescription>
                    </div>
                    {!isFrozen && (
                        <div className="flex items-center gap-1">
                            <TooltipProvider>
                                {existingReport && (
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button variant="ghost" size="icon" onClick={() => setIsDeleteAlertOpen(true)} disabled={isLoading || isFrozen}>
                                                <Trash2 className="h-4 w-4 text-destructive" />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent><p>Delete Report</p></TooltipContent>
                                    </Tooltip>
                                )}
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button variant="ghost" size="icon" onClick={() => setIsModalOpen(true)} disabled={isFrozen}>
                                            <Pencil className="h-4 w-4" />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent><p>{existingReport ? "Edit Report" : "Add Report"}</p></TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        </div>
                    )}
                </CardHeader>
                <CardContent className="p-3 pt-0">
                    <div className="flex justify-between items-center text-xs">
                        {machine === 'kettle' ? (
                            <>
                                <Badge variant={isCompleted ? "default" : "secondary"}>
                                    Planned: {plannedQty.toFixed(2)} MT
                                </Badge>
                                <Badge variant="outline">
                                    Produced: {existingReport?.producedQty || 0} MT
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
                                Used: {totalPaperUsedReport.toFixed(2)}kg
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
