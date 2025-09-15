

"use client";

import * as React from "react";
import * as z from "zod";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, CalendarIcon, Pencil, Trash2, Wallet, ArrowDown, ArrowUp, Settings, Upload, Eye, Download, GitMerge, Replace, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { DailyCashExpense, Wallet as WalletType, ProductConfig, CashExpenseTotals } from "@/lib/types";
import { getDailyCashExpenses, addOrUpdateDailyCashExpense, deleteDailyCashExpense, getWallets, getCashExpenseTotals, mergeCashExpenses } from "@/data/cash-expense-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { format, parseISO, isSameDay, startOfWeek, endOfWeek, eachWeekOfInterval, isWithinInterval } from "date-fns";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getProductConfig } from "@/data/firebase-data";
import { Carousel, CarouselApi, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import { DateRange } from "react-day-picker";


const expenseItemSchema = z.object({
  id: z.string(),
  walletId: z.string().min(1, "Wallet is required."),
  description: z.string().min(1, "Description is required."),
  amount: z.coerce.number().min(0.01, "Amount must be > 0."),
  category: z.string().min(1, "Category is required."),
});

const formSchema = z.object({
  date: z.date({ required_error: "Date is required." }),
  creditItems: z.array(expenseItemSchema),
  debitItems: z.array(expenseItemSchema),
  slipFile: z.instanceof(File).optional(),
});

type FormValues = z.infer<typeof formSchema>;

type WeeklyExpenses = {
    weekKey: string;
    label: string;
    expenses: DailyCashExpense[];
}

type MergeReplaceState = {
    fromData: DailyCashExpense & { slipFile?: File };
    targetDate: string;
}

const descriptionToCategoryMap: Record<string, { category: string; type: 'income' | 'debit' }> = {
    'daala': { category: 'Daala Received', type: 'income' },
    'salary': { category: 'Staff Salary', type: 'debit' },
    'advance': { category: 'Staff Advance', type: 'debit' },
    'gas cylinder': { category: 'Canteen', type: 'debit' },
    'khori': { category: 'Firewood', type: 'debit' },
    'labour': { category: 'Labour Expenses', type: 'debit' },
};


export default function CashExpensesPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const [expenses, setExpenses] = React.useState<DailyCashExpense[]>([]);
    const [wallets, setWallets] = React.useState<WalletType[]>([]);
    const [totals, setTotals] = React.useState<CashExpenseTotals>({ totalCredit: 0, totalDebit: 0 });
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [loading, setLoading] = React.useState(true);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [isBalanceModalOpen, setIsBalanceModalOpen] = React.useState(false);
    const [isCsvModalOpen, setIsCsvModalOpen] = React.useState(false);
    const [csvDateRange, setCsvDateRange] = React.useState<DateRange | undefined>(undefined);
    const [entryToEdit, setEntryToEdit] = React.useState<DailyCashExpense | null>(null);
    const [entryToDelete, setEntryToDelete] = React.useState<DailyCashExpense | null>(null);
    const [mergeState, setMergeState] = React.useState<MergeReplaceState | null>(null);
    const [carouselApi, setCarouselApi] = React.useState<CarouselApi>();
    const [currentWeekIndex, setCurrentWeekIndex] = React.useState(0);
    const [errorDetails, setErrorDetails] = React.useState<string | null>(null);

    const isEditMode = !!entryToEdit;

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: { date: new Date(), creditItems: [], debitItems: [], slipFile: undefined },
    });

    const { fields: creditFields, append: appendCredit, remove: removeCredit } = useFieldArray({ control: form.control, name: "creditItems" });
    const { fields: debitFields, append: appendDebit, remove: removeDebit } = useFieldArray({ control: form.control, name: "debitItems" });
    const { setValue } = form;

    const handleDescriptionBlur = (description: string, index: number, type: 'credit' | 'debit') => {
        const lowerCaseDesc = description.toLowerCase();
        for (const keyword in descriptionToCategoryMap) {
            if (lowerCaseDesc.includes(keyword)) {
                const mapEntry = descriptionToCategoryMap[keyword];
                if ((type === 'credit' && mapEntry.type === 'income') || (type === 'debit' && mapEntry.type === 'debit')) {
                    const fieldName = `${type}Items.${index}.category` as const;
                    setValue(fieldName, mapEntry.category, { shouldValidate: true });
                    break;
                }
            }
        }
    };


    const fetchWalletsAndExpenses = React.useCallback(async () => {
        setLoading(true);
        try {
            const [walletData, expenseData, pConfig, totalsData] = await Promise.all([
                getWallets(),
                getDailyCashExpenses(),
                getProductConfig(),
                getCashExpenseTotals(),
            ]);
            setWallets(walletData);
            setExpenses(expenseData);
            setProductConfig(pConfig);
            setTotals(totalsData);
        } catch (error) {
            toast({ title: "Error", description: "Failed to load expense data.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        fetchWalletsAndExpenses();
    }, [fetchWalletsAndExpenses]);
    
    React.useEffect(() => {
        if (!carouselApi) return;
        
        const onSelect = (api: CarouselApi) => {
            setCurrentWeekIndex(api.selectedScrollSnap());
        };

        onSelect(carouselApi);
        carouselApi.on("select", onSelect);

        return () => {
            carouselApi.off("select", onSelect);
        };
    }, [carouselApi]);


    const handleOpenModal = (entry: DailyCashExpense | null) => {
        if (entry) {
            setEntryToEdit(entry);
            form.reset({
                date: parseISO(entry.date),
                creditItems: entry.creditItems || [],
                debitItems: entry.debitItems || [],
                slipFile: undefined,
            });
        } else {
            setEntryToEdit(null);
            // When adding, we only want to submit the *new* items.
            form.reset({
                date: new Date(),
                creditItems: [],
                debitItems: [],
                slipFile: undefined,
            });
        }
        setIsModalOpen(true);
    };

    const onSubmit = async (data: FormValues) => {
        setIsSubmitting(true);
        try {
            const dateHasChanged = isEditMode && entryToEdit && !isSameDay(data.date, parseISO(entryToEdit.date));
    
            if (dateHasChanged) {
                const newDateString = format(data.date, "yyyy-MM-dd");
                const entryExistsOnNewDate = expenses.some(exp => exp.date === newDateString);
                
                if (entryExistsOnNewDate) {
                    setMergeState({ 
                        fromData: { ...data, date: entryToEdit!.date, slipFile: data.slipFile }, // Use old date for 'from'
                        targetDate: newDateString
                    });
                    setIsModalOpen(false); // Close edit modal
                    setIsSubmitting(false); // Stop spinner
                    return; // Stop execution, wait for user action in merge dialog
                }
                
                // No conflict, so it's a simple move.
                await deleteDailyCashExpense(entryToEdit!.date);
                await addOrUpdateDailyCashExpense({ ...data, date: newDateString, slipFile: data.slipFile }, false);

            } else {
                // It's a standard update or a new entry
                await addOrUpdateDailyCashExpense({
                    ...data,
                    date: format(data.date, "yyyy-MM-dd"),
                    slipFile: data.slipFile,
                }, isEditMode, isEditMode ? entryToEdit?.date : undefined);
            }
            
            toast({ title: "Success", description: `Expenses for ${format(data.date, 'PPP')} have been saved.` });
            setIsModalOpen(false);
            fetchWalletsAndExpenses();
        } catch (error: any) {
            console.error("Failed to save expenses:", error);
            setErrorDetails(error.message || 'An unknown error occurred.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleMergeOrReplace = async (strategy: 'merge' | 'replace') => {
        if (!mergeState) return;
        
        setIsSubmitting(true);
        setMergeState(null);
        
        const { fromData, targetDate } = mergeState;

        try {
            if (strategy === 'merge') {
                const existingTargetData = expenses.find(e => e.date === targetDate);
                if(!existingTargetData) throw new Error("Target date data not found for merging.");
                
                // Combine items
                const combinedCredit = [...(existingTargetData.creditItems || []), ...(fromData.creditItems || [])];
                const combinedDebit = [...(existingTargetData.debitItems || []), ...(fromData.debitItems || [])];

                // Perform merge operation (update target, delete source)
                await mergeCashExpenses(targetDate, { creditItems: combinedCredit, debitItems: combinedDebit }, fromData.date);

            } else { // 'replace'
                 // Delete old entry at target date, then move the new one
                 await deleteDailyCashExpense(targetDate);
                 await deleteDailyCashExpense(fromData.date);
                 await addOrUpdateDailyCashExpense({ ...fromData, date: targetDate, slipFile: fromData.slipFile }, false);
            }
            
            toast({ title: "Success", description: `Expenses have been ${strategy === 'merge' ? 'merged' : 'replaced'}.` });
            fetchWalletsAndExpenses();
            
        } catch (error: any) {
            setErrorDetails(error.message || "Could not complete the operation.");
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handleDelete = async () => {
        if (!entryToDelete) return;
        try {
            await deleteDailyCashExpense(entryToDelete.date);
            toast({ title: "Deleted", description: `Expense record for ${format(parseISO(entryToDelete.date), 'PPP')} has been deleted.`, variant: "destructive" });
            fetchWalletsAndExpenses();
        } catch(error) {
            toast({ title: "Error", description: "Could not delete expense record.", variant: "destructive"});
        } finally {
            setEntryToDelete(null);
        }
    }
    
     const handleGenerateCsv = () => {
        if (!csvDateRange?.from) {
            toast({ title: "Date Range Required", description: "Please select a start and end date.", variant: "destructive" });
            return;
        }

        const headers = ["Date", "Type", "Category", "Description", "Amount"];
        
        const filteredExpenses = expenses.filter(exp => 
            isWithinInterval(parseISO(exp.date), { start: csvDateRange.from!, end: csvDateRange.to || csvDateRange.from! })
        );

        const rows = filteredExpenses.flatMap(exp => {
            const creditRows = (exp.creditItems || []).map(item => [
                exp.date,
                "Income",
                `"${item.category}"`,
                `"${item.description.replace(/"/g, '""')}"`,
                item.amount
            ].join(','));
            const debitRows = (exp.debitItems || []).map(item => [
                 exp.date,
                "Expense",
                `"${item.category}"`,
                `"${item.description.replace(/"/g, '""')}"`,
                item.amount
            ].join(','));
            return [...creditRows, ...debitRows];
        });

        const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `cash_expenses_${format(csvDateRange.from, "yyyy-MM-dd")}_to_${format(csvDateRange.to || csvDateRange.from, "yyyy-MM-dd")}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        setIsCsvModalOpen(false);
    };

    const handleAddItem = (type: 'credit' | 'debit') => {
        const factoryCashWallet = wallets.find(w => w.name === 'Factory Cash');
        const defaultWalletId = factoryCashWallet ? factoryCashWallet.id : '';

        const newItem = {
            id: `new-${Date.now()}`,
            walletId: defaultWalletId,
            description: '',
            amount: 0,
            category: ''
        };

        if (type === 'credit') {
            appendCredit(newItem);
        } else {
            appendDebit(newItem);
        }
    };


    const { totalCredit, totalDebit } = totals;
    const balance = wallets.reduce((sum, w) => sum + (w.balance || 0), 0);

    const weeklyExpenses = React.useMemo(() => {
        if (expenses.length === 0) return [];

        const sortedExpenses = [...expenses].sort((a,b) => parseISO(a.date).getTime() - parseISO(b.date).getTime());
        const firstDate = parseISO(sortedExpenses[0].date);
        const lastDate = parseISO(sortedExpenses[sortedExpenses.length - 1].date);
        
        if (isNaN(firstDate.getTime()) || isNaN(lastDate.getTime())) return [];

        const weeks = eachWeekOfInterval({ start: firstDate, end: lastDate }, { weekStartsOn: 1 });

        return weeks.map(weekStart => {
            const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 });
            const weekKey = format(weekStart, 'yyyy-MM-dd');
            const label = `${format(weekStart, 'MMM d')} - ${format(weekEnd, 'MMM d, yyyy')}`;
            const expensesInWeek = sortedExpenses.filter(exp => isWithinInterval(parseISO(exp.date), { start: weekStart, end: weekEnd }));
            return { weekKey, label, expenses: expensesInWeek.sort((a,b) => parseISO(b.date).getTime() - parseISO(a.date).getTime()) };
        }).filter(week => week.expenses.length > 0).sort((a,b) => parseISO(b.weekKey).getTime() - parseISO(a.weekKey).getTime());

    }, [expenses]);
    
    const visibleExpenses = weeklyExpenses[currentWeekIndex]?.expenses || [];

    return (
        <MainLayout>
             <AlertDialog open={!!mergeState} onOpenChange={() => setMergeState(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Date Conflict</AlertDialogTitle>
                        <AlertDialogDescription>
                            An expense record already exists for {mergeState ? format(parseISO(mergeState.targetDate), 'PPP') : ''}.
                            Do you want to merge the new items with the existing ones, or replace the entire entry for that day?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <Button variant="secondary" onClick={() => handleMergeOrReplace('merge')} disabled={isSubmitting}>
                            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}<GitMerge className="mr-2 h-4 w-4" />Merge
                        </Button>
                        <AlertDialogAction onClick={() => handleMergeOrReplace('replace')} className="bg-destructive hover:bg-destructive/90" disabled={isSubmitting}>
                            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}<Replace className="mr-2 h-4 w-4" />Replace
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <AlertDialog open={!!entryToDelete} onOpenChange={() => setEntryToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will permanently delete the expense record for {entryToDelete ? format(parseISO(entryToDelete.date), 'PPP') : ''}. This action will also update the wallet balances and delete any attached slip.</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <Dialog open={!!errorDetails} onOpenChange={() => setErrorDetails(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                           <AlertTriangle className="text-destructive"/> Save Failed
                        </DialogTitle>
                        <DialogDescription>
                           There was an error trying to save the expense record. Please see the details below.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-4 bg-muted text-destructive rounded-md text-sm">
                        {errorDetails}
                    </div>
                    <DialogFooter>
                        <Button onClick={() => setErrorDetails(null)}>Close</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            
            <Dialog open={isBalanceModalOpen} onOpenChange={setIsBalanceModalOpen}>
                <DialogContent>
                    <DialogHeader><DialogTitle>Wallet Balances</DialogTitle><DialogDescription>Available cash in hand for each wallet.</DialogDescription></DialogHeader>
                    <Table>
                        <TableHeader><TableRow><TableHead>Wallet Name</TableHead><TableHead className="text-right">Balance</TableHead></TableRow></TableHeader>
                        <TableBody>
                            {wallets.map(wallet => (
                                <TableRow key={wallet.id}>
                                    <TableCell className="font-medium">{wallet.name}</TableCell>
                                    <TableCell className="text-right font-semibold">₹{(wallet.balance || 0).toLocaleString('en-IN')}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </DialogContent>
            </Dialog>
            
            <Dialog open={isCsvModalOpen} onOpenChange={setIsCsvModalOpen}>
                <DialogContent>
                     <DialogHeader><DialogTitle>Generate CSV Export</DialogTitle><DialogDescription>Select a date range for the cash expense report.</DialogDescription></DialogHeader>
                     <div className="flex justify-center p-4">
                        <Calendar
                            mode="range"
                            selected={csvDateRange}
                            onSelect={setCsvDateRange}
                            captionLayout="dropdown"
                            fromYear={2010}
                            toYear={new Date().getFullYear() + 1}
                        />
                     </div>
                     <DialogFooter>
                         <Button variant="outline" onClick={() => setIsCsvModalOpen(false)}>Cancel</Button>
                         <Button onClick={handleGenerateCsv} disabled={!csvDateRange?.from}>Generate</Button>
                     </DialogFooter>
                </DialogContent>
            </Dialog>


            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent className="max-w-4xl">
                    <DialogHeader><DialogTitle>{isEditMode ? 'Edit' : 'Add'} Cash Expenses</DialogTitle><DialogDescription>Record petty cash transactions for a specific day.</DialogDescription></DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 max-h-[80vh] overflow-y-auto pr-4">
                            <FormField control={form.control} name="date" render={({ field }) => (<FormItem className="flex flex-col w-full sm:w-1/3"><FormLabel>Date</FormLabel><Popover><PopoverTrigger asChild><FormControl><Button variant={"outline"} className={cn("pl-3 text-left font-normal",!field.value && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{field.value ? format(field.value, "PPP") : (<span>Pick a date</span>)}</Button></FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" selected={field.value} onSelect={field.onChange} disabled={(date) => date > new Date()} /></PopoverContent></Popover><FormMessage /></FormItem>)} />
                            
                            <div className="space-y-6">
                                <Card>
                                    <CardHeader><CardTitle className="text-green-600">Credit / Income</CardTitle></CardHeader>
                                    <CardContent className="space-y-2">
                                        {creditFields.map((field, index) => (
                                            <div key={field.id} className="grid grid-cols-1 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] gap-x-2 p-2 border-b">
                                                <div>
                                                    <FormField control={form.control} name={`creditItems.${index}.description`} render={({ field }) => (<FormItem><FormLabel className="text-xs">Description</FormLabel><FormControl><Input {...field} onBlur={() => handleDescriptionBlur(field.value, index, 'credit')} /></FormControl><FormMessage className="text-xs" /></FormItem>)} />
                                                </div>
                                                <div>
                                                    <FormField control={form.control} name={`creditItems.${index}.category`} render={({ field }) => (<FormItem><FormLabel className="text-xs">Category</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger></FormControl><SelectContent className="h-auto max-h-96">{productConfig?.incomeCategories?.map(c => <SelectItem key={c.id} value={c.value}>{c.value}</SelectItem>)}</SelectContent></Select><FormMessage className="text-xs" /></FormItem>)} />
                                                </div>
                                                <div>
                                                    <FormField control={form.control} name={`creditItems.${index}.walletId`} render={({ field }) => (<FormItem><FormLabel className="text-xs">Wallet</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger></FormControl><SelectContent className="h-auto max-h-96">{wallets.map(w => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}</SelectContent></Select><FormMessage className="text-xs" /></FormItem>)} />
                                                </div>
                                                <div>
                                                    <FormField control={form.control} name={`creditItems.${index}.amount`} render={({ field }) => (<FormItem><FormLabel className="text-xs">Amount</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage className="text-xs" /></FormItem>)} />
                                                </div>
                                                <div className="self-center pt-5"><Button type="button" size="icon" variant="ghost" onClick={() => removeCredit(index)}><Trash2 className="h-4 w-4 text-destructive" /></Button></div>
                                            </div>
                                        ))}
                                        <div className="flex justify-end">
                                            <Button type="button" size="sm" variant="ghost" onClick={() => handleAddItem('credit')}><PlusCircle className="mr-2 h-4 w-4" /> Add Income Item</Button>
                                        </div>
                                    </CardContent>
                                </Card>
                                <Card>
                                    <CardHeader><CardTitle className="text-red-600">Debit / Expense</CardTitle></CardHeader>
                                    <CardContent className="space-y-2">
                                        {debitFields.map((field, index) => (
                                            <div key={field.id} className="grid grid-cols-1 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] gap-x-2 p-2 border-b">
                                                <div>
                                                    <FormField control={form.control} name={`debitItems.${index}.description`} render={({ field }) => (<FormItem><FormLabel className="text-xs">Description</FormLabel><FormControl><Input {...field} onBlur={() => handleDescriptionBlur(field.value, index, 'debit')} /></FormControl><FormMessage className="text-xs" /></FormItem>)} />
                                                </div>
                                                <div>
                                                    <FormField control={form.control} name={`debitItems.${index}.category`} render={({ field }) => (<FormItem><FormLabel className="text-xs">Category</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger></FormControl><SelectContent className="h-auto max-h-96">{productConfig?.expenseCategories?.map(c => <SelectItem key={c.id} value={c.value}>{c.value}</SelectItem>)}</SelectContent></Select><FormMessage className="text-xs" /></FormItem>)} />
                                                </div>
                                                <div>
                                                    <FormField control={form.control} name={`debitItems.${index}.walletId`} render={({ field }) => (<FormItem><FormLabel className="text-xs">Wallet</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger></FormControl><SelectContent className="h-auto max-h-96">{wallets.map(w => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}</SelectContent></Select><FormMessage className="text-xs" /></FormItem>)} />
                                                </div>
                                                <div>
                                                    <FormField control={form.control} name={`debitItems.${index}.amount`} render={({ field }) => (<FormItem><FormLabel className="text-xs">Amount</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage className="text-xs" /></FormItem>)} />
                                                </div>
                                                <div className="self-center pt-5"><Button type="button" size="icon" variant="ghost" onClick={() => removeDebit(index)}><Trash2 className="h-4 w-4 text-destructive" /></Button></div>
                                            </div>
                                        ))}
                                        <div className="flex justify-end">
                                            <Button type="button" size="sm" variant="ghost" onClick={() => handleAddItem('debit')}><PlusCircle className="mr-2 h-4 w-4" /> Add Expense Item</Button>
                                        </div>
                                    </CardContent>
                                </Card>
                                 <Card>
                                    <CardHeader><CardTitle>Supporting Document</CardTitle></CardHeader>
                                    <CardContent>
                                        <FormField control={form.control} name="slipFile" render={({ field: { onChange }}) => (
                                            <FormItem>
                                                <FormLabel><div className="flex items-center gap-2"><Upload className="h-4 w-4" /><span>Upload Slip (PDF or Image)</span></div></FormLabel>
                                                <FormControl><Input type="file" accept="image/*,.pdf" onChange={(e) => onChange(e.target.files?.[0])} /></FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )} />
                                        {entryToEdit?.slipUrl && (
                                            <div className="mt-2 text-sm">
                                                <a href={entryToEdit.slipUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                                                    View current slip
                                                </a>
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>
                            </div>
                            <DialogFooter><Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button><Button type="submit" disabled={isSubmitting}>{isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save Entry</Button></DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader title="Cash Expenses" description="Manage day-to-day petty cash transactions." />
                    <div className="flex gap-2">
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}><Link href="/accounts/dashboard"><ArrowLeft className="mr-2 h-4 w-4" />Back to Dashboard</Link></Button>
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}><Link href="/accounts/cash-expenses/wallets"><Settings className="mr-2 h-4 w-4" />Manage Wallets</Link></Button>
                        <Button onClick={() => setIsCsvModalOpen(true)} variant="secondary"><Download className="mr-2 h-4 w-4" />Export CSV</Button>
                        <Button onClick={() => handleOpenModal(null)} disabled={wallets.length === 0}><PlusCircle className="mr-2 h-4 w-4" />Add Expenses</Button>
                    </div>
                </div>
                
                {wallets.length > 0 ? (
                    <>
                         <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <Card><CardHeader><CardTitle className="text-green-600 flex items-center gap-2"><ArrowDown/>Total Credit</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">₹{(totalCredit || 0).toLocaleString('en-IN')}</p></CardContent></Card>
                            <Card><CardHeader><CardTitle className="text-red-600 flex items-center gap-2"><ArrowUp/>Total Debit</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">₹{(totalDebit || 0).toLocaleString('en-IN')}</p></CardContent></Card>
                            <Card className={cn("cursor-pointer transition-colors hover:border-primary", balance >= 0 ? "bg-green-50" : "bg-red-50")} onClick={() => setIsBalanceModalOpen(true)}>
                                <CardHeader><CardTitle className="flex items-center gap-2"><Wallet/>Cash in Hand</CardTitle></CardHeader>
                                <CardContent><p className="text-2xl font-bold">₹{balance.toLocaleString('en-IN')}</p></CardContent>
                            </Card>
                        </div>
                         <Card className="mt-4">
                            <CardHeader>
                                <CardTitle>Transaction History</CardTitle>
                                <CardDescription>List of all daily cash expense records, grouped by week.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                {loading ? <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                                : weeklyExpenses.length === 0 ? <div className="text-center p-8 text-muted-foreground">No expense entries found.</div>
                                : (
                                    <div className="space-y-4">
                                        <Carousel setApi={setCarouselApi} className="w-full">
                                            <CarouselContent>
                                                {weeklyExpenses.map((week) => (
                                                    <CarouselItem key={week.weekKey} className="text-center">
                                                        <div className="inline-flex items-center justify-center p-1 relative">
                                                            <CarouselPrevious className="static translate-y-0" />
                                                            <span className="p-1 px-4 text-center font-semibold text-primary">
                                                                {week.label}
                                                            </span>
                                                            <CarouselNext className="static translate-y-0" />
                                                        </div>
                                                    </CarouselItem>
                                                ))}
                                            </CarouselContent>
                                        </Carousel>

                                        <div className="space-y-2">
                                            {visibleExpenses.map(exp => {
                                                const dailyCredit = exp.creditItems?.reduce((s, i) => s + i.amount, 0) || 0;
                                                const dailyDebit = exp.debitItems?.reduce((s, i) => s + i.amount, 0) || 0;
                                                return (
                                                    <div key={exp.date} className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50">
                                                        <div className="font-semibold">{format(parseISO(exp.date), "PPP")}</div>
                                                        <div className="flex items-center gap-6 text-sm">
                                                            <div className="text-green-600 font-medium">Credit: ₹{dailyCredit.toLocaleString('en-IN')}</div>
                                                            <div className="text-red-600 font-medium">Debit: ₹{dailyDebit.toLocaleString('en-IN')}</div>
                                                        </div>
                                                        <div>
                                                            {exp.slipUrl && (
                                                                <a href={exp.slipUrl} target="_blank" rel="noopener noreferrer">
                                                                    <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                                                                </a>
                                                            )}
                                                            <Button variant="ghost" size="icon" onClick={() => handleOpenModal(exp)}><Pencil className="h-4 w-4" /></Button>
                                                            <Button variant="ghost" size="icon" onClick={() => setEntryToDelete(exp)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                                        </div>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </>
                ) : (
                    <Card className="mt-4">
                        <CardContent className="p-8 text-center text-muted-foreground">
                            <p>No wallets found.</p>
                            <Button asChild variant="link" onClick={() => setIsNavigating(true)}>
                                <Link href="/accounts/cash-expenses/wallets">Click here to create one.</Link>
                            </Button>
                        </CardContent>
                    </Card>
                )}
            </div>
        </MainLayout>
    );
}
