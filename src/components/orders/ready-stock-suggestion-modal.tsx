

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
import { Order, OrderItem, ReadyBoardStockItem } from "@/lib/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { ArrowDown, Loader2 } from "lucide-react";
import { ScrollArea } from "../ui/scroll-area";
import { fulfillFromReadyStock, updateRawBoardStockItem } from "@/data/inventory-data";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "../ui/badge";

export type MatchType = 'exact' | 'similar';

export type SuggestedMatch = {
  order: Order;
  orderItem: OrderItem;
  readyStockItems: ReadyBoardStockItem[];
  orderItemIndex: number;
  type: MatchType;
};

interface ReadyStockSuggestionModalProps {
  isOpen: boolean;
  onClose: () => void;
  matches: SuggestedMatch[];
  onUpdateItem: (orderItemIndex: number, fulfilledQuantity: number, stockItem: ReadyBoardStockItem) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  onSplitItem: (originalItemIndex: number, originalItem: OrderItem, fulfilledQuantity: number) => void;
}

type GroupedMatch = {
    orderItem: OrderItem;
    orderItemIndex: number;
    order: Order;
    exactMatches: ReadyBoardStockItem[];
    similarMatches: ReadyBoardStockItem[];
}

export function ReadyStockSuggestionModal({ isOpen, onClose, matches, onUpdateItem, onSubmit, isSubmitting, onSplitItem }: ReadyStockSuggestionModalProps) {
  const { toast } = useToast();
  const [loadingItemId, setLoadingItemId] = React.useState<string | null>(null);

  const handleUpdate = async (groupedMatch: GroupedMatch, stockItemToUse: ReadyBoardStockItem) => {
    setLoadingItemId(stockItemToUse.id.replace(/\./g, '_'));
    try {
        const orderQty = groupedMatch.orderItem.remainingqty ?? groupedMatch.orderItem.quantity;
        const stockQty = stockItemToUse.readyQuantity;
        const fulfilledQuantity = Math.min(orderQty, stockQty);
        
        const orderForStock: Order = {
            ...groupedMatch.order,
            id: groupedMatch.order.id || 'new-order' // Use a placeholder if it's a new order
        }

        await fulfillFromReadyStock(orderForStock, groupedMatch.orderItem, stockItemToUse, { fulfilledQuantity });

        if (fulfilledQuantity < orderQty) {
            // Partial fulfillment: Split the item
            onSplitItem(groupedMatch.orderItemIndex, groupedMatch.orderItem, fulfilledQuantity);
            const remainingQty = orderQty - fulfilledQuantity;
            const key = `${groupedMatch.orderItem.boardType}-${String(groupedMatch.orderItem.thickness).replace('.','_')}-${groupedMatch.orderItem.size}`;
            await updateRawBoardStockItem(key, { totalOrder: remainingQty });
            
        } else {
            // Full fulfillment
            onUpdateItem(groupedMatch.orderItemIndex, fulfilledQuantity, stockItemToUse);
        }
        
        toast({ title: "Stock Allocated", description: `${fulfilledQuantity} pcs of ${groupedMatch.orderItem.boardType} allocated from ready stock.`});
    } catch(e) {
        console.error("Failed to allocate from ready stock", e);
        toast({ title: "Error", description: "Could not allocate stock. Please try again.", variant: "destructive" });
    } finally {
        setLoadingItemId(null);
    }
  };

  const handleSubmit = async () => {
    await onSubmit();
  }

  const groupedMatches = React.useMemo(() => {
    const map = new Map<string, GroupedMatch>();
    matches.forEach(match => {
        const key = match.orderItem.id || `new-${match.orderItemIndex}`;
        if (!map.has(key)) {
            map.set(key, {
                orderItem: match.orderItem,
                orderItemIndex: match.orderItemIndex,
                order: match.order,
                exactMatches: [],
                similarMatches: [],
            });
        }
        const existing = map.get(key)!;
        if (match.type === 'exact') {
            existing.exactMatches.push(...match.readyStockItems);
        } else {
            existing.similarMatches.push(...match.readyStockItems);
        }
    });
    return Array.from(map.values());
  }, [matches]);
  
  React.useEffect(() => {
    if (isOpen && groupedMatches.length === 0) {
        // We no longer automatically close. The user must explicitly submit or cancel.
    }
  }, [groupedMatches, isOpen, onClose]);


  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>Suggestion: Fulfill from Ready Stock</DialogTitle>
          <DialogDescription>
            The following items in your order may be available in your ready board stock. You can fulfill the order directly from this stock.
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[60vh] pr-4">
          <div className="space-y-6 py-4">
            {groupedMatches.length > 0 ? groupedMatches.map((groupedMatch) => (
              <div key={groupedMatch.orderItem.id || groupedMatch.orderItemIndex} className="space-y-4 p-4 border rounded-lg">
                <div>
                    <h4 className="font-semibold text-lg">Order Item</h4>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Board</TableHead>
                                <TableHead>Details</TableHead>
                                <TableHead className="text-right">Order Qty</TableHead>
                                <TableHead className="text-right">Remaining</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            <TableRow>
                                <TableCell>{groupedMatch.orderItem.boardType} {groupedMatch.orderItem.thickness}mm {groupedMatch.orderItem.size}ft</TableCell>
                                <TableCell>{groupedMatch.orderItem.lamination}, {groupedMatch.orderItem.side1Design}{groupedMatch.orderItem.side2Design && ` / ${groupedMatch.orderItem.side2Design}`}</TableCell>
                                <TableCell className="text-right font-bold">{groupedMatch.orderItem.quantity}</TableCell>
                                <TableCell className="text-right font-bold text-destructive">{groupedMatch.orderItem.remainingqty ?? groupedMatch.orderItem.quantity}</TableCell>
                            </TableRow>
                        </TableBody>
                    </Table>
                </div>
                
                <div className="flex justify-center">
                    <ArrowDown className="text-primary"/>
                </div>

                {groupedMatch.exactMatches.length > 0 && (
                    <div>
                        <h4 className="font-semibold mb-2 flex items-center gap-2">
                           Available in Ready Stock <Badge variant="default">Exact Match</Badge>
                        </h4>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Details</TableHead>
                                    <TableHead>Finish</TableHead>
                                    <TableHead>PVC</TableHead>
                                    <TableHead className="text-right">Ready Qty</TableHead>
                                    <TableHead className="w-[150px]"></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {groupedMatch.exactMatches.map(stockItem => (
                                    <TableRow key={stockItem.id}>
                                        <TableCell>{stockItem.lamination}, {stockItem.side1Design}{stockItem.side2Design && ` / ${stockItem.side2Design}`}</TableCell>
                                        <TableCell>{stockItem.laminateFinish || "N/A"}</TableCell>
                                        <TableCell>{stockItem.pvc || "N/A"}</TableCell>
                                        <TableCell className="text-right font-bold text-green-600">{stockItem.readyQuantity}</TableCell>
                                        <TableCell className="text-right">
                                            <Button size="sm" onClick={() => handleUpdate(groupedMatch, stockItem)} disabled={loadingItemId === stockItem.id}>
                                                {loadingItemId === stockItem.id && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                                                Fulfill With This
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                )}
                 {groupedMatch.similarMatches.length > 0 && (
                    <div>
                        <h4 className="font-semibold mb-2 flex items-center gap-2">
                            Similar Items in Ready Stock <Badge variant="secondary">Similar Match</Badge>
                        </h4>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Details</TableHead>
                                    <TableHead>Finish</TableHead>
                                    <TableHead>PVC</TableHead>
                                    <TableHead className="text-right">Ready Qty</TableHead>
                                    <TableHead className="w-[150px]"></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {groupedMatch.similarMatches.map(stockItem => (
                                    <TableRow key={stockItem.id}>
                                        <TableCell>{stockItem.lamination}, {stockItem.side1Design}{stockItem.side2Design && ` / ${stockItem.side2Design}`}</TableCell>
                                        <TableCell>{stockItem.laminateFinish || "N/A"}</TableCell>
                                        <TableCell>{stockItem.pvc || "N/A"}</TableCell>
                                        <TableCell className="text-right font-bold text-green-600">{stockItem.readyQuantity}</TableCell>
                                        <TableCell className="text-right">
                                            <Button size="sm" onClick={() => handleUpdate(groupedMatch, stockItem)} disabled={loadingItemId === stockItem.id}>
                                                {loadingItemId === stockItem.id && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                                                Fulfill With This
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                 )}
              </div>
            )) : (
                <div className="text-center text-muted-foreground p-8">
                    <p>No exact or similar items found in ready stock.</p>
                    <p>You can review the order details and submit from here.</p>
                </div>
            )}
          </div>
        </ScrollArea>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>Review Order</Button>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
             {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Submit Order
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
