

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
import type { Attachment, DispatchPlan } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { updateDispatchPlanAttachments, uploadDispatchFile } from "@/data/dispatch-data";

interface DispatchModalProps {
  plan: DispatchPlan;
  isOpen: boolean;
  onClose: () => void;
  onPlanChange: () => void;
}

export function DispatchModal({ plan, isOpen, onClose, onPlanChange }: DispatchModalProps) {
  const { toast } = useToast();
  const [loadingSlips, setLoadingSlips] = React.useState<File[]>([]);
  const [invoices, setInvoices] = React.useState<File[]>([]);
  const [invoiceNumber, setInvoiceNumber] = React.useState("");
  const [isUploading, setIsUploading] = React.useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, setFiles: React.Dispatch<React.SetStateAction<File[]>>) => {
    if (e.target.files) {
      setFiles(Array.from(e.target.files));
    }
  };

  const handleSubmit = async () => {
    if (!invoiceNumber) {
        toast({ title: "Missing Information", description: "Please enter an invoice number.", variant: "destructive" });
        return;
    }

    setIsUploading(true);
    try {
        const slipUploadPromises: Promise<Attachment>[] = loadingSlips.map(file => uploadDispatchFile(plan, file, 'loadingSlip'));
        const invoiceUploadPromises: Promise<Attachment>[] = invoices.map(file => uploadDispatchFile(plan, file, 'invoice'));
        
        const uploadedSlips = await Promise.all(slipUploadPromises);
        const uploadedInvoices = await Promise.all(invoiceUploadPromises);

        const updates: { invoiceNumber: string; loadingSlips?: Attachment[], invoices?: Attachment[] } = { invoiceNumber };
        if(uploadedSlips.length > 0) updates.loadingSlips = uploadedSlips;
        if(uploadedInvoices.length > 0) updates.invoices = uploadedInvoices;

        await updateDispatchPlanAttachments(plan, updates);
      
        toast({ title: "Success", description: "Dispatch documents uploaded." });
        onPlanChange(); // Refresh the card on the dashboard
        onClose(); // Close the modal
    } catch (error) {
        console.error("Failed to upload dispatch files", error);
        toast({ title: "Error", description: "Could not upload files.", variant: "destructive" });
    } finally {
        setIsUploading(false);
    }
  };
  
  // Reset state when the modal is closed
  React.useEffect(() => {
    if (!isOpen) {
        setLoadingSlips([]);
        setInvoices([]);
        setInvoiceNumber("");
    } else {
        setInvoiceNumber(plan.invoiceNumber || "");
    }
  }, [isOpen, plan]);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Dispatch: {plan.vehicleNumber}</DialogTitle>
          <DialogDescription>
            Upload loading slips and invoices for this dispatch.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
            <div className="grid gap-2">
                <Label htmlFor="invoiceNumber">Invoice Number <span className="text-destructive">*</span></Label>
                <Input
                    id="invoiceNumber"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="Enter the invoice number"
                    disabled={isUploading}
                />
            </div>
          <div className="grid gap-2">
            <Label htmlFor="loadingSlips">
              <div className="flex items-center gap-2">
                <Upload className="h-4 w-4" />
                <span>Loading Slips (PDF or Image)</span>
              </div>
            </Label>
            <Input
              id="loadingSlips"
              type="file"
              multiple
              accept=".pdf,image/*"
              onChange={(e) => handleFileChange(e, setLoadingSlips)}
              className="file:text-primary"
              disabled={isUploading}
            />
             {plan.loadingSlips && plan.loadingSlips.length > 0 && (
                <div className="text-xs text-muted-foreground mt-1">
                    {plan.loadingSlips.length} slip(s) already uploaded.
                </div>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="invoices">
               <div className="flex items-center gap-2">
                <Upload className="h-4 w-4" />
                <span>Invoices (PDF)</span>
              </div>
            </Label>
            <Input
              id="invoices"
              type="file"
              multiple
              accept=".pdf"
              onChange={(e) => handleFileChange(e, setInvoices)}
              className="file:text-primary"
              disabled={isUploading}
            />
             {plan.invoices && plan.invoices.length > 0 && (
                <div className="text-xs text-muted-foreground mt-1">
                    {plan.invoices.length} invoice(s) already uploaded.
                </div>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isUploading}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={isUploading || !invoiceNumber}>
            {isUploading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                <span>Uploading...</span>
              </>
            ) : (
              "Upload & Save"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
