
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
import type { Order } from "@/lib/types";
import { generateWhatsAppMessage } from "@/lib/utils";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { Copy } from "lucide-react";

interface OrderDetailsModalProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
}

export function OrderDetailsModal({ order, isOpen, onClose }: OrderDetailsModalProps) {
  const { toast } = useToast();
  if (!order) return null;

  // We use "Created" to get the standard new order format
  const orderDetailsText = generateWhatsAppMessage(order, "Created").replace(/\*/g, ''); // Remove markdown for display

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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Order for {order.customerName}</DialogTitle>
          <DialogDescription>
            Order placed on: {format(new Date(order.createdAt), "P, p")}
          </DialogDescription>
        </DialogHeader>
        <div className="py-4">
            <pre className="text-xs whitespace-pre-wrap font-sans bg-muted/50 p-4 rounded-md max-h-80 overflow-y-auto">
                {orderDetailsText}
            </pre>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button onClick={handleCopy}>
            <Copy />
            <span>Copy</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
