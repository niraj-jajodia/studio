
"use client";

import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OrderItem } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ItemSelectionCardProps {
    item: OrderItem;
    onQuantityChange: (itemId: string, quantity: number | undefined) => void;
}

export function ItemSelectionCard({ item, onQuantityChange }: ItemSelectionCardProps) {
    const [isSelected, setIsSelected] = React.useState(false);
    const [quantity, setQuantity] = React.useState<number | undefined>(undefined);

    const shouldShowSide2 = item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design);

    const handleSelect = () => {
        setIsSelected(!isSelected);
        if (isSelected) {
            // If deselecting, clear quantity
            setQuantity(undefined);
            onQuantityChange(item.id, undefined);
        } else {
            // If selecting, set quantity to full order quantity by default
            setQuantity(item.quantity)
            onQuantityChange(item.id, item.quantity);
        }
    };
    
    const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value === '' ? undefined : Number(e.target.value);
        setQuantity(value);
        onQuantityChange(item.id, value);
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
                         <p className="text-xs font-bold text-primary">Order Qty: {item.quantity} pcs</p>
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
                    <div className="grid gap-2">
                        <Label htmlFor={`quantity-${item.id}`} className="text-xs">Production Quantity (pcs)</Label>
                        <Input
                            id={`quantity-${item.id}`}
                            type="number"
                            placeholder="Enter quantity"
                            value={quantity ?? ''}
                            onChange={handleQuantityChange}
                            max={item.quantity}
                        />
                         {quantity !== undefined && quantity > item.quantity && (
                            <p className="text-xs text-destructive">Production quantity cannot exceed order quantity.</p>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
