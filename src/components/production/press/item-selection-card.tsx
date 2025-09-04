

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
import { OrderItem, ProductionShift, ProductVariable } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getAcRoomPaperStock } from "@/data/inventory-data";
import { Loader2, Edit } from "lucide-react";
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
    const [isSelected, setIsSelected] = React.useState(false);
    const [values, setValues] = React.useState<SelectedItemValue>({});
    
    const shouldShowSide2 = item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design);

    const handleSelect = () => {
        const nextSelectedState = !isSelected;
        setIsSelected(nextSelectedState);

        if (nextSelectedState) {
            const newValues: SelectedItemValue = { 
                quantity: item.remainingqty ?? item.quantity, 
            };
            if (item.pvc === 'One Side PVC' || item.pvc === 'Both Side PVC') {
                 newValues.side1Pvc = item.side1Pvc;
            }
             if (item.pvc === 'Both Side PVC') {
                newValues.side2Pvc = item.side2Pvc;
            }
            setValues(newValues);
            onValueChange(item.id, newValues);
        } else {
            setValues({});
            onValueChange(item.id, {});
        }
    };
    
    const handleValueChange = <K extends keyof SelectedItemValue>(key: K, value: SelectedItemValue[K]) => {
        const newValues = { ...values, [key]: value };
        setValues(newValues);
        onValueChange(item.id, newValues);
    }
    
    const showSide1Pvc = item.pvc === 'One Side PVC' || item.pvc === 'Both Side PVC';
    const showSide2Pvc = item.pvc === 'Both Side PVC';


    return (
        <Card className={isSelected ? 'border-primary' : ''}>
            <CardContent className="p-4 flex flex-col gap-4">
                <div className="flex justify-between items-start">
                    <div className="space-y-1">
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
                            <p className="text-xs font-bold text-primary">Order Qty: {item.quantity} pcs / Rem: {item.remainingqty ?? item.quantity}</p>
                            {item.pvc && <p className="text-xs font-semibold text-purple-600">({item.pvc})</p>}
                        </div>
                    </div>
                    <Button 
                        type="button" 
                        variant={isSelected ? 'default' : 'outline'}
                        onClick={handleSelect}
                    >
                        {isSelected ? 'Selected' : 'Select'}
                    </Button>
                </div>

                {isSelected && (
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                         {showSide1Pvc && (
                            <div className="grid gap-2">
                                <Label htmlFor={`s1-pvc-${item.id}`} className="text-xs">Side 1 PVC</Label>
                                <Select 
                                    value={values.side1Pvc}
                                    onValueChange={(val) => handleValueChange('side1Pvc', val)}
                                    disabled={!!item.side1Pvc}
                                >
                                    <SelectTrigger><SelectValue placeholder="Select PVC" /></SelectTrigger>
                                    <SelectContent>
                                        {pvcTypeOptions.map(pvc => <SelectItem key={pvc.id} value={pvc.value}>{pvc.value}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                         )}
                         {showSide2Pvc && (
                             <div className="grid gap-2">
                                <Label htmlFor={`s2-pvc-${item.id}`} className="text-xs">Side 2 PVC</Label>
                                 <Select
                                    value={values.side2Pvc}
                                    onValueChange={(val) => handleValueChange('side2Pvc', val)}
                                    disabled={!!item.side2Pvc}
                                 >
                                    <SelectTrigger><SelectValue placeholder="Select PVC" /></SelectTrigger>
                                    <SelectContent>
                                        {pvcTypeOptions.map(pvc => <SelectItem key={pvc.id} value={pvc.value}>{pvc.value}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                         )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
