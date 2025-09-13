

"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, Trash2 } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { Wallet } from "@/lib/types";
import { getWallets, addWallet, deleteWallet } from "@/data/cash-expense-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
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
import { Badge } from "@/components/ui/badge";

const walletFormSchema = z.object({
  name: z.string().min(1, "Wallet name is required."),
});

type WalletFormValues = z.infer<typeof walletFormSchema>;

export default function WalletsPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const [wallets, setWallets] = React.useState<Wallet[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [walletToDelete, setWalletToDelete] = React.useState<Wallet | null>(null);

    const form = useForm<WalletFormValues>({
        resolver: zodResolver(walletFormSchema),
        defaultValues: { name: '' },
    });

    const fetchWallets = React.useCallback(async () => {
        setLoading(true);
        try {
            const data = await getWallets();
            setWallets(data);
        } catch (error) {
            toast({ title: "Error", description: "Failed to load wallets.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        fetchWallets();
    }, [fetchWallets]);

    const onSubmit = async (data: WalletFormValues) => {
        setIsSubmitting(true);
        try {
            await addWallet(data.name);
            toast({ title: "Success", description: "New wallet created." });
            setIsModalOpen(false);
            form.reset();
            fetchWallets();
        } catch (error) {
            toast({ title: "Error", description: "Failed to create wallet.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handleDelete = async () => {
        if (!walletToDelete) return;
        try {
            await deleteWallet(walletToDelete.id);
            toast({ title: "Deleted", description: `Wallet "${walletToDelete.name}" has been deleted.`, variant: "destructive" });
            fetchWallets();
        } catch(error: any) {
            toast({ title: "Error", description: error.message || "Could not delete wallet.", variant: "destructive"});
        } finally {
            setWalletToDelete(null);
        }
    }

    return (
        <MainLayout>
            <AlertDialog open={!!walletToDelete} onOpenChange={() => setWalletToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will permanently delete the wallet "{walletToDelete?.name}". This action cannot be undone and is only allowed if the wallet balance is zero.</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader><DialogTitle>Add New Wallet</DialogTitle><DialogDescription>Create a new wallet to track expenses separately.</DialogDescription></DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                            <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Wallet Name</FormLabel><FormControl><Input placeholder="e.g. Factory Petty Cash" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <DialogFooter><Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button><Button type="submit" disabled={isSubmitting}>{isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Create Wallet</Button></DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader title="Manage Wallets" description="Add or remove wallets for expense tracking." />
                    <div className="flex gap-2">
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}><Link href="/accounts/cash-expenses"><ArrowLeft className="mr-2 h-4 w-4" />Back</Link></Button>
                        <Button onClick={() => setIsModalOpen(true)}><PlusCircle className="mr-2 h-4 w-4" />Add Wallet</Button>
                    </div>
                </div>

                <Card>
                    <CardHeader><CardTitle>Existing Wallets</CardTitle></CardHeader>
                    <CardContent>
                        {loading ? <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        : wallets.length === 0 ? <div className="text-center p-8 text-muted-foreground">No wallets found. Click "Add Wallet" to create one.</div>
                        : (
                            <div className="space-y-2">
                                {wallets.map(wallet => (
                                    <div key={wallet.id} className="flex items-center justify-between p-4 border rounded-lg">
                                        <div className="font-semibold">{wallet.name}</div>
                                        <div className="flex items-center gap-4">
                                            <Badge variant="outline">Balance: ₹{(wallet.balance || 0).toLocaleString('en-IN')}</Badge>
                                            <Button variant="ghost" size="icon" onClick={() => setWalletToDelete(wallet)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
