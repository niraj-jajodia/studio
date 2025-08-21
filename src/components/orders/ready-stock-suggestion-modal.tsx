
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
import { OrderItem, ReadyBoardStockItem } from "@/lib/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { ArrowDown } from "lucide-react";
import { ScrollArea } from "../ui/scroll-area";

export type SuggestedMatch = {
  orderItem: OrderItem;
  readyStockItem: ReadyBoardStockItem;
  orderItemIndex: number;
};

interface ReadyStockSuggestionModalProps {
  isOpen: boolean;
  onClose: () => void;
  matches: SuggestedMatch[];
  onUpdateItem: (orderItemIndex: number, readyStockItem: ReadyBoardStockItem) => void;
}

export function ReadyStockSuggestionModal({ isOpen, onClose, matches, onUpdateItem }: ReadyStockSuggestionModalProps) {

  const handleUpdate = (match: SuggestedMatch) => {
    onUpdateItem(match.orderItemIndex, match.readyStockItem);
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
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Suggestion: Fulfill from Ready Stock</DialogTitle>
          <DialogDescription>
            The following items in your order are similar to items already available in your ready board stock. You can update the order item to use the ready stock instead.
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[60vh] pr-4">
          <div className="space-y-6 py-4">
            {matches.map((match, index) => (
              <div key={index} className="space-y-4 p-4 border rounded-lg">
                <div>
                  <h4 className="font-semibold mb-2">Order Item</h4>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Board</TableHead>
                        <TableHead>Details</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell>{match.orderItem.boardType} {match.orderItem.thickness}mm {match.orderItem.size}ft</TableCell>
                        <TableCell>{match.orderItem.lamination}, {match.orderItem.side1Design}{match.orderItem.side2Design && ` / ${match.orderItem.side2Design}`}</TableCell>
                        <TableCell className="text-right">{match.orderItem.quantity}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>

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
                        <TableHead className="text-right">Ready Qty</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell>{match.readyStockItem.boardType} {match.readyStockItem.thickness}mm {match.readyStockItem.size}ft</TableCell>
                        <TableCell>{match.readyStockItem.lamination}, {match.readyStockItem.side1Design}{match.readyStockItem.side2Design && ` / ${match.readyStockItem.side2Design}`}</TableCell>
                        <TableCell className="text-right">{match.readyStockItem.readyQuantity}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
                 <div className="flex justify-end">
                    <Button onClick={() => handleUpdate(match)}>Update Order Item to Match Stock</Button>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close & Continue with Original Order</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
