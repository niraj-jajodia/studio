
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
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Order, OrderItem, ProductionShift, ProductVariable, AcRoomPaperStockItem } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getAcRoomPaperStock, createStockKey } from "@/data/inventory-data";
import { Loader2, Edit, Weight, AlertTriangle, Images, Filter, ArrowDown, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PaperSelectionModal } from "./paper-selection-modal";
import { ShiftSelectionModal } from "./shift-selection-modal";
import { useToast } from "@/hooks/use-toast";
import { useOrderFormData } from "@/hooks/use-order-form-data";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";


type SelectedItemValue = {
    quantity?: number;
    side1Pvc?: string;
    side2Pvc?: string;
};

interface PackingItemSelectionCardProps {
    item: OrderItem;
    pvcTypeOptions: ProductVariable[];
    onValueChange: (itemId: string, values: SelectedItemValue) => void;
    isSelected: boolean;
    onSelectToggle: (itemId: string) => void;
}

type DesignRequirement = {
    designName: string;
    requiredQty: number;
    selectedQty: number;
    availableStock: AcRoomPaperStockItem[];
};

function DebugModal({ info, onClose, onProceed }: { info: string, onClose: () => void, onProceed: () => void }) {
    return (
        <Dialog open={true} onOpenChange={onClose}>
            <DialogContent className="max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Debug: Stock Lookup</DialogTitle>
                    <DialogDescription>
                        This shows the data being used to find available stock.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4">
                    <Label>Debug Information</Label>
                    <Textarea 
                        readOnly
                        value={info}
                        className="min-h-[250px] text-xs font-mono"
                    />
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={onProceed}>
                        Proceed to Selection
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}


interface ItemSelectionCardProps {
    orderId: string;
    customerName: string;
    item: OrderItem;
    remainingQuantity: number;
    laminationOptions: ProductVariable[];
    onAddItemToPlan: (data: any) => void;
}

export function ItemSelectionCard({ orderId, customerName, item, remainingQuantity, laminationOptions, onAddItemToPlan }: { orderId: string, customerName: string, item: OrderItem, remainingQuantity: number, laminationOptions: ProductVariable[], onAddItemToPlan: (data: any) => void }) {
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isShiftModalOpen, setIsShiftModalOpen] = React.useState(false);
    const [isPaperModalOpen, setIsPaperModalOpen] = React.useState(false);
    const [productionQuantity, setProductionQuantity] = React.useState(remainingQuantity);
    const [plannedLamination, setPlannedLamination] = React.useState(item.lamination);
    const [designRequirements, setDesignRequirements] = React.useState<DesignRequirement[]>([]);
    const [selectedPaper, setSelectedPaper] = React.useState<Record<string, Record<string, number>>>({}); // { designName: { stockKey: qty } }
    const [currentDesignForModal, setCurrentDesignForModal] = React.useState<string | null>(null);
    const [acRoomPaperStock, setAcRoomPaperStock] = React.useState<Record<string, AcRoomPaperStockItem>>({});
    
    // Debugging state
    const [isDebugModalOpen, setIsDebugModalOpen] = React.useState(false);
    const [debugInfo, setDebugInfo] = React.useState('');
    const [modalData, setModalData] = React.useState<{ requirement: DesignRequirement, initialSelections: Record<string, number> } | null>(null);


    const { productConfig } = useOrderFormData();
    
    const shouldShowSide2 = item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design);
    
    const calculateRequirements = React.useCallback(async () => {
        if (plannedLamination === 'Plain' || !productionQuantity) {
            setDesignRequirements([]);
            return;
        }

        const designsToProcure = new Map<string, number>();
        const qty = productionQuantity || 0;
        
        if (item.lamination !== 'Plain') {
            if (item.side1Design) {
                designsToProcure.set(item.side1Design, (designsToProcure.get(item.side1Design) || 0) + qty);
            }
            if (item.side2Design && item.lamination === 'BSL') {
                designsToProcure.set(item.side2Design, (designsToProcure.get(item.side2Design) || 0) + qty);
            }
        }
        
        const stock = await getAcRoomPaperStock();
        setAcRoomPaperStock(stock);

        const requirements: DesignRequirement[] = Array.from(designsToProcure.entries()).map(([designName, requiredQty]) => {
            return {
                designName,
                requiredQty,
                selectedQty: 0,
                availableStock: []
            }
        });
        
        setDesignRequirements(requirements);
        setSelectedPaper({});

    }, [plannedLamination, productionQuantity, item.side1Design, item.side2Design, item.lamination]);


    React.useEffect(() => {
        calculateRequirements();
    }, [calculateRequirements]);


     const acRoomStockDisplay = React.useMemo(() => {
        if (!item.side1Design || !item.size || !productConfig || Object.keys(acRoomPaperStock).length === 0) return null;
        
        const [reqLength, reqWidth] = item.size.split('x').map(Number);
        if (isNaN(reqLength) || isNaN(reqWidth)) return null;

        const allPossibleSizes = productConfig.paperSizeOptions.map(p => p.value);
        const usableSizes = allPossibleSizes.filter(size => {
            const [stockLength, stockWidth] = size.split('x').map(Number);
            if (isNaN(stockLength) || isNaN(stockWidth)) return false;
            
            const canFitAsIs = stockLength >= reqLength && stockWidth >= reqWidth;
            const canFitRotated = stockLength >= reqWidth && stockWidth >= reqLength;
            return canFitAsIs || canFitRotated;
        });

        const parts: string[] = [];

        usableSizes.forEach(size => {
            const key = createStockKey(item.side1Design!, size);
            const stock = acRoomPaperStock[key];
            if (stock) {
                const netQuantity = (stock.quantity || 0) - (stock.blocked || 0);
                if (netQuantity > 0) {
                    parts.push(`${size}ft - ${netQuantity.toLocaleString()} pcs`);
                }
            }
        });
        
        parts.sort((a,b) => a.localeCompare(b));

        if (parts.length === 0) return null;

        return `(AC Room Stock: ${parts.join('; ')})`;
    }, [item.side1Design, item.size, acRoomPaperStock, productConfig]);


    const handleAddToPlanClick = async () => {
        if (plannedLamination === 'Plain') {
             toast({ title: "Invalid Selection", description: "Plain items cannot be sent to the press.", variant: "destructive" });
            return;
        }

        const allRequirementsMet = designRequirements.every(req => req.selectedQty === req.requiredQty);
        if(!allRequirementsMet) {
            toast({ title: "Paper Requirement Not Met", description: "Please select the required quantity of paper from AC room stock.", variant: "destructive" });
            return;
        }
        setIsShiftModalOpen(true);
    }
    
    const handlePaperSelectionConfirm = (designName: string, quantities: Record<string, number>) => {
        if (currentDesignForModal) {
             setSelectedPaper(prev => ({ ...prev, [currentDesignForModal]: quantities }));
            
            const newSelectedQty = Object.values(quantities).reduce((a,b) => a+b, 0);
            
            setDesignRequirements(prev => prev.map(req => 
                req.designName === currentDesignForModal ? { ...req, selectedQty: newSelectedQty } : req
            ));
        }
        setIsPaperModalOpen(false);
        setCurrentDesignForModal(null);
    };

    const handleOpenPaperModal = (requirement: DesignRequirement) => {
        if (!productConfig || !item.size) return;
        
        const [reqLength, reqWidth] = item.size.split('x').map(Number);
        if (isNaN(reqLength) || isNaN(reqWidth)) return;

        const allPossibleSizes = productConfig.paperSizeOptions.map(p => p.value);
        const usableSizes = allPossibleSizes.filter(size => {
            const [stockLength, stockWidth] = size.split('x').map(Number);
            if (isNaN(stockLength) || isNaN(stockWidth)) return false;
            
            const canFitAsIs = stockLength >= reqLength && stockWidth >= reqWidth;
            const canFitRotated = stockLength >= reqWidth && stockWidth >= reqLength;
            return canFitAsIs || canFitRotated;
        });
        
        const generatedKeysSet = new Set(usableSizes.map(size => createStockKey(requirement.designName, size)));
        
        const foundStockKeys = Object.keys(acRoomPaperStock).filter(key =>
            generatedKeysSet.has(key)
        );

        const stockForDesign = foundStockKeys.map(key => ({
            ...acRoomPaperStock[key],
            key: key, // Ensure the key is part of the object
        }));

        const updatedRequirement = { ...requirement, availableStock: stockForDesign };

        const debugString = `
== STEP 1: Debug Info ==
Design Name: ${requirement.designName}
Required Qty: ${requirement.requiredQty}

== STEP 2: Find Usable Paper Sizes for Item Size "${item.size}" ==
Usable Sizes: ${usableSizes.join(', ')}

== STEP 3: Generate Sanitized Keys for Lookup ==
Generated Keys: ${Array.from(generatedKeysSet).join(', ')}

== STEP 4: Cached AC Room Stock ==
${JSON.stringify(acRoomPaperStock, null, 2)}

== STEP 5: Resulting Stock for Modal ==
Found Stock Items (${stockForDesign.length}):
${stockForDesign.map(s => `  - ${s.key}: ${s.quantity || 0} (Blocked: ${s.blocked || 0})`).join('\n')}
        `;
        
        setDebugInfo(debugString);
        setDesignRequirements(prev => prev.map(r => r.designName === requirement.designName ? updatedRequirement : r));
        setModalData({ requirement: updatedRequirement, initialSelections: selectedPaper[requirement.designName] || {} });
        setCurrentDesignForModal(requirement.designName);
        setIsDebugModalOpen(true);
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
            {isDebugModalOpen && (
                <DebugModal 
                    info={debugInfo}
                    onClose={() => setIsDebugModalOpen(false)}
                    onProceed={() => {
                        setIsDebugModalOpen(false);
                        setIsPaperModalOpen(true);
                    }}
                />
            )}
        
            {isPaperModalOpen && modalData && (
                <PaperSelectionModal
                    isOpen={isPaperModalOpen}
                    onClose={() => setIsPaperModalOpen(false)}
                    requirement={modalData.requirement}
                    onConfirm={handlePaperSelectionConfirm}
                    initialSelections={modalData.initialSelections}
                />
            )}

            <ShiftSelectionModal 
                isOpen={isShiftModalOpen}
                onClose={() => setIsShiftModalOpen(false)}
                onConfirm={handleShiftSelectionConfirm}
            />

            <Card>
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
                                <Badge variant="secondary">Order Qty: {item.quantity} pcs</Badge>
                                <Badge variant="destructive">Remaining: {remainingQuantity}</Badge>
                                {item.weight && <Badge variant="outline"><Weight className="mr-1 h-3 w-3" />~{item.weight.toFixed(2)} kgs</Badge>}
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="grid gap-1.5 flex-1">
                            <Label htmlFor={`qty-${item.id}`} className="text-xs">Production Quantity</Label>
                            <Input
                                id={`qty-${item.id}`}
                                type="number"
                                value={productionQuantity}
                                onChange={(e) => setProductionQuantity(Number(e.target.value))}
                                max={remainingQuantity}
                                min={1}
                            />
                        </div>
                        <div className="grid gap-1.5 flex-1">
                             <Label htmlFor={`lamination-${item.id}`} className="text-xs">Planned Lamination</Label>
                            <Select value={plannedLamination} onValueChange={setPlannedLamination} disabled>
                                <SelectTrigger><SelectValue placeholder="Select Lamination" /></SelectTrigger>
                                <SelectContent>
                                    {laminationOptions.map(opt => <SelectItem key={opt.id} value={opt.value}>{opt.value}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    
                     {plannedLamination !== 'Plain' && (
                        <div className="p-4 border rounded-md bg-muted/50 space-y-4">
                            <h4 className="font-semibold text-sm">AC Room Paper Requirement</h4>
                            {acRoomStockDisplay && <p className="text-xs text-muted-foreground">{acRoomStockDisplay}</p>}
                            {designRequirements.map(req => {
                                const isMet = req.selectedQty === req.requiredQty;
                                const actualSelected = Object.values(selectedPaper[req.designName] || {}).reduce((a, b) => a + b, 0);

                                return (
                                    <div key={req.designName} className="flex justify-between items-center text-sm">
                                        <div className="flex items-center gap-2">
                                            <span>{req.designName}</span>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className="h-6 w-6"
                                                onClick={() => handleOpenPaperModal(req)}
                                            >
                                                <Edit className="h-3 w-3" />
                                            </Button>
                                        </div>
                                        <Badge variant={isMet ? "default" : "destructive"}>
                                            Required: {req.requiredQty}, Selected: {actualSelected}
                                        </Badge>
                                    </div>
                                )
                            })}
                             {designRequirements.length > 0 && designRequirements.every(req => req.availableStock.length === 0) && (
                                <p className="text-center text-xs text-destructive">No usable stock found in AC Room.</p>
                             )}
                        </div>
                    )}


                </CardContent>
                <CardFooter className="flex justify-end">
                     <Button onClick={handleAddToPlanClick} disabled={isSubmitting || productionQuantity <= 0 || productionQuantity > remainingQuantity}>
                        {isSubmitting ? <Loader2 className="animate-spin" /> : "Add to Press Plan"}
                    </Button>
                </CardFooter>
            </Card>
        </>
    );
}
    
