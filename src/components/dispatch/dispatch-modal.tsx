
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
import { Loader2, Upload, PlusCircle, Trash2, AlertTriangle } from "lucide-react";
import type { Attachment, DispatchPlan } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { updateDispatchPlanAttachments, uploadDispatchFile } from "@/data/dispatch-data";
import { getYear, getMonth, format } from "date-fns";

interface DispatchModalProps {
  plan: DispatchPlan;
  isOpen: boolean;
  onClose: () => void;
  onPlanChange: () => void;
}

const getFinancialYear = () => {
    const now = new Date();
    const currentMonth = getMonth(now); // 0-11
    const currentYear = getYear(now);
    
    let startYear, endYear;
    
    if (currentMonth >= 3) { // April (month 3) to December
        startYear = currentYear;
        endYear = currentYear + 1;
    } else { // January to March
        startYear = currentYear - 1;
        endYear = currentYear;
    }
    
    const startYearShort = String(startYear).slice(-2);
    const endYearShort = String(endYear).slice(-2);
    
    return `${startYearShort}-${endYearShort}`;
};

function ErrorDetailModal({ error, onClose }: { error: string | null; onClose: () => void }) {
    if (!error) return null;
    return (
        <Dialog open={!!error} onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <AlertTriangle className="text-destructive" />
                        An Error Occurred During Dispatch
                    </DialogTitle>
                    <DialogDescription>
                        There was an issue updating the order status after dispatch. Please see the technical details below.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 my-4 bg-muted text-muted-foreground p-4 rounded-lg text-sm font-mono overflow-y-auto max-h-60">
                    {error}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}


export function DispatchModal({ plan, isOpen, onClose, onPlanChange }: DispatchModalProps) {
  const { toast } = useToast();
  const [loadingSlips, setLoadingSlips] = React.useState<File[]>([]);
  const [invoices, setInvoices] = React.useState<File[]>([]);
  const [invoiceNumbers, setInvoiceNumbers] = React.useState<string[]>([""]);
  const [totalFare, setTotalFare] = React.useState<number | string>("");
  const [advancePaid, setAdvancePaid] = React.useState<number | string>("");
  const [isUploading, setIsUploading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  
  const financialYear = getFinancialYear();
  const invoicePrefix = `JU/${financialYear}/`;


  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, setFiles: React.Dispatch<React.SetStateAction<File[]>>) => {
    if (e.target.files) {
      setFiles(Array.from(e.target.files));
    }
  };

  const handleInvoiceNumberChange = (index: number, value: string) => {
    const newInvoiceNumbers = [...invoiceNumbers];
    newInvoiceNumbers[index] = value;
    setInvoiceNumbers(newInvoiceNumbers);
  }
  
  const addInvoiceNumber = () => {
    setInvoiceNumbers(prev => [...prev, invoicePrefix]);
  }

  const removeInvoiceNumber = (index: number) => {
    if (invoiceNumbers.length <= 1) return;
    setInvoiceNumbers(prev => prev.filter((_, i) => i !== index));
  }

  const handleSubmit = async () => {
    const allInvoicesFilled = invoiceNumbers.every(num => num.trim() !== "" && num.trim() !== invoicePrefix.trim());
    if (!allInvoicesFilled) {
        toast({ title: "Missing Information", description: "Please enter all invoice numbers.", variant: "destructive" });
        return;
    }

    setIsUploading(true);
    setError(null);
    try {
        const slipUploadPromises: Promise<Attachment>[] = loadingSlips.map(file => uploadDispatchFile(plan, file, 'loadingSlip'));
        const invoiceUploadPromises: Promise<Attachment>[] = invoices.map(file => uploadDispatchFile(plan, file, 'invoice'));
        
        const uploadedSlips = await Promise.all(slipUploadPromises);
        const uploadedInvoices = await Promise.all(invoiceUploadPromises);

        const updates: { 
            invoiceNumbers: string[]; 
            loadingSlips?: Attachment[], 
            invoices?: Attachment[],
            totalFare?: number;
            advancePaid?: number;
        } = { invoiceNumbers };

        if(totalFare) updates.totalFare = Number(totalFare);
        if(advancePaid) updates.advancePaid = Number(advancePaid);

        if(uploadedSlips.length > 0) updates.loadingSlips = [...(plan.loadingSlips || []), ...uploadedSlips];
        if(uploadedInvoices.length > 0) updates.invoices = [...(plan.invoices || []), ...uploadedInvoices];

        const planWithFormattedDate = {
            ...plan,
            dispatchDate: format(new Date(plan.dispatchDate), 'yyyy-MM-dd'),
        };

        await updateDispatchPlanAttachments(planWithFormattedDate, updates);
      
        toast({ title: "Success", description: "Dispatch successful and documents uploaded." });
        onPlanChange(); // Refresh the card on the dashboard
        onClose(); // Close the modal
    } catch (error: any) {
        console.error("Failed to upload dispatch files", error);
        setError(error.message || "An unknown error occurred.");
    } finally {
        setIsUploading(false);
    }
  };
  
  // Reset state when the modal is closed
  React.useEffect(() => {
    if (!isOpen) {
        setLoadingSlips([]);
        setInvoices([]);
        setInvoiceNumbers([invoicePrefix]);
        setTotalFare("");
        setAdvancePaid("");
        setError(null);
    } else {
        const existingNumbers = plan.invoiceNumbers && plan.invoiceNumbers.length > 0 ? plan.invoiceNumbers : [invoicePrefix];
        setInvoiceNumbers(existingNumbers);
        setTotalFare(plan.totalFare || "");
        setAdvancePaid(plan.advancePaid || "");
    }
  }, [isOpen, plan, invoicePrefix]);

  return (
    <>
      <ErrorDetailModal error={error} onClose={() => setError(null)} />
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
                    <div className="flex items-center justify-between">
                        <Label htmlFor="invoiceNumber">Invoice Number(s) <span className="text-destructive">*</span></Label>
                        <Button variant="ghost" size="icon" onClick={addInvoiceNumber}>
                            <PlusCircle className="h-4 w-4" />
                        </Button>
                    </div>
                    <div className="space-y-2">
                        {invoiceNumbers.map((num, index) => (
                            <div key={index} className="flex items-center gap-2">
                                <Input
                                    value={num}
                                    onChange={(e) => handleInvoiceNumberChange(index, e.target.value)}
                                    placeholder="Enter the invoice number"
                                    disabled={isUploading}
                                />
                                {invoiceNumbers.length > 1 && (
                                    <Button variant="ghost" size="icon" onClick={() => removeInvoiceNumber(index)}>
                                        <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="totalFare">Total Fare (₹)</Label>
                        <Input
                            id="totalFare"
                            type="number"
                            placeholder="e.g. 5000"
                            value={totalFare}
                            onChange={(e) => setTotalFare(e.target.value)}
                            disabled={isUploading}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="advancePaid">Advance Paid (₹)</Label>
                        <Input
                            id="advancePaid"
                            type="number"
                            placeholder="e.g. 2000"
                            value={advancePaid}
                            onChange={(e) => setAdvancePaid(e.target.value)}
                            disabled={isUploading}
                        />
                    </div>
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
                {loadingSlips.length > 0 && (
                    <div className="text-xs text-muted-foreground mt-1">
                        Selected: {loadingSlips.map(f => f.name).join(', ')}
                    </div>
                )}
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
                {invoices.length > 0 && (
                    <div className="text-xs text-muted-foreground mt-1">
                        Selected: {invoices.map(f => f.name).join(', ')}
                    </div>
                )}
                {plan.invoices && plan.invoices.length > 0 && (
                    <div className="text-xs text-muted-foreground mt-1">
                        {plan.invoices.length} invoice(s) already uploaded.
                    </div>
                )}
            </div>
            </div>
            <DialogFooter>
            <Button variant="outline" onClick={onClose} disabled={isUploading}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={isUploading || invoiceNumbers.some(num => num.trim() === "" || num.trim() === invoicePrefix.trim())}>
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
    </>
  );
}
