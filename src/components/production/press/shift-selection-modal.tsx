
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { ProductionShift } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

interface ShiftSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (shift: ProductionShift) => void;
}

export function ShiftSelectionModal({ isOpen, onClose, onConfirm }: ShiftSelectionModalProps) {
    const [selectedShift, setSelectedShift] = React.useState<ProductionShift>('Day');
    const { toast } = useToast();

    const handleConfirm = () => {
        if(!selectedShift) {
            toast({ title: "No Shift Selected", description: "Please select a production shift.", variant: "destructive" });
            return;
        }
        onConfirm(selectedShift);
    }
  
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Select Production Shift</DialogTitle>
          <DialogDescription>
            Choose whether to add this item to the Day or Night shift plan.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4">
             <RadioGroup defaultValue="Day" onValueChange={(value: ProductionShift) => setSelectedShift(value)}>
                <div className="flex items-center space-x-2">
                    <RadioGroupItem value="Day" id="day-shift" />
                    <Label htmlFor="day-shift">Day Shift</Label>
                </div>
                <div className="flex items-center space-x-2">
                    <RadioGroupItem value="Night" id="night-shift" />
                    <Label htmlFor="night-shift">Night Shift</Label>
                </div>
            </RadioGroup>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleConfirm}>
            Add to Plan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
