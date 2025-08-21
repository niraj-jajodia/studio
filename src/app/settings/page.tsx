
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChevronRight, Palette, FileText, User as UserIcon, Wrench, Weight, DatabaseZap, Loader2 } from "lucide-react";
import Link from "next/link";
import { getOrdersFirebase, updateOrderFirebase } from "@/data/firebase-data";
import { Order, OrderItem, OrderStatus } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";


function DataMigrationCard() {
    const { toast } = useToast();
    const [isLoading, setIsLoading] = React.useState(false);

    const handleRunMigration = async () => {
        setIsLoading(true);
        try {
            const allOrders = await getOrdersFirebase();
            let updatedCount = 0;

            for (const order of allOrders) {
                let needsUpdate = false;
                const updatedItems = order.items.map((item: OrderItem) => {
                    let updatedItem = { ...item };
                    const isEndState = ['Completed', 'Dispatched', 'Cancelled'].includes(item.orderItemStatus || '');
                    
                    if (isEndState && item.remainingqty !== 0) {
                        updatedItem.remainingqty = 0;
                        needsUpdate = true;
                    } else if (item.remainingqty === undefined || item.remainingqty === null) {
                        updatedItem.remainingqty = item.quantity;
                        needsUpdate = true;
                    }

                    if (item.orderItemStatus === 'Cancelled' && item.weight !== 0) {
                        updatedItem.weight = 0;
                        needsUpdate = true;
                    }

                    return updatedItem;
                });

                const nonCancelledItems = updatedItems.filter(item => item.orderItemStatus !== 'Cancelled');
                const hasDispatchedItem = updatedItems.some(item => item.orderItemStatus === 'Dispatched');
                const allNonCancelledAreCompleted = nonCancelledItems.length > 0 && nonCancelledItems.every(item => item.orderItemStatus === 'Completed');
                const allItemsCancelled = updatedItems.every(item => item.orderItemStatus === 'Cancelled');
                
                let newStatus: OrderStatus = order.status;

                if (hasDispatchedItem) {
                    newStatus = 'dispatched';
                } else if (allNonCancelledAreCompleted) {
                    newStatus = 'completed';
                } else if (allItemsCancelled) {
                    newStatus = 'cancelled';
                }
                
                if (newStatus !== order.status) {
                    needsUpdate = true;
                }
                
                if (needsUpdate) {
                    const totalWeight = updatedItems.reduce((sum, item) => sum + (item.weight || 0), 0);
                    await updateOrderFirebase(order.id, { items: updatedItems, status: newStatus, totalWeight });
                    updatedCount++;
                }
            }
            
            toast({
                title: "Migration Complete",
                description: `${updatedCount} order(s) were analyzed and updated successfully.`,
            });

        } catch (error) {
            console.error("Data migration failed", error);
            toast({
                title: "Migration Failed",
                description: "An error occurred during the data migration.",
                variant: "destructive",
            });
        } finally {
            setIsLoading(false);
        }
    };
    
    return (
         <Card>
            <CardHeader>
                <CardTitle>Data Migration</CardTitle>
                    <CardDescription>
                    Run scripts to update existing data to the latest format.
                </CardDescription>
            </CardHeader>
            <CardContent>
                 <div className="flex items-center justify-between rounded-lg border p-4 transition-colors">
                    <div className="flex items-center gap-4">
                        <DatabaseZap className="h-6 w-6 text-primary" />
                        <div>
                            <p className="font-semibold">Run Order Data Migration</p>
                            <p className="text-sm text-muted-foreground">Apply latest status logic to all existing orders.</p>
                        </div>
                    </div>
                     <AlertDialog>
                        <AlertDialogTrigger asChild>
                            <Button variant="destructive" disabled={isLoading}>
                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <DatabaseZap className="mr-2 h-4 w-4" />}
                                Run Migration
                            </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    This will run a one-time update on all existing orders to align them with the new business logic. It's safe to run multiple times, but may take a moment.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={handleRunMigration}>
                                    Proceed
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </div>
            </CardContent>
        </Card>
    )
}

export default function SettingsPage() {
    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title="Settings" description="Manage your application settings." />
                
                 <Card>
                    <CardHeader>
                        <CardTitle>Account</CardTitle>
                         <CardDescription>
                            Manage your personal information and preferences.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Link href="/settings/account" className="block">
                             <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 h-full">
                                <div className="flex items-center gap-4">
                                    <UserIcon className="h-6 w-6 text-primary" />
                                    <div>
                                        <p className="font-semibold">Manage Account</p>
                                        <p className="text-sm text-muted-foreground">Update your profile and settings</p>
                                    </div>
                                </div>
                                <Button variant="ghost" size="icon">
                                    <ChevronRight className="h-5 w-5" />
                                </Button>
                            </div>
                        </Link>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Appearance</CardTitle>
                         <CardDescription>
                            Customize the look and feel of the application.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Link href="/settings/appearance" className="block">
                             <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 h-full">
                                <div className="flex items-center gap-4">
                                    <Palette className="h-6 w-6 text-primary" />
                                    <div>
                                        <p className="font-semibold">Change Theme</p>
                                        <p className="text-sm text-muted-foreground">Select from 10 different color palettes</p>
                                    </div>
                                </div>
                                <Button variant="ghost" size="icon">
                                    <ChevronRight className="h-5 w-5" />
                                </Button>
                            </div>
                        </Link>
                    </CardContent>
                </Card>
                 <Card>
                    <CardHeader>
                        <CardTitle>Product Variables</CardTitle>
                         <CardDescription>
                            Manage the options available in the order form.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Link href="/settings/products" className="block">
                             <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 h-full">
                                <div className="flex items-center gap-4">
                                    <Wrench className="h-6 w-6 text-primary" />
                                    <div>
                                        <p className="font-semibold">Edit Product Options</p>
                                        <p className="text-sm text-muted-foreground">Update board types, designs, etc.</p>
                                    </div>
                                </div>
                                <Button variant="ghost" size="icon">
                                    <ChevronRight className="h-5 w-5" />
                                </Button>
                            </div>
                        </Link>
                    </CardContent>
                </Card>
                 <Card>
                    <CardHeader>
                        <CardTitle>Board Weight</CardTitle>
                         <CardDescription>
                            Configure the weight for each board combination.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Link href="/settings/board-weight" className="block">
                             <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 h-full">
                                <div className="flex items-center gap-4">
                                    <Weight className="h-6 w-6 text-primary" />
                                    <div>
                                        <p className="font-semibold">Configure Weights</p>
                                        <p className="text-sm text-muted-foreground">Set weight (kgs) for each board type</p>
                                    </div>
                                </div>
                                <Button variant="ghost" size="icon">
                                    <ChevronRight className="h-5 w-5" />
                                </Button>
                            </div>
                        </Link>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Documents</CardTitle>
                         <CardDescription>
                            Manage shared company documents like catalogues and price lists.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Link href="/settings/documents" className="block">
                             <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 h-full">
                                <div className="flex items-center gap-4">
                                    <FileText className="h-6 w-6 text-primary" />
                                    <div>
                                        <p className="font-semibold">Manage Documents</p>
                                        <p className="text-sm text-muted-foreground">Upload and update shared PDFs</p>
                                    </div>
                                </div>
                                <Button variant="ghost" size="icon">
                                    <ChevronRight className="h-5 w-5" />
                                </Button>
                            </div>
                        </Link>
                    </CardContent>
                </Card>
                <DataMigrationCard />
            </div>
        </MainLayout>
    );
}
