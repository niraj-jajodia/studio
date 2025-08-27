

"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { DispatchPlan } from "@/lib/types";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "../ui/accordion";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { Truck, Trash2, Pencil, Send } from "lucide-react";
import { deleteDispatchPlan } from "@/data/dispatch-data";
import { useToast } from "@/hooks/use-toast";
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
import { DispatchModal } from "./dispatch-modal";

interface DispatchPlanCardProps {
    plan: DispatchPlan;
    onPlanChange: () => void;
}

export function DispatchPlanCard({ plan, onPlanChange }: DispatchPlanCardProps) {
    const { toast } = useToast();
    const [isDeleting, setIsDeleting] = React.useState(false);
    const [isAlertOpen, setIsAlertOpen] = React.useState(false);
    const [isDispatchModalOpen, setIsDispatchModalOpen] = React.useState(false);

    const handleDelete = async () => {
        setIsDeleting(true);
        try {
            await deleteDispatchPlan(plan.dispatchDate, plan.id);
            toast({ title: "Success", description: "Dispatch plan has been deleted." });
            onPlanChange();
        } catch (error) {
            console.error(error);
            toast({ title: "Error", description: "Failed to delete dispatch plan.", variant: "destructive" });
        } finally {
            setIsDeleting(false);
            setIsAlertOpen(false);
        }
    };
    
    return (
        <>
            <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete the dispatch plan for vehicle {plan.vehicleNumber}. This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">
                            {isDeleting ? "Deleting..." : "Delete"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            
            <DispatchModal 
                isOpen={isDispatchModalOpen}
                onClose={() => setIsDispatchModalOpen(false)}
                plan={plan}
                onPlanChange={onPlanChange}
            />

            <Card>
                <CardHeader className="flex flex-row items-start justify-between">
                    <div>
                        <CardTitle className="flex items-center gap-2">
                            <Truck className="h-5 w-5 text-primary" />
                            {plan.vehicleNumber}
                        </CardTitle>
                        <CardDescription>
                            {plan.vehicleType} - {plan.ownerType}: {plan.ownerName}
                        </CardDescription>
                    </div>
                     <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" disabled>
                            <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => setIsAlertOpen(true)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <Accordion type="single" collapsible>
                        <AccordionItem value="items">
                            <AccordionTrigger>{plan.items.length} item(s) included</AccordionTrigger>
                            <AccordionContent>
                                <div className="space-y-4">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Customer</TableHead>
                                                <TableHead>Item</TableHead>
                                                <TableHead>Qty</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {plan.items.map((dispatchItem) => (
                                                <TableRow key={dispatchItem.item.id}>
                                                    <TableCell>{dispatchItem.customerName}</TableCell>
                                                    <TableCell>{dispatchItem.item.boardType} {dispatchItem.item.thickness}mm {dispatchItem.item.size}ft</TableCell>
                                                    <TableCell>{dispatchItem.item.quantity}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                    {plan.ownerContactNumber && (
                                        <p className="text-xs"><span className="font-semibold">Contact:</span> {plan.ownerContactNumber}</p>
                                    )}
                                    {plan.ownerBankDetails && (
                                        <div>
                                            <p className="text-xs font-semibold mb-1">Bank Details:</p>
                                            <p className="text-xs text-muted-foreground">
                                            {plan.ownerBankDetails.accountHolderName && `${plan.ownerBankDetails.accountHolderName}, `}
                                            {plan.ownerBankDetails.bankName && `${plan.ownerBankDetails.bankName}, `}
                                            {plan.ownerBankDetails.accountNumber && `Acc: ${plan.ownerBankDetails.accountNumber}, `}
                                            {plan.ownerBankDetails.ifscCode && `IFSC: ${plan.ownerBankDetails.ifscCode}`}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                    </Accordion>
                </CardContent>
                <div className="p-4 pt-0 flex justify-end">
                    <Button onClick={() => setIsDispatchModalOpen(true)}>
                        <Send className="mr-2 h-4 w-4" />
                        Dispatch
                    </Button>
                </div>
            </Card>
        </>
    )
}
