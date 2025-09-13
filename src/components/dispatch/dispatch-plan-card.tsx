
"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { DispatchPlan } from "@/lib/types";
import { Accordion, AccordionContent, AccordionItem, AccordionHeader, AccordionTrigger } from "../ui/accordion";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "../ui/table";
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
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import Link from "next/link";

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
    const router = useRouter();
    const { setIsNavigating } = useAuth();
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
    
    const handleCardClick = (e: React.MouseEvent<HTMLDivElement>) => {
        // Prevent navigation if a button or trigger inside the card was clicked
        if ((e.target as HTMLElement).closest('button, a, [role="button"], [role="link"]')) {
            return;
        }
        setIsNavigating(true);
        router.push(`/dispatch/${plan.id}?date=${plan.dispatchDate}`);
    }

    const totalWeight = plan.items.reduce((sum, current) => sum + (current.item.weight || 0), 0);
    const totalQuantity = plan.items.reduce((sum, current) => sum + current.item.quantity, 0);
    
    const isOverweight = React.useMemo(() => {
        if (!plan.permittedWeight || plan.permittedWeight <= 0) {
            return false;
        }
        const permittedWeightKg = plan.permittedWeight * 1000;
        const lowerBound = permittedWeightKg * 0.90;
        const upperBound = permittedWeightKg * 1.10;
        
        return totalWeight < lowerBound || totalWeight > upperBound;
    }, [totalWeight, plan.permittedWeight]);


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

            <Card className="cursor-pointer hover:border-primary transition-colors" onClick={handleCardClick}>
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
                             {plan.invoiceNumbers && plan.invoiceNumbers.map((invoiceNumber) => (
                                <Badge key={invoiceNumber} variant="secondary">
                                    <Receipt className="mr-1 h-3 w-3" />
                                    {invoiceNumber}
                                </Badge>
                             ))}
                        </div>
                        <CardDescription>
                            {plan.vehicleType} - {plan.ownerName} {plan.ownerContactNumber && `(${plan.ownerContactNumber})`}
                        </CardDescription>
                    </div>
                     <div className="flex items-center gap-1">
                         {plan.status !== 'Dispatched' && (
                            <>
                                <Button asChild variant="ghost" size="icon">
                                    <Link href={`/dispatch/${plan.id}/edit?date=${plan.dispatchDate}`} onClick={(e) => { e.stopPropagation(); setIsNavigating(true); }}>
                                        <Pencil className="h-4 w-4" />
                                    </Link>
                                </Button>
                                <Button variant="ghost" size="icon" onClick={(e) => {e.stopPropagation(); setIsAlertOpen(true)}}>
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                            </>
                         )}
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center justify-start gap-2 mb-2 flex-wrap">
                         <Badge variant="secondary">{plan.items.length} item(s) - {totalQuantity.toLocaleString('en-IN')} pcs</Badge>
                        {plan.permittedWeight && (
                            <Badge variant="outline" className={cn(isOverweight && 'bg-destructive/10 text-destructive border-destructive/50')}>
                                Permitted Wt: {plan.permittedWeight} MT
                            </Badge>
                        )}
                        {totalWeight > 0 && (
                             <Badge variant="outline" className={cn(isOverweight && 'bg-destructive/10 text-destructive border-destructive/50')}>
                                Net Wt: {(totalWeight / 1000).toFixed(2)} MT
                            </Badge>
                        )}
                    </div>
                    <Accordion type="single" collapsible onClick={(e) => e.stopPropagation()}>
                        <AccordionItem value="items">
                            <AccordionTrigger>View Items</AccordionTrigger>
                            <AccordionContent>
                                <div className="space-y-4">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Customer</TableHead>
                                                <TableHead>Item</TableHead>
                                                <TableHead className="text-right">Qty</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {plan.items.map((dispatchItem, index) => {
                                                 const details = [
                                                    dispatchItem.item.lamination,
                                                    dispatchItem.item.laminateFinish,
                                                    dispatchItem.item.pvc,
                                                ].filter(Boolean).join(', ');

                                                return (
                                                    <TableRow key={`${dispatchItem.item.id}-${index}`}>
                                                        <TableCell>{dispatchItem.customerName}</TableCell>
                                                        <TableCell>
                                                            <div className="font-medium">{dispatchItem.item.boardType} {dispatchItem.item.thickness}mm {dispatchItem.item.size}ft</div>
                                                            <div className="text-muted-foreground text-xs">{details}</div>
                                                        </TableCell>
                                                        <TableCell className="text-right">{dispatchItem.item.quantity.toLocaleString('en-IN')}</TableCell>
                                                    </TableRow>
                                                )
                                            })}
                                        </TableBody>
                                        <TableFooter>
                                            <TableRow>
                                                <TableCell colSpan={2} className="text-right font-bold">Total Quantity</TableCell>
                                                <TableCell className="text-right font-bold">{totalQuantity.toLocaleString('en-IN')} pcs</TableCell>
                                            </TableRow>
                                        </TableFooter>
                                    </Table>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                    </Accordion>
                </CardContent>
                {plan.status !== 'Dispatched' && (
                    <div className="p-4 pt-0 flex justify-end">
                        <Button onClick={(e) => { e.stopPropagation(); setIsDispatchModalOpen(true);}} disabled={plan.status === 'Dispatched'}>
                            <Send className="mr-2 h-4 w-4" />
                            Dispatch
                        </Button>
                    </div>
                )}
            </Card>
        </>
    )
}
