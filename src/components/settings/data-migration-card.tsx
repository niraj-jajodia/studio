
"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DatabaseZap, Loader2, AlertTriangle } from "lucide-react";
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
import { runPackingQuantityMigration } from "@/data/firebase-data";

export function DataMigrationCard() {
    const { toast } = useToast();
    const [isMigrating, setIsMigrating] = React.useState<string | null>(null);
    const [alertState, setAlertState] = React.useState<{ isOpen: boolean; type: string | null }>({ isOpen: false, type: null });
    const [errorDetails, setErrorDetails] = React.useState<string | null>(null);
    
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
            } else if (type === 'packing-quantity') {
                const { processed, updated } = await runPackingQuantityMigration();
                toast({
                    title: "Migration Complete",
                    description: `Processed ${processed} orders and updated ${updated} with remainingPackingQuantity.`,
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
    
    const migrationOptions = [
        {
            type: 'cash-expense-totals',
            title: 'Recalculate Cash Expense Totals',
            description: 'Fix the total credit/debit dashboard amounts.',
            alertDescription: 'This will scan all existing cash expenses and recalculate the all-time total credit and debit amounts. This action cannot be undone.'
        },
        {
            type: 'packing-quantity',
            title: 'Initialize Remaining Packing Quantity',
            description: 'Set remainingPackingQuantity for items with PVC in existing active orders.',
            alertDescription: 'This will update all "active" orders. For items with PVC, it will set "remainingPackingQuantity" equal to the order quantity if it doesn\'t exist.'
        }
    ];

    return (
        <>
            <AlertDialog open={alertState.isOpen} onOpenChange={(isOpen) => setAlertState({ isOpen, type: isOpen ? alertState.type : null })}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Confirm Data Migration</AlertDialogTitle>
                        <AlertDialogDescription>
                            {migrationOptions.find(m => m.type === alertState.type)?.alertDescription}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => handleRunMigration(alertState.type!)}>
                            Run Migration
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            
            <Dialog open={!!errorDetails} onOpenChange={() => setErrorDetails(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                           <AlertTriangle className="text-destructive"/> Migration Failed
                        </DialogTitle>
                        <DialogDescription>
                           There was an error trying to run the data migration. Please see the details below.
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
                    <CardTitle>Data Migration</CardTitle>
                    <CardDescription>
                        Run one-time data fixes or updates for existing records.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {migrationOptions.map(option => (
                        <div key={option.type} className="flex items-center justify-between rounded-lg border p-4">
                            <div className="flex items-center gap-4">
                                <DatabaseZap className="h-6 w-6 text-primary" />
                                <div>
                                    <p className="font-semibold">{option.title}</p>
                                    <p className="text-sm text-muted-foreground">{option.description}</p>
                                </div>
                            </div>
                            <Button onClick={() => setAlertState({ isOpen: true, type: option.type })} disabled={!!isMigrating}>
                                {isMigrating === option.type ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <DatabaseZap className="mr-2 h-4 w-4" />}
                                <span>Run</span>
                            </Button>
                        </div>
                    ))}
                </CardContent>
            </Card>
        </>
    );
}
