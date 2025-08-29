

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
import { AcRoomPaperStockItem, OrderItem, ProductionShift, ProductVariable } from "@/lib/types";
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

function ConfirmPlanEntryModal({ isOpen, onClose, onConfirm, itemData, isSaving }: { isOpen: boolean; onClose: () => void; onConfirm: () => void; itemData: ItemData | null; isSaving: boolean; }) {
    if (!itemData) return null;
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Confirm Database Record</DialogTitle>
                    <DialogDescription>
                        Review the JSON object that will be created in the database.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 bg-muted rounded-md max-h-[50vh] overflow-y-auto">
                    <pre className="text-xs p-4">
                        {JSON.stringify(itemData, null, 2)}
                    </pre>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={isSaving}>Cancel</Button>
                    <Button onClick={onConfirm} disabled={isSaving}>
                         {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Confirm & Save
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

function DebugModal({ isOpen, onClose, keys }: { isOpen: boolean; onClose: () => void; keys: string[] }) {
    if (!isOpen) return null;
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>AC-Room Paper Stock Lookup Keys</DialogTitle>
                    <DialogDescription>
                        The following keys (design names) will be used to search for available paper stock.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-2">
                    {keys.map((key, index) => (
                        <pre key={index} className="text-sm p-2 bg-muted rounded-md">{key}</pre>
                    ))}
                </div>
                <DialogFooter>
                    <Button onClick={onClose}>Continue</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function ItemSelectionCard({ orderId, customerName, item, remainingQuantity, laminationOptions, onAddItemToPlan }: ItemSelectionCardProps) {
    const { toast } = useToast();
    const [isSelected, setIsSelected] = React.useState(false);
    const [quantity, setQuantity] = React.useState<number | undefined>(undefined);
    const [lamination, setLamination] = React.useState<string | undefined>(undefined);
    const [loadingStock, setLoadingStock] = React.useState(false);
    const [isSaving, setIsSaving] = React.useState(false);
    const [designRequirements, setDesignRequirements] = React.useState<DesignRequirement[]>([]);
    const [selectedPaper, setSelectedPaper] = React.useState<Record<string, Record<string, number>>>({}); // { designName_safe: { stockKey: qty } }
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [isShiftModalOpen, setIsShiftModalOpen] = React.useState(false);
    const [currentDesignForModal, setCurrentDesignForModal] = React.useState<DesignRequirement | null>(null);
    const [itemDataToConfirm, setItemDataToConfirm] = React.useState<ItemData | null>(null);
    const [isConfirmModalOpen, setIsConfirmModalOpen] = React.useState(false);
    const [isDebugModalOpen, setIsDebugModalOpen] = React.useState(false);
    const [debugKeys, setDebugKeys] = React.useState<string[]>([]);

    const availableLaminations = laminationOptions.filter(opt => opt.value !== "Plain");
    
    const fetchStockAndCalculateReqs = React.useCallback(async () => {
            if (!isSelected || !quantity || quantity <= 0) {
                setDesignRequirements([]);
                return;
            }

            setLoadingStock(true);
            try {
                const allStock = await getAcRoomPaperStock();
                const [itemLength, itemWidth] = item.size.split('x').map(Number);
                
                const requiredDesignsMap = new Map<string, number>();

                const designsToProcess: string[] = [];
                 if (lamination && lamination !== 'Plain') {
                    if(item.side1Design) designsToProcess.push(item.side1Design);
                    if(item.side2Design) designsToProcess.push(item.side2Design);
                } else {
                     if (lamination) {
                        const laminationMapping: Record<string, string> = { "BSL": "S. White", "OSL": "S. White", "OSR": "Plain Paper"};
                        const designName = laminationMapping[lamination];
                        if (designName) designsToProcess.push(designName);
                    }
                }

                designsToProcess.forEach(designName => {
                    const currentQty = requiredDesignsMap.get(designName) || 0;
                    requiredDesignsMap.set(designName, currentQty + quantity);
                });


                const reqs: DesignRequirement[] = Array.from(requiredDesignsMap.entries()).map(([designName, requiredQty]) => {
                    const safeDesignName = designName.replace(/\./g, '_');
                    const usableStock = Object.values(allStock)
                        .filter(stock => {
                            if (stock.designName.replace(/\./g, '_') !== safeDesignName) return false;
                            
                            const netQuantity = (stock.quantity || 0) - (stock.blocked || 0);
                            if (netQuantity <= 0) return false;

                            const [stockLength, stockWidth] = stock.size.split('x').map(Number);
                            if (isNaN(stockLength) || isNaN(stockWidth)) return false;

                            const canFitAsIs = stockLength >= itemLength && stockWidth >= itemWidth;
                            const canFitRotated = stockLength >= itemWidth && stockWidth >= itemLength;

                            return canFitAsIs || canFitRotated;
                        })
                        .map(stock => ({
                            ...stock,
                            quantity: (stock.quantity || 0) - (stock.blocked || 0) // Use net quantity for display
                        }))
                        .sort((a, b) => {
                            const [aLength, aWidth] = a.size.split('x').map(Number);
                            const [bLength, bWidth] = b.size.split('x').map(Number);
                            if (aLength !== bLength) return aLength - bLength;
                            return aWidth - bWidth;
                        });
                    
                    return {
                        designName,
                        requiredQty,
                        selectedQty: 0, 
                        availableStock: usableStock
                    };
                });
                
                setDesignRequirements(reqs);

            } catch (error) {
                console.error("Failed to fetch AC room stock", error);
            } finally {
                setLoadingStock(false);
            }
        }, [isSelected, quantity, item, lamination]);
        
    React.useEffect(() => {
        fetchStockAndCalculateReqs();
    }, [fetchStockAndCalculateReqs]);
    
     React.useEffect(() => {
        setDesignRequirements(prev => prev.map(req => {
            const safeDesignName = req.designName.replace(/\./g, '_');
            const selectedForDesign = selectedPaper[safeDesignName] || {};
            const totalSelected = Object.values(selectedForDesign).reduce((sum, qty) => sum + qty, 0);
            return { ...req, selectedQty: totalSelected };
        }));
    }, [selectedPaper]);


    const handleSelect = () => {
        const nextSelectedState = !isSelected;
        setIsSelected(nextSelectedState);

        if (nextSelectedState) {
            setQuantity(remainingQuantity);
            setLamination(item.lamination);
            
            // Debugging logic
            const designsToProcess: string[] = [];
            const currentLamination = item.lamination;
            if (currentLamination !== 'Plain') {
                if(item.side1Design) designsToProcess.push(item.side1Design);
                if(item.side2Design) designsToProcess.push(item.side2Design);
            } else {
                 if (currentLamination) {
                    const laminationMapping: Record<string, string> = { "BSL": "S. White", "OSL": "S. White", "OSR": "Plain Paper"};
                    const designName = laminationMapping[currentLamination];
                    if (designName) designsToProcess.push(designName);
                }
            }
            setDebugKeys(designsToProcess.map(d => d.replace(/\./g, '_')));
            setIsDebugModalOpen(true);


        } else {
            setQuantity(undefined);
            setLamination(undefined);
            setSelectedPaper({});
        }
    };
    
    const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value === '' ? undefined : Number(e.target.value);
        setQuantity(value);
    };
    
    const handleLaminationChange = (value: string) => {
        setLamination(value);
    };

    const handleOpenModal = (req: DesignRequirement) => {
        setCurrentDesignForModal(req);
        setIsModalOpen(true);
    };

    const handleConfirmQuantities = (designName: string, newQuantities: Record<string, number>) => {
        const safeDesignName = designName.replace(/\./g, '_');
        setSelectedPaper(prev => ({
            ...prev,
            [safeDesignName]: newQuantities
        }));
        setIsModalOpen(false);
    };

    const handleAddToPlan = (shift: ProductionShift) => {
        if (!quantity || !lamination) return;
        
        setIsShiftModalOpen(false);
        const itemData: ItemData = {
            orderId: orderId,
            customerName: customerName,
            item: {
                ...item,
                orderItemStatus: "In Production",
                isFulfilledFromStock: item.isFulfilledFromStock || false,
                fulfilledFromStockId: item.fulfilledFromStockId || '',
            },
            plannedQuantity: quantity,
            plannedLamination: lamination,
            shift: shift,
            selectedPaper: selectedPaper || {},
        };
        setItemDataToConfirm(itemData);
        setIsConfirmModalOpen(true);
    };

    const executeSave = async () => {
        if (!itemDataToConfirm) return;
        setIsSaving(true);
        try {
            await onAddItemToPlan(itemDataToConfirm);
             // Reset the card state after adding
            setIsSelected(false);
            setQuantity(undefined);
            setLamination(undefined);
            setSelectedPaper({});
        } catch (error) {
            // Error is handled in the parent component where the toast is shown
            // No need to show a toast here as well
        } finally {
            setIsSaving(false);
            setIsConfirmModalOpen(false);
            setItemDataToConfirm(null);
        }
    }

    const shouldShowSide2 = item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design);

    const areAllRequirementsMet = designRequirements.length > 0 && designRequirements.every(req => req.selectedQty >= req.requiredQty);

    return (
        <>
            {currentDesignForModal && (
                <PaperSelectionModal
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    requirement={currentDesignForModal}
                    onConfirm={handleConfirmQuantities}
                    initialSelections={selectedPaper[currentDesignForModal.designName.replace(/\./g, '_')] || {}}
                />
            )}
            <ShiftSelectionModal
                isOpen={isShiftModalOpen}
                onClose={() => setIsShiftModalOpen(false)}
                onConfirm={handleAddToPlan}
            />
             <ConfirmPlanEntryModal
                isOpen={isConfirmModalOpen}
                onClose={() => setIsConfirmModalOpen(false)}
                onConfirm={executeSave}
                itemData={itemDataToConfirm}
                isSaving={isSaving}
            />
             <DebugModal
                isOpen={isDebugModalOpen}
                onClose={() => setIsDebugModalOpen(false)}
                keys={debugKeys}
             />

            <Card className={isSelected ? 'border-primary' : ''}>
                <CardContent className="p-4 flex flex-col gap-4">
                    <div className="flex justify-between items-start">
                        <div className="space-y-1">
                            <p className="font-semibold">{item.boardType} {item.thickness}mm {item.size}ft</p>
                            <p className="text-sm text-muted-foreground">
                                {item.lamination}{item.lamination !== 'Plain' ? ` - ${item.laminateFinish || 'N/A'}` : ''}
                            </p>
                            {item.lamination !== 'Plain' && (
                                <p className="text-xs text-muted-foreground">
                                    {item.side1Design} {shouldShowSide2 ? `/ ${item.side2Design}` : ''}
                                </p>
                            )}
                            <p className="text-xs font-bold text-primary">Order Qty: {item.quantity} pcs / Rem: {remainingQuantity} pcs</p>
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
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="grid gap-2">
                                    <Label htmlFor={`quantity-${item.id}`} className="text-xs">Production Quantity</Label>
                                    <Input
                                        id={`quantity-${item.id}`}
                                        type="number"
                                        placeholder="Enter quantity"
                                        value={quantity ?? ''}
                                        onChange={handleQuantityChange}
                                        max={remainingQuantity}
                                    />
                                    {quantity !== undefined && quantity > remainingQuantity && (
                                        <p className="text-xs text-destructive">Cannot exceed remaining quantity.</p>
                                    )}
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor={`lamination-${item.id}`} className="text-xs">Planned Lamination</Label>
                                    <Select onValueChange={handleLaminationChange} value={lamination}>
                                        <SelectTrigger id={`lamination-${item.id}`}>
                                            <SelectValue placeholder="Select Lamination" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {availableLaminations.map(opt => (
                                                <SelectItem key={opt.id} value={opt.value}>{opt.value}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            {loadingStock ? (
                                <div className="flex items-center justify-center p-4">
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                    <span className="ml-2 text-sm text-muted-foreground">Loading AC Room Stock...</span>
                                </div>
                            ) : designRequirements.length > 0 && (
                                <div className="space-y-4 p-4 border rounded-md bg-muted/30">
                                <h3 className="font-semibold text-sm">AC Room Paper Requirement</h3>
                                {designRequirements.map(req => {
                                    const isRequirementMet = req.selectedQty >= req.requiredQty;
                                    const acRoomStockDisplayKey = `${req.designName.replace(/\./g, '_')}-${req.availableStock.length > 0 ? req.availableStock[0].size : ''}`;
                                    return (
                                        <div key={req.designName} className="space-y-2">
                                            <div className="flex justify-between items-center">
                                                    <p className="font-medium text-xs">{req.designName}</p>
                                                    <Badge variant={isRequirementMet ? 'default' : 'destructive'}>
                                                        Required: {req.requiredQty}, Selected: {req.selectedQty}
                                                    </Badge>
                                            </div>
                                                {req.availableStock.length > 0 ? (
                                                    <div className="flex flex-wrap gap-2">
                                                        {Object.entries(selectedPaper[req.designName.replace(/\./g, '_')] || {}).map(([key, qty]) => {
                                                            const stockItem = req.availableStock.find(s => s.key === key);
                                                            if (!stockItem) return null;
                                                            return <Badge key={key} variant="secondary">{stockItem.size} - {qty} pcs</Badge>;
                                                        })}
                                                        <Button
                                                            size="icon"
                                                            variant="ghost"
                                                            className="h-6 w-6"
                                                            onClick={() => handleOpenModal(req)}
                                                        >
                                                            <Edit className="h-3 w-3" />
                                                        </Button>
                                                    </div>
                                                ) : (
                                                    <p className="text-xs text-center text-destructive py-2">No usable stock found in AC Room.</p>
                                                )}
                                        </div>
                                    )
                                })}
                                </div>
                            )}
                        </div>
                    )}
                </CardContent>
                {isSelected && (
                    <CardFooter className="flex justify-end">
                        <Button onClick={() => setIsShiftModalOpen(true)} disabled={isSaving || !areAllRequirementsMet}>
                            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Add to Press Plan
                        </Button>
                    </CardFooter>
                )}
            </Card>
        </>
    );
}
