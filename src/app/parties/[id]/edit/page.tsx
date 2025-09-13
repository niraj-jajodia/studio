
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { CustomerForm } from "../../customer-form";
import { getCustomerByIdFirebase, getCustomersFirebase, mergeCustomers } from "@/data/firebase-data";
import { Customer } from "@/lib/types";
import { Loader2, GitMerge } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useRouter, useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Check, ChevronsUpDown } from "lucide-react";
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


export default function EditCustomerPage({ params }: { params: { id: string }}) {
    const { id } = params;
    const { toast } = useToast();
    const router = useRouter();
    const [customer, setCustomer] = React.useState<Customer | null>(null);
    const [allCustomers, setAllCustomers] = React.useState<Customer[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [isMergeModalOpen, setIsMergeModalOpen] = React.useState(false);
    const [isConfirmAlertOpen, setIsConfirmAlertOpen] = React.useState(false);
    const [isMerging, setIsMerging] = React.useState(false);
    const [targetCustomer, setTargetCustomer] = React.useState<Customer | null>(null);

    React.useEffect(() => {
        if(!id) return;
        const fetchCustomerData = async () => {
            try {
                const [data, allData] = await Promise.all([
                    getCustomerByIdFirebase(id),
                    getCustomersFirebase()
                ]);

                if(data) {
                    setCustomer(data);
                    const otherCustomers = allData.filter(c => c.id !== data.id);
                    setAllCustomers(otherCustomers);
                } else {
                    toast({ title: "Error", description: "Customer not found.", variant: "destructive" });
                    router.push("/parties");
                }
            } catch(e) {
                 toast({ title: "Error", description: "Could not load customer data.", variant: "destructive" });
            } finally {
                setLoading(false);
            }
        }
        fetchCustomerData();
    }, [id, toast, router]);

    const handleMerge = async () => {
        if (!customer || !targetCustomer) return;
        setIsMerging(true);
        try {
            await mergeCustomers(customer.id, targetCustomer);
            toast({ title: "Merge Successful", description: `"${customer.name}" was merged into "${targetCustomer.name}".`});
            router.push('/parties');
        } catch(e: any) {
            toast({ title: "Merge Failed", description: e.message || "An unexpected error occurred.", variant: "destructive"});
        } finally {
            setIsMerging(false);
            setIsConfirmAlertOpen(false);
            setIsMergeModalOpen(false);
        }
    };


    if (loading) {
        return <MainLayout><div className="flex justify-center items-center h-full"><Loader2 className="h-8 w-8 animate-spin" /></div></MainLayout>;
    }
    
    if(!customer) {
        return <MainLayout><div>Customer not found.</div></MainLayout>
    }

    return (
        <MainLayout>
            <AlertDialog open={isConfirmAlertOpen} onOpenChange={setIsConfirmAlertOpen}>
                 <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will merge all orders from <strong>{customer.name}</strong> into <strong>{targetCustomer?.name}</strong> and then permanently delete the record for <strong>{customer.name}</strong>. This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleMerge} disabled={isMerging} className="bg-destructive hover:bg-destructive/90">
                           {isMerging && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>} Merge Parties
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <Dialog open={isMergeModalOpen} onOpenChange={setIsMergeModalOpen}>
                 <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Merge "{customer.name}"</DialogTitle>
                        <DialogDescription>
                            Select the primary customer record to merge this duplicate into. All orders from "{customer.name}" will be moved to the selected customer, and then "{customer.name}" will be deleted.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button variant="outline" role="combobox" className={cn("w-full justify-between", !targetCustomer && "text-muted-foreground")}>
                                    {targetCustomer ? targetCustomer.name : "Select customer to merge into..."}
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                <Command>
                                    <CommandInput placeholder="Search customer..." />
                                    <CommandList>
                                        <CommandEmpty>No customer found.</CommandEmpty>
                                        <CommandGroup>
                                            {allCustomers.map(c => (
                                                <CommandItem key={c.id} value={c.name} onSelect={() => setTargetCustomer(c)}>
                                                    <Check className={cn("mr-2 h-4 w-4", c.id === targetCustomer?.id ? "opacity-100" : "opacity-0")} />
                                                    {c.name}
                                                </CommandItem>
                                            ))}
                                        </CommandGroup>
                                    </CommandList>
                                </Command>
                            </PopoverContent>
                        </Popover>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsMergeModalOpen(false)}>Cancel</Button>
                        <Button variant="destructive" disabled={!targetCustomer} onClick={() => setIsConfirmAlertOpen(true)}>
                           <GitMerge className="mr-2 h-4 w-4"/> Merge
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                     <PageHeader title={`Edit ${customer.name}`} description="Update customer details below." />
                     <Button variant="destructive" onClick={() => setIsMergeModalOpen(true)}>
                        <GitMerge className="mr-2 h-4 w-4" />
                        Merge Party
                     </Button>
                </div>
                <CustomerForm customer={customer} />
            </div>
        </MainLayout>
    )
}
