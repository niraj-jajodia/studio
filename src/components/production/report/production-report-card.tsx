
"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DryerPlanEntry, PackingPlanEntry, Press1PlanEntry, Press2PlanEntry, ProductionReportEntry } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { addProductionReportEntry, getProductionReportEntry } from "@/data/production-reports-data";
import { format } from "date-fns";

type ItemType = DryerPlanEntry | Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;
type MachineType = 'dryer' | 'press1' | 'press2' | 'packing';

interface ProductionReportCardProps {
    item: ItemType;
    machine: MachineType;
    date: Date;
}

export function ProductionReportCard({ item, machine, date }: ProductionReportCardProps) {
    const { toast } = useToast();
    const [isModalOpen, setIsModalOpen] = React.useState(false);
    const [producedQty, setProducedQty] = React.useState<number | string>("");
    const [bGradeQty, setBGradeQty] = React.useState<number | string>("");
    const [notes, setNotes] = React.useState("");
    const [isLoading, setIsLoading] = React.useState(false);
    const [existingReport, setExistingReport] = React.useState<ProductionReportEntry | null>(null);

    const dateString = format(date, 'yyyy-MM-dd');
    
    React.useEffect(() => {
        const fetchReport = async () => {
            const report = await getProductionReportEntry(dateString, machine, item.id);
            if(report) {
                setExistingReport(report);
                setProducedQty(report.producedQty);
                setBGradeQty(report.bGradeQty || "");
                setNotes(report.notes || "");
            }
        }
        fetchReport();
    }, [dateString, machine, item.id]);


    const handleSubmit = async () => {
        const numericProduced = Number(producedQty);
        const numericBGrade = Number(bGradeQty) || 0;

        if (isNaN(numericProduced) || numericProduced <= 0) {
            toast({ title: "Invalid Quantity", description: "Please enter a valid production quantity.", variant: "destructive"});
            return;
        }

        setIsLoading(true);
        try {
            const reportEntry: Omit<ProductionReportEntry, 'id'> = {
                planId: item.id,
                producedQty: numericProduced,
                bGradeQty: numericBGrade,
                notes: notes,
            };

            await addProductionReportEntry(dateString, machine, item.id, reportEntry);
            toast({ title: "Success", description: "Production report has been saved." });
            setIsModalOpen(false);
        } catch (error) {
            toast({ title: "Error", description: "Could not save production report.", variant: "destructive" });
        } finally {
            setIsLoading(false);
        }
    }
    
    const getTitle = () => {
        if ('design' in item) return `${item.design} - ${item.paperSize}`;
        if ('item' in item) return `${item.item.boardType} - ${item.item.thickness}mm - ${item.item.size}ft`;
        return 'Unknown Item';
    }

    const getDetails = () => {
        if ('item' in item) {
            const shouldShowSide2 = item.item.side2Design && !(item.item.lamination === 'BSL' && item.item.side1Design === item.item.side2Design);
            return `${item.item.lamination} - ${item.item.side1Design}${shouldShowSide2 ? ` / ${item.item.side2Design}` : ''}`;
        }
        return `Width: ${item.width}ft`;
    }
    
    const plannedQty = 'plannedQuantity' in item ? item.plannedQuantity : item.quantity;
    const isCompleted = existingReport && existingReport.producedQty >= plannedQty;

    return (
        <>
            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Add Production Report</DialogTitle>
                        <DialogDescription>{getTitle()}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="produced-qty">Production Quantity (pcs)</Label>
                                <Input id="produced-qty" type="number" value={producedQty} onChange={(e) => setProducedQty(e.target.value)} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="b-grade-qty">B-Grade Quantity (pcs)</Label>
                                <Input id="b-grade-qty" type="number" value={bGradeQty} onChange={(e) => setBGradeQty(e.target.value)} />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="notes">Notes</Label>
                            <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                        <Button onClick={handleSubmit} disabled={isLoading}>
                            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Save Report
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base">{getTitle()}</CardTitle>
                    <CardDescription>{getDetails()}</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex justify-between items-center">
                        <Badge variant={isCompleted ? 'default' : 'secondary'}>
                            Planned: {plannedQty} pcs
                        </Badge>
                        <Badge variant="outline">
                            Produced: {existingReport?.producedQty || 0} pcs
                        </Badge>
                        <Badge variant="outline" className="text-destructive">
                            B-Grade: {existingReport?.bGradeQty || 0} pcs
                        </Badge>
                    </div>
                </CardContent>
                <CardFooter className="flex justify-end">
                    <Button onClick={() => setIsModalOpen(true)}>
                        {existingReport ? "Edit Production" : "Add Production"}
                    </Button>
                </CardFooter>
            </Card>
        </>
    );
}
