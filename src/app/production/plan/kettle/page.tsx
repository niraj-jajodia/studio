

"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, Trash2, Pencil } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { KettlePlanEntry, KettleProductionType } from "@/lib/types";
import { getKettlePlanEntries, addKettlePlanEntry, updateKettlePlanEntry, deleteKettlePlanEntry } from "@/data/production-plan-data";
import { getProductionReports } from "@/data/production-reports-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format, parseISO } from "date-fns";
import { useSearchParams } from "next/navigation";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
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


const kettlePlanSchema = z.object({
  productionType: z.enum(["UF", "MF"], { required_error: "Production type is required." }),
  batchWeight: z.coerce.number().min(0.01, "Batch weight must be greater than zero."),
});

type KettlePlanFormValues = z.infer<typeof kettlePlanSchema>;

export default function KettlePlanPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const searchParams = useSearchParams();
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [entries, setEntries] = React.useState<KettlePlanEntry[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [entryToEdit, setEntryToEdit] = React.useState<KettlePlanEntry | null>(null);
    const [entryToDelete, setEntryToDelete] = React.useState<KettlePlanEntry | null>(null);
    const [isFrozen, setIsFrozen] = React.useState(false);

    const isEditMode = !!entryToEdit;

    const form = useForm<KettlePlanFormValues>({
        resolver: zodResolver(kettlePlanSchema),
        defaultValues: { productionType: "UF", batchWeight: undefined },
    });
    
    const fetchKettlePlan = React.useCallback(async (date: string) => {
        setLoading(true);
        try {
            const [fetchedEntries, allReports] = await Promise.all([
                getKettlePlanEntries(date),
                getProductionReports()
            ]);
            setEntries(fetchedEntries);
            setIsFrozen(!!allReports[date]?.isFrozen);
        } catch (error) {
            toast({ title: "Error", description: "Could not load kettle plan.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        if (dateParam) {
            fetchKettlePlan(dateParam);
        }
    }, [dateParam, fetchKettlePlan]);


    const handleOpenModal = (entry: KettlePlanEntry | null) => {
        if (entry) {
            setEntryToEdit(entry);
            form.reset({
                productionType: entry.productionType,
                batchWeight: entry.batchWeight,
            });
        } else {
            setEntryToEdit(null);
            form.reset({ productionType: "UF", batchWeight: undefined });
        }
        setIsModalOpen(true);
    };

    const onSubmit = async (data: KettlePlanFormValues) => {
        if (!dateParam) return;
        setIsSubmitting(true);
        try {
            if (isEditMode && entryToEdit) {
                await updateKettlePlanEntry(dateParam, entryToEdit.id, data);
                toast({ title: "Success", description: "Kettle plan entry updated." });
            } else {
                await addKettlePlanEntry(dateParam, data);
                toast({ title: "Success", description: "New kettle plan entry added." });
            }
            setIsModalOpen(false);
            fetchKettlePlan(dateParam);
        } catch (error) {
            toast({ title: "Error", description: "Failed to save entry.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handleDelete = async () => {
        if (!entryToDelete || !dateParam) return;
        try {
            await deleteKettlePlanEntry(dateParam, entryToDelete.id);
            toast({ title: "Deleted", description: "Kettle plan entry has been deleted.", variant: "destructive"});
            fetchKettlePlan(dateParam);
        } catch(error) {
            toast({ title: "Error", description: "Could not delete entry.", variant: "destructive"});
        } finally {
            setEntryToDelete(null);
        }
    };

    return (
        <MainLayout>
            <AlertDialog open={!!entryToDelete} onOpenChange={() => setEntryToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will permanently delete this Kettle plan entry.</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            
            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{isEditMode ? 'Edit' : 'Add'} Kettle Plan</DialogTitle>
                        <DialogDescription>Select production type and batch weight.</DialogDescription>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
                            <FormField
                                control={form.control}
                                name="productionType"
                                render={({ field }) => (
                                    <FormItem className="space-y-3">
                                        <FormLabel>Production Type</FormLabel>
                                        <FormControl>
                                            <RadioGroup onValueChange={field.onChange} value={field.value} className="flex space-x-4">
                                                <FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="UF" /></FormControl><FormLabel className="font-normal">UF</FormLabel></FormItem>
                                                <FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="MF" /></FormControl><FormLabel className="font-normal">MF</FormLabel></FormItem>
                                            </RadioGroup>
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="batchWeight"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Batch Weight (MT)</FormLabel>
                                        <FormControl><Input type="number" placeholder="Enter weight in MT" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                                <Button type="submit" disabled={isSubmitting}>{isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save Plan</Button>
                            </DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader title="Kettle Plan" description={`Planning for ${format(selectedDate, 'PPP')}`} />
                    <div className="flex gap-2">
                         <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href={`/production/plan?date=${dateParam}`}>
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back
                            </Link>
                        </Button>
                        {!isFrozen && (
                        <Button onClick={() => handleOpenModal(null)}>
                            <PlusCircle className="mr-2 h-4 w-4" />
                            Add Plan
                        </Button>
                        )}
                    </div>
                </div>
                
                 <Card>
                    <CardHeader><CardTitle>Planned Batches</CardTitle><CardDescription>List of all kettle batches planned for this date.</CardDescription></CardHeader>
                    <CardContent>
                        {loading ? <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        : entries.length === 0 ? <div className="text-center p-8 text-muted-foreground">No kettle batches planned for this date.</div>
                        : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-[200px]">Production Type</TableHead>
                                        <TableHead className="text-right">Batch Weight (MT)</TableHead>
                                        {!isFrozen && <TableHead className="w-[120px] text-right">Actions</TableHead>}
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {entries.map(entry => (
                                        <TableRow key={entry.id}>
                                            <TableCell className="font-medium">{entry.productionType}</TableCell>
                                            <TableCell className="text-right">{entry.batchWeight.toLocaleString()}</TableCell>
                                            {!isFrozen && (
                                            <TableCell className="text-right">
                                                <Button variant="ghost" size="icon" onClick={() => handleOpenModal(entry)}><Pencil className="h-4 w-4" /></Button>
                                                <Button variant="ghost" size="icon" onClick={() => setEntryToDelete(entry)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                            </TableCell>
                                            )}
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </CardContent>
                </Card>

            </div>
        </MainLayout>
    );
}
