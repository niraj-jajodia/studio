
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
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Loader2, Upload } from "lucide-react";
import type { Order } from "@/lib/types";

interface CompleteOrderModalProps {
  order: Order;
  isOpen: boolean;
  onClose: () => void;
  onComplete: (orderId: string, loadingSlip: File | null, invoice: File | null) => Promise<void>;
}

export function CompleteOrderModal({ order, isOpen, onClose, onComplete }: CompleteOrderModalProps) {
  const [loadingSlip, setLoadingSlip] = React.useState<File | null>(null);
  const [invoice, setInvoice] = React.useState<File | null>(null);
  const [isUploading, setIsUploading] = React.useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, setFile: React.Dispatch<React.SetStateAction<File | null>>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFile(e.target.files[0]);
    }
  };

  const handleSubmit = async () => {
    setIsUploading(true);
    await onComplete(order.id, loadingSlip, invoice);
    setIsUploading(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Complete Order: {order.customerName}</DialogTitle>
          <DialogDescription>
            This will mark the order as ready for dispatch. You can optionally upload the loading slip and invoice.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="loadingSlip">
              <div className="flex items-center gap-2">
                <Upload className="h-4 w-4" />
                <span>Loading Slip (PDF or Image)</span>
              </div>
            </Label>
            <Input
              id="loadingSlip"
              type="file"
              accept=".pdf,image/*"
              onChange={(e) => handleFileChange(e, setLoadingSlip)}
              className="file:text-primary"
              disabled={isUploading}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="invoice">
               <div className="flex items-center gap-2">
                <Upload className="h-4 w-4" />
                <span>Invoice Copy (PDF)</span>
              </div>
            </Label>
            <Input
              id="invoice"
              type="file"
              accept=".pdf"
              onChange={(e) => handleFileChange(e, setInvoice)}
              className="file:text-primary"
              disabled={isUploading}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isUploading}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={isUploading}>
            {isUploading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                <span>Uploading...</span>
              </>
            ) : (
              "Mark as Complete"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
