

"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { DispatchPlan } from "@/lib/types";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "../ui/accordion";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { Truck, Trash2, Pencil, Send, Weight, Receipt } from "lucide-react";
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
import { Badge } from "../ui/badge";
import { cn } from "@/lib/utils";

interface DispatchPlanCardProps {
    plan: DispatchPlan;
    onPlanChange: () => void;
}

const statusColors: Record<DispatchPlan['status'], string> = {
    'Planned for Dispatch': "border-yellow-500 text-yellow-500",
    'Dispatched': "border-green-500 text-green-500",
};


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
    
    const totalWeight = plan.items.reduce((sum, current) => sum + (current.item.weight || 0), 0);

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
                        <div className="flex items-center gap-2 flex-wrap">
                            <CardTitle className="flex items-center gap-2">
                                <Truck className="h-5 w-5 text-primary" />
                                {plan.vehicleNumber}
                            </CardTitle>
                             <Badge variant="outline" className={cn("capitalize text-xs", statusColors[plan.status])}>
                                {plan.status}
                            </Badge>
                        </div>
                        <CardDescription>
                            {plan.vehicleType} - {plan.ownerName} {plan.ownerContactNumber && `(${plan.ownerContactNumber})`}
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
                    <div className="flex items-center justify-start gap-2 mb-2 flex-wrap">
                         <Badge variant="secondary">{plan.items.length} item(s) included</Badge>
                        {plan.permittedWeight && (
                            <Badge variant="outline">Permitted Wt: {plan.permittedWeight} MT</Badge>
                        )}
                        {totalWeight > 0 && (
                             <Badge variant="outline">
                                Net Wt: {(totalWeight / 1000).toFixed(2)} MT
                            </Badge>
                        )}
                        {plan.invoiceNumber && (
                             <Badge variant="outline">
                                <Receipt className="mr-1 h-3 w-3" />
                                {plan.invoiceNumber}
                            </Badge>
                        )}
                    </div>
                    <Accordion type="single" collapsible>
                        <AccordionItem value="items">
                            <AccordionTrigger>View Items</AccordionTrigger>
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
                                            {plan.items.map((dispatchItem) => {
                                                 const details = [
                                                    dispatchItem.item.lamination,
                                                    dispatchItem.item.laminateFinish,
                                                    dispatchItem.item.pvc,
                                                ].filter(Boolean).join(', ');

                                                return (
                                                    <TableRow key={dispatchItem.item.id}>
                                                        <TableCell>{dispatchItem.customerName}</TableCell>
                                                        <TableCell>
                                                            <div className="font-medium">{dispatchItem.item.boardType} {dispatchItem.item.thickness}mm {dispatchItem.item.size}ft</div>
                                                            <div className="text-muted-foreground text-xs">{details}</div>
                                                        </TableCell>
                                                        <TableCell>{dispatchItem.item.quantity}</TableCell>
                                                    </TableRow>
                                                )
                                            })}
                                        </TableBody>
                                    </Table>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                    </Accordion>
                </CardContent>
                <div className="p-4 pt-0 flex justify-end">
                    <Button onClick={() => setIsDispatchModalOpen(true)} disabled={plan.status === 'Dispatched'}>
                        <Send className="mr-2 h-4 w-4" />
                        Dispatch
                    </Button>
                </div>
            </Card>
        </>
    )
}
