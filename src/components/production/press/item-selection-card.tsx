
"use client";

import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OrderItem, ProductVariable } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";


type SelectedItemValue = {
    quantity?: number;
    lamination?: string;
};
interface ItemSelectionCardProps {
    item: OrderItem;
    remainingQuantity: number;
    onValueChange: (itemId: string, values: SelectedItemValue) => void;
    laminationOptions: ProductVariable[];
}

export function ItemSelectionCard({ item, remainingQuantity, onValueChange, laminationOptions }: ItemSelectionCardProps) {
    const [isSelected, setIsSelected] = React.useState(false);
    const [quantity, setQuantity] = React.useState<number | undefined>(undefined);
    const [lamination, setLamination] = React.useState<string | undefined>(undefined);
    
    const availableLaminations = laminationOptions.filter(opt => opt.value !== "Plain");

    const shouldShowSide2 = item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design);

    const handleSelect = () => {
        const nextSelectedState = !isSelected;
        setIsSelected(nextSelectedState);

        if (nextSelectedState) {
            // If selecting, set defaults
            setQuantity(remainingQuantity)
            setLamination(item.lamination);
            onValueChange(item.id, { quantity: remainingQuantity, lamination: item.lamination });
        } else {
             // If deselecting, clear values
            setQuantity(undefined);
            setLamination(undefined);
            onValueChange(item.id, { quantity: undefined, lamination: undefined });
        }
    };
    
    const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value === '' ? undefined : Number(e.target.value);
        setQuantity(value);
        onValueChange(item.id, { quantity: value, lamination });
    }
    
    const handleLaminationChange = (value: string) => {
        setLamination(value);
        onValueChange(item.id, { lamination: value, quantity });
    }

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
                )}
            </CardContent>
        </Card>
    );
}

    
