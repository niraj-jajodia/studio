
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
import { OrderItem, ProductionShift, ProductVariable, AcRoomPaperStockItem } from "@/lib/types";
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

function GeneratedKeysModal({ 
    isOpen, 
    onClose, 
    onContinue, 
    design, 
    paperSize, 
    usableSizes,
    keys,
    fullStock
}: { 
    isOpen: boolean, 
    onClose: () => void, 
    onContinue: () => void, 
    design: string, 
    paperSize: string,
    usableSizes: string[], 
    keys: string[],
    fullStock: Record<string, AcRoomPaperStockItem>
}) {
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-4xl">
                <DialogHeader>
                    <DialogTitle>Inventory Lookup Details</DialogTitle>
                    <DialogDescription>
                        This is a breakdown of how the system is searching for available paper stock.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 py-4">
                    <div className="space-y-4">
                        <div>
                             <h4 className="font-semibold mb-2 text-sm">Step 1: Required Item</h4>
                             <div className="p-2 border rounded-md text-sm">
                                 <p><strong>Design:</strong> {design}</p>
                                 <p><strong>Required Size:</strong> {paperSize}</p>
                             </div>
                        </div>
                        <div>
                             <h4 className="font-semibold mb-2 text-sm">Step 2: Find Usable Stock Sizes</h4>
                              <ScrollArea className="h-24 border rounded-md p-2">
                                {usableSizes.length > 0 ? (
                                    <ul className="list-disc list-inside text-sm">
                                        {usableSizes.map(size => <li key={size}>{size}</li>)}
                                    </ul>
                                ) : (
                                    <p className="text-sm text-muted-foreground">No usable paper sizes found in configuration for this item.</p>
                                )}
                            </ScrollArea>
                        </div>
                        <div>
                            <h4 className="font-semibold mb-2 text-sm">Step 3: Generate Lookup Keys</h4>
                             <ScrollArea className="h-24 border rounded-md p-2">
                                {keys.length > 0 ? (
                                    <ul className="list-disc list-inside">
                                        {keys.map(key => <li key={key} className="font-mono text-xs">{key}</li>)}
                                    </ul>
                                ) : (
                                    <p className="text-sm text-muted-foreground">No keys generated.</p>
                                )}
                            </ScrollArea>
                        </div>
                    </div>
                     <div>
                        <h4 className="font-semibold mb-2 text-sm">Step 4: Full Cached AC Room Stock</h4>
                        <ScrollArea className="h-80 border rounded-md">
                            <Table>
                                <TableHeader>
                                     <TableRow>
                                        <TableHead className="text-xs">Key</TableHead>
                                        <TableHead className="text-xs">Design</TableHead>
                                        <TableHead className="text-xs">Size</TableHead>
                                        <TableHead className="text-xs">Qty</TableHead>
                                        <TableHead className="text-xs">Blk</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {Object.entries(fullStock).map(([key, item]) => (
                                        <TableRow key={key}>
                                            <TableCell className="font-mono text-xs truncate max-w-[100px]">{item.key}</TableCell>
                                            <TableCell className="text-xs truncate max-w-[100px]">{item.designName}</TableCell>
                                            <TableCell className="text-xs">{item.size}</TableCell>
                                            <TableCell className="text-xs">{item.quantity || 0}</TableCell>
                                            <TableCell className="text-xs">{item.blocked || 0}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </ScrollArea>
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={onContinue}>Continue to Select Stock</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

interface DebugModalProps {
  isOpen: boolean;
  onClose: () => void;
  debugInfo: { designName: string; quantities: Record<string, number> } | null;
}

function DebugModal({ isOpen, onClose, debugInfo }: DebugModalProps) {
  if (!isOpen || !debugInfo) return null;
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Debugging Information</DialogTitle>
          <DialogDescription>
            This is the data received from the paper selection modal.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4 space-y-2">
          <p><span className="font-semibold">Design Name:</span> {debugInfo.designName}</p>
          <p className="font-semibold">Quantities:</p>
          <pre className="bg-muted p-2 rounded-md text-xs">
            {JSON.stringify(debugInfo.quantities, null, 2)}
          </pre>
        </div>
        <DialogFooter>
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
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
    
    const [isKeysModalOpen, setIsKeysModalOpen] = React.useState(false);
    const [keysForDisplay, setKeysForDisplay] = React.useState<string[]>([]);
    const [usableSizesForDisplay, setUsableSizesForDisplay] = React.useState<string[]>([]);
    const [modalInfo, setModalInfo] = React.useState({ design: '', paperSize: '' });
    
    // Debugging state
    const [isDebugModalOpen, setIsDebugModalOpen] = React.useState(false);
    const [debugInfo, setDebugInfo] = React.useState<{ designName: string; quantities: Record<string, number> } | null>(null);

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
            // Use the original, unsanitized design name from the state as the key
            setSelectedPaper(prev => ({ ...prev, [currentDesignForModal]: quantities }));
            
            const newSelectedQty = Object.values(quantities).reduce((a,b) => a+b, 0);
            
            setDesignRequirements(prev => prev.map(req => 
                req.designName === currentDesignForModal ? { ...req, selectedQty: newSelectedQty } : req
            ));
        }

        // --- For Debugging ---
        setDebugInfo({ designName, quantities });
        setIsDebugModalOpen(true);
        // --- End Debugging ---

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

        const generatedKeys = usableSizes.map(size => createStockKey(requirement.designName, size));
        const generatedKeysSet = new Set(generatedKeys);
        
        const stockForDesign = Object.values(acRoomPaperStock).filter(s => 
            s.designName === requirement.designName && generatedKeysSet.has(s.key)
        );

        setDesignRequirements(prev => prev.map(r => r.designName === requirement.designName ? {...r, availableStock: stockForDesign} : r));
        
        setModalInfo({ design: requirement.designName, paperSize: item.size });
        setKeysForDisplay(generatedKeys);
        setUsableSizesForDisplay(usableSizes);
        setIsKeysModalOpen(true);
        setCurrentDesignForModal(requirement.designName);
    };

    const handleContinueFromKeysModal = () => {
        setIsKeysModalOpen(false);
        if (currentDesignForModal) {
            setIsPaperModalOpen(true);
        }
    }
    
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
        <GeneratedKeysModal 
            isOpen={isKeysModalOpen}
            onClose={() => setIsKeysModalOpen(false)}
            onContinue={handleContinueFromKeysModal}
            design={modalInfo.design}
            paperSize={modalInfo.paperSize}
            usableSizes={usableSizesForDisplay}
            keys={keysForDisplay}
            fullStock={acRoomPaperStock}
        />
        {isPaperModalOpen && currentDesignForModal && (
            <PaperSelectionModal
                isOpen={isPaperModalOpen}
                onClose={() => setIsPaperModalOpen(false)}
                requirement={designRequirements.find(r => r.designName === currentDesignForModal)!}
                onConfirm={handlePaperSelectionConfirm}
                initialSelections={selectedPaper[currentDesignForModal] || {}}
            />
        )}

        <ShiftSelectionModal 
            isOpen={isShiftModalOpen}
            onClose={() => setIsShiftModalOpen(false)}
            onConfirm={handleShiftSelectionConfirm}
        />

        <DebugModal 
            isOpen={isDebugModalOpen} 
            onClose={() => setIsDebugModalOpen(false)} 
            debugInfo={debugInfo} 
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
                                        Required: {req.requiredQty}, Selected: {req.selectedQty}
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
