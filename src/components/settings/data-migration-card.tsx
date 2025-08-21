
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
import { getOrdersFirebase, updateOrderFirebase } from "@/data/firebase-data";
import { Order } from "@/lib/types";

export function DataMigrationCard() {
    const { toast } = useToast();
    const [isMigrating, setIsMigrating] = React.useState(false);
    const [isAlertOpen, setIsAlertOpen] = React.useState(false);
    const [ordersToMigrate, setOrdersToMigrate] = React.useState<Order[]>([]);

    const handleRunMigration = async () => {
        setIsMigrating(true);
        try {
            const allOrders = await getOrdersFirebase();
            let updatedCount = 0;

            for (const order of allOrders) {
                 const areAllItemsCancelled = order.items.length > 0 && order.items.every(item => item.orderItemStatus === 'Cancelled');

                if (areAllItemsCancelled && order.status !== 'cancelled') {
                    await updateOrderFirebase(order.id, { status: 'cancelled' });
                    updatedCount++;
                }
            }

            toast({
                title: "Migration Complete",
                description: `${updatedCount} order(s) were updated to 'cancelled' status.`,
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
            setIsAlertOpen(false);
        }
    };
    
    return (
        <>
            <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Confirm Data Migration</AlertDialogTitle>
                        <AlertDialogDescription>
                           This will scan all existing orders and update their status if they meet the new criteria (e.g., all items are cancelled). This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleRunMigration}>
                            Run Migration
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
                                <p className="font-semibold">Update Order Statuses</p>
                                <p className="text-sm text-muted-foreground">Apply new business logic to all existing orders.</p>
                            </div>
                        </div>
                         <Button onClick={() => setIsAlertOpen(true)} disabled={isMigrating}>
                            {isMigrating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <DatabaseZap className="mr-2 h-4 w-4" />}
                            <span>Run Migration</span>
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </>
    );
}


