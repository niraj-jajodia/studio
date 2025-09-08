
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
import type { Order, OrderItem } from "@/lib/types";
import { generateWhatsAppMessage } from "@/lib/utils";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { Copy } from "lucide-react";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "../ui/table";
import { Badge } from "../ui/badge";

interface OrderDetailsModalProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
}

export function OrderDetailsModal({ order, isOpen, onClose }: OrderDetailsModalProps) {
  const { toast } = useToast();
  if (!order) return null;

  const handleCopy = () => {
    const message = generateWhatsAppMessage(order, "Created");
    navigator.clipboard.writeText(message);
    toast({
      title: "Order Copied",
      description: "Order details copied to clipboard.",
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>Order Details #{order.id.substring(0,6)}...</DialogTitle>
          <DialogDescription>
            For {order.customerName} on {format(new Date(order.createdAt), "PPP")}
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto pr-4">
          <Table>
              <TableHeader>
                  <TableRow>
                      <TableHead>Item Details</TableHead>
                      <TableHead>Qty</TableHead>
                      <TableHead>Status</TableHead>
                  </TableRow>
              </TableHeader>
              <TableBody>
                  {order.items.map((item, index) => (
                      <TableRow key={item.id || index}>
                          <TableCell>
                              <div className="font-medium">{item.boardType} {item.thickness}mm {item.size}ft</div>
                              <div className="text-sm text-muted-foreground">
                                  {item.lamination} {item.laminateFinish && `- ${item.laminateFinish}`}
                              </div>
                                <div className="text-xs text-muted-foreground">
                                  {item.side1Design}{item.side2Design && ` / ${item.side2Design}`}
                              </div>
                          </TableCell>
                          <TableCell>{item.quantity}</TableCell>
                          <TableCell><Badge variant="secondary">{item.orderItemStatus || "N/A"}</Badge></TableCell>
                      </TableRow>
                  ))}
              </TableBody>
          </Table>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button onClick={handleCopy}>
            <Copy className="mr-2 h-4 w-4" />
            <span>Copy for WhatsApp</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
