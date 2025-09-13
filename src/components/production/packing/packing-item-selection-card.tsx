
"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Order, OrderItem, ProductConfig, ProductVariable } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, PlusCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

interface PackingItemSelectionCardProps {
    order: Order;
    item: OrderItem;
    pvcTypeOptions: ProductVariable[];
    onAddItem: (data: any) => void;
    disabled: boolean;
}

export function PackingItemSelectionCard({ order, item, pvcTypeOptions, onAddItem, disabled }: PackingItemSelectionCardProps) {
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [plannedQuantity, setPlannedQuantity] = React.useState(item.remainingPackingQuantity ?? 0);
    const [side1Pvc, setSide1Pvc] = React.useState(item.side1Pvc || "");
    const [side2Pvc, setSide2Pvc] = React.useState(item.side2Pvc || "");
    
    const needsOneSidePvc = item.pvc === 'One Side PVC';
    const needsBothSidePvc = item.pvc === 'Both Side PVC';
    const remainingPackingQuantity = item.remainingPackingQuantity ?? 0;
    
    const handleAdd = async () => {
        if (!plannedQuantity || plannedQuantity <= 0) {
            toast({ title: "Invalid Quantity", description: "Please enter a quantity greater than zero.", variant: "destructive" });
            return;
        }

        setIsSubmitting(true);
        try {
            await onAddItem({
                orderId: order.id,
                customerName: order.customerName,
                item: { ...item, quantity: item.quantity },
                plannedQuantity: plannedQuantity,
                side1Pvc: needsOneSidePvc || needsBothSidePvc ? side1Pvc : '',
                side2Pvc: needsBothSidePvc ? side2Pvc : '',
                order: order,
            });
            setPlannedQuantity(0);
        } catch (error) {
            // Error is handled by the parent component
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const details = [
        item.lamination,
        item.laminateFinish,
        item.side1Design,
        (item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design)) ? item.side2Design : undefined,
        item.pvc,
    ].filter(Boolean).join(' | ');

    return (
        <Card>
            <CardContent className="p-4 flex flex-col gap-4">
                <div className="flex justify-between items-start">
                    <div className="space-y-1">
                        <p className="font-semibold">{item.boardType} {item.thickness}mm {item.size}ft</p>
                        <p className="text-sm text-muted-foreground">{details}</p>
                        <div className="flex items-center gap-2 pt-1">
                            <Badge variant="secondary">Order Qty: {item.quantity} pcs</Badge>
                            <Badge variant="destructive">Remaining for Packing: {remainingPackingQuantity}</Badge>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="grid gap-1.5 lg:col-span-2">
                        <Label htmlFor={`qty-${item.id}`} className="text-xs">Packing Quantity</Label>
                        <Input
                            id={`qty-${item.id}`}
                            type="number"
                            value={plannedQuantity}
                            onChange={(e) => setPlannedQuantity(Number(e.target.value))}
                            max={remainingPackingQuantity}
                            min={1}
                        />
                    </div>
                    {(needsOneSidePvc || needsBothSidePvc) && (
                        <div className="grid gap-1.5">
                            <Label htmlFor={`pvc1-${item.id}`} className="text-xs">Side 1 PVC</Label>
                            <Select value={side1Pvc} onValueChange={setSide1Pvc}>
                                <SelectTrigger><SelectValue placeholder="Select PVC" /></SelectTrigger>
                                <SelectContent>
                                    {pvcTypeOptions.map(opt => <SelectItem key={opt.id} value={opt.value}>{opt.value}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    {needsBothSidePvc && (
                        <div className="grid gap-1.5">
                            <Label htmlFor={`pvc2-${item.id}`} className="text-xs">Side 2 PVC</Label>
                             <Select value={side2Pvc} onValueChange={setSide2Pvc}>
                                <SelectTrigger><SelectValue placeholder="Select PVC" /></SelectTrigger>
                                <SelectContent>
                                    {pvcTypeOptions.map(opt => <SelectItem key={opt.id} value={opt.value}>{opt.value}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                </div>
            </CardContent>
            <CardFooter className="flex justify-end">
                <Button 
                    onClick={handleAdd} 
                    disabled={
                        isSubmitting || 
                        disabled || 
                        plannedQuantity <= 0 || 
                        plannedQuantity > remainingPackingQuantity ||
                        (needsOneSidePvc && !side1Pvc) ||
                        (needsBothSidePvc && (!side1Pvc || !side2Pvc))
                    }
                >
                    {isSubmitting ? <Loader2 className="animate-spin" /> : <PlusCircle className="mr-2" />}
                    Add to Packing Plan
                </Button>
            </CardFooter>
        </Card>
    );
}
