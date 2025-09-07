
"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DatabaseZap, Loader2 } from "lucide-react";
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
import { useToast } from "@/hooks/use-toast";
import { recalculateAndSetCashExpenseTotals } from "@/data/cash-expense-data";

export function DataMigrationCard() {
    const { toast } = useToast();
    const [isMigrating, setIsMigrating] = React.useState(false);
    const [isAlertOpen, setIsAlertOpen] = React.useState(false);

    const handleRunMigration = async () => {
        setIsAlertOpen(false);
        setIsMigrating(true);
        try {
            const { totalCredit, totalDebit } = await recalculateAndSetCashExpenseTotals();
            toast({
                title: "Calculation Complete",
                description: `Totals updated. Credit: ₹${totalCredit.toLocaleString()}, Debit: ₹${totalDebit.toLocaleString()}`,
            });
        } catch (error) {
            console.error("Migration failed", error);
            toast({
                title: "Migration Failed",
                description: "There was an error processing the data migration.",
                variant: "destructive",
            });
        } finally {
            setIsMigrating(false);
        }
    };
    
    return (
        <>
            <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Confirm Data Migration</AlertDialogTitle>
                        <AlertDialogDescription>
                           This will scan all existing cash expenses and recalculate the all-time total credit and debit amounts. This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleRunMigration}>
                            Run Calculation
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <Card>
                <CardHeader>
                    <CardTitle>Data Migration</CardTitle>
                    <CardDescription>
                        Run one-time data fixes or updates for existing records.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center justify-between rounded-lg border p-4">
                        <div className="flex items-center gap-4">
                            <DatabaseZap className="h-6 w-6 text-primary" />
                            <div>
                                <p className="font-semibold">Recalculate Cash Expense Totals</p>
                                <p className="text-sm text-muted-foreground">Fix the total credit/debit dashboard amounts.</p>
                            </div>
                        </div>
                         <Button onClick={() => setIsAlertOpen(true)} disabled={isMigrating}>
                            {isMigrating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <DatabaseZap className="mr-2 h-4 w-4" />}
                            <span>Run Calculation</span>
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </>
    );
}
