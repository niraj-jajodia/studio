
"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Pencil, Trash2, Weight, Copy } from "lucide-react";
import { OrderItem } from "@/lib/types";
import { Badge } from "../ui/badge";

interface OrderItemCardProps {
    item: OrderItem;
    index: number;
    onEdit: (index: number) => void;
    onDelete: (index: number) => void;
    onDuplicate: (index: number) => void;
}

export function OrderItemCard({ item, index, onEdit, onDelete, onDuplicate }: OrderItemCardProps) {
    const showsRemaining = item.remainingqty !== undefined && item.remainingqty < item.quantity;
    const isFulfilled = item.isFulfilledFromStock || item.orderItemStatus === 'Fulfilled from Ready Stock';

    const details = [
        item.lamination,
        item.laminateFinish,
        item.side1Design,
        (item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design)) ? item.side2Design : undefined,
        item.pvc,
    ].filter(Boolean).join(' | ');

    return (
        <Card id={`item-card-${index}`} className={isFulfilled ? "border-green-500" : ""}>
            <CardContent className="p-4 flex justify-between items-center">
                <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-sm">
                            {item.quantity} pcs
                            {showsRemaining && <span className="text-destructive font-bold"> ( {item.remainingqty} pcs remaining ) </span>}
                             x {item.boardType} {item.thickness}mm {item.size}ft
                        </p>
                        {item.orderItemStatus && <Badge variant={isFulfilled ? "default" : "secondary"}>{item.orderItemStatus}</Badge>}
                        {typeof item.weight === 'number' && item.weight > 0 && (
                             <Badge variant="outline">
                                <Weight className="mr-1 h-3 w-3" />
                                ~{item.weight.toFixed(2)} kgs
                            </Badge>
                        )}
                    </div>
                    {details && (
                         <p className="text-sm text-muted-foreground">
                            {details}
                        </p>
                    )}
                </div>
                <div className="flex gap-2">
                    <Button type="button" variant="outline" size="icon" onClick={() => onDuplicate(index)}>
                        <Copy className="h-4 w-4" />
                        <span className="sr-only">Duplicate Item</span>
                    </Button>
                    <Button type="button" variant="outline" size="icon" onClick={() => onEdit(index)}>
                        <Pencil className="h-4 w-4" />
                        <span className="sr-only">Edit Item</span>
                    </Button>
                    <Button type="button" variant="destructive" size="icon" onClick={() => onDelete(index)}>
                        <Trash2 className="h-4 w-4" />
                        <span className="sr-only">Delete Item</span>
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}
