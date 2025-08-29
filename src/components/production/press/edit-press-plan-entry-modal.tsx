

"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Loader2 } from "lucide-react";
import { Press1PlanEntry, Press2PlanEntry, ProductVariable, ProductionShift } from "@/lib/types";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

const editPressPlanSchema = z.object({
    plannedQuantity: z.coerce.number().min(1, "Quantity must be at least 1."),
    plannedLamination: z.string().min(1, "Lamination type is required."),
    shift: z.enum(["Day", "Night"], { required_error: "Shift is required." }),
});

type FormValues = z.infer<typeof editPressPlanSchema>;

interface EditPressPlanEntryModalProps {
    entry: Press1PlanEntry | Press2PlanEntry | null;
    isOpen: boolean;
    onClose: () => void;
    onSave: (entry: Press1PlanEntry | Press2PlanEntry, updates: FormValues) => Promise<void>;
    laminationOptions: ProductVariable[];
    maxQuantity: number;
}

export function EditPressPlanEntryModal({ entry, isOpen, onClose, onSave, laminationOptions, maxQuantity }: EditPressPlanEntryModalProps) {
    const [isSaving, setIsSaving] = React.useState(false);
    
    const form = useForm<FormValues>({
        resolver: zodResolver(editPressPlanSchema),
    });

    React.useEffect(() => {
        if (entry) {
            form.reset({
                plannedQuantity: entry.plannedQuantity,
                plannedLamination: entry.plannedLamination,
                shift: entry.shift || 'Day',
            });
        }
    }, [entry, form]);
    
    const handleSubmit = async (data: FormValues) => {
        if (!entry) return;
        setIsSaving(true);
        await onSave(entry, data);
        setIsSaving(false);
    };

    if (!entry) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Edit Press Plan Entry</DialogTitle>
                    <DialogDescription>
                        Update the plan for {entry.item.boardType} ({entry.customerName}).
                    </DialogDescription>
                </DialogHeader>
                 <Form {...form}>
                    <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4 py-4">
                        <FormField
                            control={form.control}
                            name="plannedQuantity"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Production Quantity</FormLabel>
                                    <FormControl>
                                        <Input
                                            type="number"
                                            {...field}
                                            max={maxQuantity}
                                            onChange={(e) => field.onChange(Number(e.target.value))}
                                        />
                                    </FormControl>
                                    <p className="text-xs text-muted-foreground">Max possible: {maxQuantity} pcs</p>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                         <FormField
                            control={form.control}
                            name="plannedLamination"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Planned Lamination</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value}>
                                        <FormControl>
                                            <SelectTrigger><SelectValue placeholder="Select Lamination" /></SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {laminationOptions.map(opt => (
                                                <SelectItem key={opt.id} value={opt.value}>{opt.value}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                         <FormField
                            control={form.control}
                            name="shift"
                            render={({ field }) => (
                                <FormItem className="space-y-3">
                                    <FormLabel>Shift</FormLabel>
                                    <FormControl>
                                        <RadioGroup onValueChange={field.onChange} value={field.value} className="flex space-x-4">
                                            <FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="Day" /></FormControl><FormLabel className="font-normal">Day</FormLabel></FormItem>
                                            <FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="Night" /></FormControl><FormLabel className="font-normal">Night</FormLabel></FormItem>
                                        </RadioGroup>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                            <Button type="submit" disabled={isSaving}>
                                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Save Changes
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
