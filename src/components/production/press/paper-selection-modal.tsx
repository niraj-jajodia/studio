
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
import { Button } from "@/components/ui/button";
import { AcRoomPaperStockItem } from "@/lib/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type DesignRequirement = {
    designName: string;
    requiredQty: number;
    selectedQty: number;
    availableStock: AcRoomPaperStockItem[];
};

interface PaperSelectionModalProps {
    isOpen: boolean;
    onClose: () => void;
    requirement: DesignRequirement;
    onConfirm: (designName: string, newQuantities: Record<string, number>) => void;
    initialSelections: Record<string, number>;
}

export function PaperSelectionModal({ isOpen, onClose, requirement, onConfirm, initialSelections }: PaperSelectionModalProps) {
    const [selectedStocks, setSelectedStocks] = React.useState<Record<string, { selected: boolean; qty: number }>>({});

    React.useEffect(() => {
        const initialState: Record<string, { selected: boolean; qty: number }> = {};
        if (requirement?.availableStock) {
            requirement.availableStock.forEach(stock => {
                if (stock && stock.key) { // Safeguard against missing key
                    const safeKey = stock.key.replace(/[.$#[\]/]/g, '_');
                    initialState[safeKey] = {
                        selected: initialSelections[safeKey] !== undefined,
                        qty: initialSelections[safeKey] || 0
                    };
                }
            });
        }
        setSelectedStocks(initialState);
    }, [isOpen, requirement, initialSelections]);

    const totalSelected = React.useMemo(() => {
        return Object.values(selectedStocks).reduce((sum, stock) => sum + (stock.selected ? stock.qty : 0), 0);
    }, [selectedStocks]);

    const handleToggleSelect = (key: string) => {
        setSelectedStocks(prev => {
            const current = prev[key];
            const isNowSelected = !current.selected;
            let newQty = 0;

            if (isNowSelected) {
                const remainingRequired = requirement.requiredQty - totalSelected;
                const stockItem = requirement.availableStock.find(s => s.key && s.key.replace(/[.$#[\]/]/g, '_') === key);
                const availableInStock = (stockItem?.quantity || 0) - (stockItem?.blocked || 0);
                newQty = Math.min(remainingRequired, availableInStock);
            }

            return {
                ...prev,
                [key]: { selected: isNowSelected, qty: newQty }
            };
        });
    };
    
    const handleQuantityChange = (key: string, value: string) => {
        const qty = value === '' ? 0 : Number(value);
        const stockItem = requirement.availableStock.find(s => s.key && s.key.replace(/[.$#[\]/]/g, '_') === key);
        const maxQty = (stockItem?.quantity || 0) - (stockItem?.blocked || 0);
        
        if (qty > maxQty) {
            return;
        }

        setSelectedStocks(prev => ({
            ...prev,
            [key]: { ...prev[key], qty }
        }));
    };
    
    const isRequirementMet = totalSelected === requirement.requiredQty;

    const handleConfirm = () => {
        const confirmedQuantities: Record<string, number> = {};
        for(const key in selectedStocks) {
            if (selectedStocks[key].selected && selectedStocks[key].qty > 0) {
                confirmedQuantities[key] = selectedStocks[key].qty;
            }
        }
        onConfirm(requirement.designName.replace(/[.$#[\]/]/g, '_'), confirmedQuantities);
    }
    
    if (!isOpen || !requirement) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Select Paper for {requirement.designName}</DialogTitle>
                    <DialogDescription>
                        Specify how many pieces to use from the available stock.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                    <div className="p-2 rounded-md bg-muted text-center font-semibold">
                        Required: {requirement.requiredQty} pcs | Selected: {totalSelected} pcs
                    </div>
                    <div className="max-h-[50vh] overflow-y-auto">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-12"></TableHead>
                                <TableHead>Design Name</TableHead>
                                <TableHead>Size (ft)</TableHead>
                                <TableHead>Available Qty</TableHead>
                                <TableHead className="w-32">Use Qty</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {requirement.availableStock.map(stock => {
                                if (!stock || !stock.key) return null; // Safeguard against missing key
                                const safeKey = stock.key.replace(/[.$#[\]/]/g, '_');
                                const availableQty = (stock.quantity || 0) - (stock.blocked || 0);

                                const lastDashIndex = stock.key.lastIndexOf('-');
                                const designName = lastDashIndex !== -1 ? stock.key.substring(0, lastDashIndex) : stock.key;
                                const size = lastDashIndex !== -1 ? stock.key.substring(lastDashIndex + 1) : '';

                                return (
                                <TableRow key={stock.key}>
                                    <TableCell>
                                        <Checkbox 
                                            checked={selectedStocks[safeKey]?.selected}
                                            onCheckedChange={() => handleToggleSelect(safeKey)}
                                        />
                                    </TableCell>
                                    <TableCell className="font-medium text-sm">{designName.replace(/_/g, '.')}</TableCell>
                                    <TableCell>{size.replace(/x/g, '*')}</TableCell>
                                    <TableCell>{availableQty}</TableCell>
                                    <TableCell>
                                        <Input
                                            type="number"
                                            disabled={!selectedStocks[safeKey]?.selected}
                                            value={selectedStocks[safeKey]?.qty || ''}
                                            onChange={(e) => handleQuantityChange(safeKey, e.target.value)}
                                            max={availableQty}
                                        />
                                    </TableCell>
                                </TableRow>
                            )})}
                        </TableBody>
                    </Table>
                    </div>
                </div>
                 <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={handleConfirm} disabled={!isRequirementMet}>
                       Confirm Quantities
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
