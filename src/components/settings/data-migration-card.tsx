

"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DatabaseZap, Loader2, AlertTriangle, Upload, Trash2 } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

import { useToast } from "@/hooks/use-toast";
import { recalculateAndSetCashExpenseTotals } from "@/data/cash-expense-data";
import { Input } from "../ui/input";
import { importLegacyProductionReport } from "@/data/production-reports-data";
import { deleteAllOrders, deleteAllProductionData, deleteAllDispatchData, deleteAllCustomers } from "@/data/firebase-data";
import { Label } from "../ui/label";

export function DataMigrationCard() {
    const { toast } = useToast();
    const [isMigrating, setIsMigrating] = React.useState<string | null>(null);
    const [alertState, setAlertState] = React.useState<{ isOpen: boolean; type: string | null }>({ isOpen: false, type: null });
    const [errorDetails, setErrorDetails] = React.useState<string | null>(null);
    const dryerImportRef = React.useRef<HTMLInputElement>(null);
    const pressImportRef = React.useRef<HTMLInputElement>(null);
    
    const handleRunMigration = async (type: string) => {
        setAlertState({ isOpen: false, type: null });
        setIsMigrating(type);
        setErrorDetails(null);
        try {
            if (type === 'cash-expense-totals') {
                const { totalCredit, totalDebit } = await recalculateAndSetCashExpenseTotals();
                toast({
                    title: "Calculation Complete",
                    description: `Totals updated. Credit: ₹${totalCredit.toLocaleString()}, Debit: ₹${totalDebit.toLocaleString()}`,
                });
            } else if (type === 'delete-orders') {
                const { deletedCount } = await deleteAllOrders();
                 toast({
                    title: "Deletion Complete",
                    description: `${deletedCount} order(s) have been permanently deleted.`,
                    variant: "destructive"
                });
            } else if (type === 'delete-production') {
                 const { dbNodes, storageFiles } = await deleteAllProductionData();
                 toast({
                    title: "Deletion Complete",
                    description: `${dbNodes} database nodes and ${storageFiles} storage files deleted.`,
                    variant: "destructive"
                });
            } else if (type === 'delete-dispatch') {
                const { dbNodes, storageFiles } = await deleteAllDispatchData();
                 toast({
                   title: "Deletion Complete",
                   description: `${dbNodes} database nodes and ${storageFiles} storage files deleted.`,
                   variant: "destructive"
               });
            } else if (type === 'delete-parties') {
                const { deletedCount } = await deleteAllCustomers();
                toast({
                    title: "Deletion Complete",
                    description: `${deletedCount} customer(s) have been permanently deleted.`,
                    variant: "destructive"
                });
            }
        } catch (error: any) {
            console.error("Migration failed", error);
            setErrorDetails(error.message || 'An unknown error occurred during migration.');
            toast({
                title: "Migration Failed",
                description: "An error occurred. Click for details.",
                variant: "destructive",
            });
        } finally {
            setIsMigrating(null);
        }
    };
    
    const handleFileImport = async (event: React.ChangeEvent<HTMLInputElement>, machineType: 'dryer' | 'press') => {
        const file = event.target.files?.[0];
        if (!file) return;

        setIsMigrating(`import-${machineType}`);
        setErrorDetails(null);
        
        try {
            const result = await importLegacyProductionReport(file, machineType);
             toast({
                title: "Import Complete",
                description: `${result.processed} rows processed successfully.`,
            });
        } catch (error: any) {
            console.error("Import failed:", error);
             setErrorDetails(error.message || `An unknown error occurred during ${machineType} data import.`);
        } finally {
            setIsMigrating(null);
            // Reset file input
            if (event.target) {
                event.target.value = "";
            }
        }
    };
    
    const migrationOptions = [
        {
            type: 'cash-expense-totals',
            title: 'Recalculate Cash Expense Totals',
            description: 'Fix the total credit/debit dashboard amounts.',
            alertDescription: 'This will scan all existing cash expenses and recalculate the all-time total credit and debit amounts. This action cannot be undone.'
        },
        {
            type: 'delete-orders',
            title: 'Delete All Order Data',
            description: 'Permanently delete all orders and related fulfillment data.',
            alertDescription: 'This action will permanently erase all order history from the database. This is irreversible. Are you absolutely sure you want to proceed?',
            variant: 'destructive'
        },
        {
            type: 'delete-production',
            title: 'Delete All Production Data',
            description: 'Permanently delete all production plans, reports, and mappings.',
            alertDescription: 'This will erase all production plans, reports, paper mappings, and their associated storage files. This action is irreversible. Are you absolutely sure?',
            variant: 'destructive'
        },
        {
            type: 'delete-dispatch',
            title: 'Delete All Dispatch Data',
            description: 'Permanently delete all dispatch plans, vehicles, and payment requests.',
            alertDescription: 'This action will erase all dispatch plans, vehicle records, payment requests, and their associated storage files. This action is irreversible. Are you sure?',
            variant: 'destructive'
        },
        {
            type: 'delete-parties',
            title: 'Delete All Parties Data',
            description: 'Permanently delete all customer/party records.',
            alertDescription: 'This action will permanently erase all customer (party) records from the database. This is irreversible. Are you absolutely sure you want to proceed?',
            variant: 'destructive'
        }
    ];

    return (
        <>
            <AlertDialog open={alertState.isOpen} onOpenChange={(isOpen) => setAlertState({ isOpen, type: isOpen ? alertState.type : null })}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Confirm Data Action</AlertDialogTitle>
                        <AlertDialogDescription>
                            {migrationOptions.find(m => m.type === alertState.type)?.alertDescription}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction 
                            onClick={() => handleRunMigration(alertState.type!)} 
                            className={migrationOptions.find(m => m.type === alertState.type)?.variant === 'destructive' ? 'bg-destructive hover:bg-destructive/90' : ''}
                        >
                            Confirm Action
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            
            <Dialog open={!!errorDetails} onOpenChange={() => setErrorDetails(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                           <AlertTriangle className="text-destructive"/> Action Failed
                        </DialogTitle>
                        <DialogDescription>
                           There was an error trying to run the data script. Please see the details below.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-4 bg-muted text-destructive rounded-md text-sm font-mono max-h-60 overflow-y-auto">
                        {errorDetails}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setErrorDetails(null)}>Close</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Card>
                <CardHeader>
                    <CardTitle>Data Management</CardTitle>
                    <CardDescription>
                        Run one-time data fixes, imports, or updates for existing records.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {migrationOptions.map(option => (
                        <div key={option.type} className="flex items-center justify-between rounded-lg border p-4">
                            <div className="flex items-center gap-4">
                                 {option.variant === 'destructive' ? <Trash2 className="h-6 w-6 text-destructive" /> : <DatabaseZap className="h-6 w-6 text-primary" />}
                                <div>
                                    <p className="font-semibold">{option.title}</p>
                                    <p className="text-sm text-muted-foreground">{option.description}</p>
                                </div>
                            </div>
                            <Button variant={option.variant === 'destructive' ? 'destructive' : 'default'} onClick={() => setAlertState({ isOpen: true, type: option.type })} disabled={!!isMigrating}>
                                {isMigrating === option.type ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : (option.variant === 'destructive' ? <Trash2 className="mr-2 h-4 w-4" /> : <DatabaseZap className="mr-2 h-4 w-4" />)}
                                <span>Run</span>
                            </Button>
                        </div>
                    ))}
                    
                    <div className="rounded-lg border p-4">
                         <div className="flex items-center gap-4 mb-4">
                            <DatabaseZap className="h-6 w-6 text-primary" />
                            <div>
                                <p className="font-semibold">Import Old Production Data</p>
                                <p className="text-sm text-muted-foreground">Import historical production from CSV files.</p>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t">
                            <div className="space-y-2">
                                 <Label htmlFor="dryer-import">Dryer Production CSV</Label>
                                 <Input id="dryer-import" type="file" accept=".csv" ref={dryerImportRef} onChange={(e) => handleFileImport(e, 'dryer')} disabled={!!isMigrating} />
                                 <p className="text-xs text-muted-foreground">Headers: Date, Design Name, Width, Paper Size, Produced Qty, Paper Used, Paper Wastage, Notes</p>
                            </div>
                            <div className="space-y-2">
                                 <Label htmlFor="press-import">Press Production CSV</Label>
                                 <Input id="press-import" type="file" accept=".csv" ref={pressImportRef} onChange={(e) => handleFileImport(e, 'press')} disabled={!!isMigrating} />
                                 <p className="text-xs text-muted-foreground">Headers: Date, Machine, Board Type, Thickness, Size, Lamination, Design 1, Design 2, Finish, PVC, Produced Qty, B-Grade Qty, Notes</p>
                            </div>
                        </div>
                        {isMigrating?.startsWith('import-') && (
                            <div className="flex items-center justify-center pt-4">
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                <span>Processing file...</span>
                            </div>
                        )}
                    </div>

                </CardContent>
            </Card>
        </>
    );
}
