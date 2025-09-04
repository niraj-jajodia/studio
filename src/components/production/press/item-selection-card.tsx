
"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OrderItem, ProductionShift, ProductVariable, AcRoomPaperStockItem } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getAcRoomPaperStock } from "@/data/inventory-data";
import { Loader2, Edit, Weight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PaperSelectionModal } from "./paper-selection-modal";
import { ShiftSelectionModal } from "./shift-selection-modal";
import { useToast } from "@/hooks/use-toast";


type ItemData = {
    orderId: string;
    customerName: string;
    item: OrderItem;
    plannedQuantity: number;
    plannedLamination: string;
    shift: ProductionShift;
    selectedPaper: Record<string, Record<string, number>>;
};
interface ItemSelectionCardProps {
    orderId: string;
    customerName: string;
    item: OrderItem;
    remainingQuantity: number;
    laminationOptions: ProductVariable[];
    onAddItemToPlan: (data: ItemData) => Promise<void>;
}

type DesignRequirement = {
    designName: string;
    requiredQty: number;
    selectedQty: number;
    availableStock: AcRoomPaperStockItem[];
};

export function ItemSelectionCard({ orderId, customerName, item, remainingQuantity, laminationOptions, onAddItemToPlan }: ItemSelectionCardProps) {
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isShiftModalOpen, setIsShiftModalOpen] = React.useState(false);
    const [isPaperModalOpen, setIsPaperModalOpen] = React.useState(false);
    const [productionQuantity, setProductionQuantity] = React.useState(remainingQuantity);
    const [plannedLamination, setPlannedLamination] = React.useState(item.lamination);
    const [designRequirements, setDesignRequirements] = React.useState<DesignRequirement[]>([]);
    const [selectedPaper, setSelectedPaper] = React.useState<Record<string, Record<string, number>>>({}); // { designName: { stockKey: qty } }

    const shouldShowSide2 = item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design);


    const handleAddToPlanClick = async () => {
        if (plannedLamination === 'Plain') {
             toast({ title: "Invalid Selection", description: "Plain items cannot be sent to the press.", variant: "destructive" });
            return;
        }

        const requiredPaperQty = plannedLamination === 'BSL' ? productionQuantity * 2 : productionQuantity;
        const designsToProcure = [
            { name: item.side1Design, qty: requiredPaperQty },
        ];

        if (shouldShowSide2 && plannedLamination === 'BSL') {
            designsToProcure.push({ name: item.side2Design, qty: requiredPaperQty });
        } else if (plannedLamination === 'OSL' && item.side2Design) {
             designsToProcure.push({ name: item.side2Design, qty: requiredPaperQty });
        }


        const stock = await getAcRoomPaperStock();
        const requirements: DesignRequirement[] = [];

        for (const design of designsToProcure) {
            if (design.name) {
                const stockForDesign = Object.values(stock).filter(s => s.designName === design.name);
                requirements.push({
                    designName: design.name,
                    requiredQty: design.qty,
                    selectedQty: 0,
                    availableStock: stockForDesign,
                });
            }
        }

        if (requirements.length > 0) {
            setDesignRequirements(requirements);
            setIsPaperModalOpen(true);
        } else {
             // For OSR or if no designs are specified (should not happen with validation)
            setIsShiftModalOpen(true);
        }
    }
    
    const handlePaperSelectionConfirm = (designName: string, quantities: Record<string, number>) => {
        const newSelectedPaper = { ...selectedPaper, [designName]: quantities };
        setSelectedPaper(newSelectedPaper);

        const currentReqIndex = designRequirements.findIndex(req => req.designName === designName);
        const nextReq = designRequirements[currentReqIndex + 1];

        if (nextReq) {
            setDesignRequirements(prev => prev.map(req => req.designName === designName ? { ...req, selectedQty: Object.values(quantities).reduce((a,b) => a+b, 0) } : req));
            // This is tricky, we might need a way to open the modal for the *next* requirement
        } else {
            setIsPaperModalOpen(false);
            setIsShiftModalOpen(true);
        }
    };
    
    const handleShiftSelectionConfirm = async (shift: ProductionShift) => {
        setIsSubmitting(true);
        setIsShiftModalOpen(false);
        
        await onAddItemToPlan({
            orderId,
            customerName,
            item,
            plannedQuantity: productionQuantity,
            plannedLamination,
            shift,
            selectedPaper,
        });

        setIsSubmitting(false);
    }
    

    return (
        <>
        {isPaperModalOpen && designRequirements.map(req => (
            <PaperSelectionModal
                key={req.designName}
                isOpen={isPaperModalOpen && designRequirements.some(r => r.designName === req.designName)}
                onClose={() => setIsPaperModalOpen(false)}
                requirement={req}
                onConfirm={handlePaperSelectionConfirm}
                initialSelections={selectedPaper[req.designName] || {}}
            />
        ))}

        <ShiftSelectionModal 
            isOpen={isShiftModalOpen}
            onClose={() => setIsShiftModalOpen(false)}
            onConfirm={handleShiftSelectionConfirm}
        />

        <Card>
            <CardContent className="p-4 flex flex-col md:flex-row justify-between items-start md:items-center">
                 <div className="space-y-1 flex-1 mb-4 md:mb-0">
                    <p className="font-semibold">{item.boardType} {item.thickness}mm {item.size}ft</p>
                    <p className="text-sm text-muted-foreground">
                        {item.lamination}{item.lamination !== 'Plain' ? ` - ${item.laminateFinish}` : ''}
                    </p>
                    {item.lamination !== 'Plain' && (
                        <p className="text-xs text-muted-foreground">
                            {item.side1Design} {shouldShowSide2 ? `/ ${item.side2Design}` : ''}
                        </p>
                    )}
                     <div className="flex items-center gap-2 pt-1">
                        <Badge variant="secondary">Order Qty: {item.quantity} pcs</Badge>
                        <Badge variant="destructive">Remaining: {remainingQuantity}</Badge>
                        {item.weight && <Badge variant="outline"><Weight className="mr-1 h-3 w-3" />~{item.weight.toFixed(2)} kgs</Badge>}
                    </div>
                </div>
                <div className="flex items-end gap-2 w-full md:w-auto">
                    <div className="grid gap-1.5 flex-1">
                        <Label htmlFor={`qty-${item.id}`} className="text-xs">Prod. Qty</Label>
                        <Input
                            id={`qty-${item.id}`}
                            type="number"
                            value={productionQuantity}
                            onChange={(e) => setProductionQuantity(Number(e.target.value))}
                            max={remainingQuantity}
                            min={1}
                        />
                    </div>
                     <div className="grid gap-1.5">
                        <Label htmlFor={`lamination-${item.id}`} className="text-xs">Lamination</Label>
                        <Select value={plannedLamination} onValueChange={setPlannedLamination} disabled={true}>
                            <SelectTrigger className="w-[120px]">
                                <SelectValue placeholder="Select" />
                            </SelectTrigger>
                            <SelectContent>
                                {laminationOptions.map(opt => <SelectItem key={opt.id} value={opt.value}>{opt.value}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <Button onClick={handleAddToPlanClick} disabled={isSubmitting || productionQuantity <= 0 || productionQuantity > remainingQuantity}>
                        {isSubmitting ? <Loader2 className="animate-spin" /> : "Plan"}
                    </Button>
                </div>
            </CardContent>
        </Card>
        </>
    );
}
