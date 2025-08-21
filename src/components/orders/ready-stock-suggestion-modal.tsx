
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
import { fulfillFromReadyStock } from "@/data/inventory-data";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "../ui/badge";

export type MatchType = 'exact' | 'similar';

export type SuggestedMatch = {
  order: Order;
  orderItem: OrderItem;
  readyStockItems: ReadyBoardStockItem[]; // Can be one for exact, multiple for similar
  orderItemIndex: number;
  type: MatchType;
};

interface ReadyStockSuggestionModalProps {
  isOpen: boolean;
  onClose: () => void;
  matches: SuggestedMatch[];
  onUpdateItem: (orderItemIndex: number, fulfilledQuantity: number, newSpecs?: Partial<OrderItem>) => void;
}

export function ReadyStockSuggestionModal({ isOpen, onClose, matches, onUpdateItem }: ReadyStockSuggestionModalProps) {
  const { toast } = useToast();
  const [loadingItemId, setLoadingItemId] = React.useState<string | null>(null);

  const handleUpdate = async (match: SuggestedMatch, stockItemToUse: ReadyBoardStockItem) => {
    setLoadingItemId(stockItemToUse.id);
    try {
        const orderQty = match.orderItem.remainingqty ?? match.orderItem.quantity;
        const stockQty = stockItemToUse.readyQuantity;
        const fulfilledQuantity = Math.min(orderQty, stockQty);

        await fulfillFromReadyStock({
            order: match.order,
            orderItem: match.orderItem,
            readyStockItem: stockItemToUse,
            fulfilledQuantity: fulfilledQuantity
        });

        let newSpecs: Partial<OrderItem> | undefined;
        if (match.type === 'similar') {
            newSpecs = {
                lamination: stockItemToUse.lamination,
                laminateFinish: stockItemToUse.laminateFinish,
                pvc: stockItemToUse.pvc,
                side1Design: stockItemToUse.side1Design,
                side2Design: stockItemToUse.side2Design,
            };
        }

        onUpdateItem(match.orderItemIndex, fulfilledQuantity, newSpecs);
        
        toast({ title: "Stock Allocated", description: `${fulfilledQuantity} pcs of ${match.orderItem.boardType} allocated from ready stock.`});
    } catch(e) {
        console.error("Failed to allocate from ready stock", e);
        toast({ title: "Error", description: "Could not allocate stock. Please try again.", variant: "destructive" });
    } finally {
        setLoadingItemId(null);
    }
  };
  
  // Close the modal if there are no more matches left to show.
  React.useEffect(() => {
    if (isOpen && matches.length === 0) {
        onClose();
    }
  }, [matches, isOpen, onClose]);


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
            {matches.map((match, index) => {
                const stockItem = match.readyStockItems[0]; // For exact match
                return (
              <div key={index} className="space-y-4 p-4 border rounded-lg">
                <div className="flex items-center justify-between">
                    <h4 className="font-semibold">Order Item</h4>
                    <Badge variant={match.type === 'exact' ? 'default' : 'secondary'}>
                        {match.type === 'exact' ? 'Exact Match Found' : 'Similar Items Found'}
                    </Badge>
                </div>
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
                        <TableCell>{match.orderItem.boardType} {match.orderItem.thickness}mm {match.orderItem.size}ft</TableCell>
                        <TableCell>{match.orderItem.lamination}, {match.orderItem.side1Design}{match.orderItem.side2Design && ` / ${match.orderItem.side2Design}`}</TableCell>
                        <TableCell className="text-right font-bold">{match.orderItem.quantity}</TableCell>
                        <TableCell className="text-right font-bold text-destructive">{match.orderItem.remainingqty ?? match.orderItem.quantity}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                
                <div className="flex justify-center">
                    <ArrowDown className="text-primary"/>
                </div>

                <div>
                  <h4 className="font-semibold mb-2">Available in Ready Stock</h4>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Board</TableHead>
                        <TableHead>Details</TableHead>
                        <TableHead>Finish</TableHead>
                        <TableHead>PVC</TableHead>
                        <TableHead className="text-right">Ready Qty</TableHead>
                        <TableHead className="w-[150px]"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {match.readyStockItems.map(stockItem => (
                        <TableRow key={stockItem.id}>
                          <TableCell>{stockItem.boardType} {stockItem.thickness}mm {stockItem.size}ft</TableCell>
                          <TableCell>{stockItem.lamination}, {stockItem.side1Design}{stockItem.side2Design && ` / ${stockItem.side2Design}`}</TableCell>
                          <TableCell>{stockItem.laminateFinish || "N/A"}</TableCell>
                          <TableCell>{stockItem.pvc || "N/A"}</TableCell>
                          <TableCell className="text-right font-bold text-green-600">{stockItem.readyQuantity}</TableCell>
                          <TableCell className="text-right">
                              <Button size="sm" onClick={() => handleUpdate(match, stockItem)} disabled={loadingItemId === stockItem.id}>
                                  {loadingItemId === stockItem.id && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                                  Fulfill With This
                              </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )})}
          </div>
        </ScrollArea>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close & Continue Order</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
