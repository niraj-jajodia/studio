

"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Flame, PlusCircle, Trash2, Loader2, ArrowLeft, Pencil, FileText } from "lucide-react";
import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteDryerPlanEntry, getDryerPlanEntries } from "@/data/production-plan-data";
import { DryerPlanEntry, ProductionReportEntry } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { useAuth } from "@/context/auth-context";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { getProductionReportsForMachine, getProductionReports } from "@/data/production-reports-data";
import { cn } from "@/lib/utils";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { ProductionReportCard } from "@/components/production/report/production-report-card";

export function DryerReportClientPage() {
    const { toast } = useToast();
    const searchParams = useSearchParams();
    const { setIsNavigating } = useAuth();
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [dryerEntries, setDryerEntries] = React.useState<DryerPlanEntry[]>([]);
    const [reportedPlanIds, setReportedPlanIds] = React.useState<Set<string>>(new Set());
    const [loading, setLoading] = React.useState(true);
    const [isFrozen, setIsFrozen] = React.useState(false);

    const fetchDryerPlanAndReports = React.useCallback(async (date: string) => {
        setLoading(true);
        try {
            const [entries, reports, allReports] = await Promise.all([
                getDryerPlanEntries(date),
                getProductionReportsForMachine(date, 'dryer'),
                getProductionReports()
            ]);
            setDryerEntries(entries);
            setReportedPlanIds(new Set(reports.map(r => r.planId)));
            setIsFrozen(!!allReports[date]?.isFrozen);
        } catch (error) {
            toast({ title: "Error", description: "Could not load dryer plan.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        if (dateParam) {
            fetchDryerPlanAndReports(dateParam);
        }
    }, [dateParam, fetchDryerPlanAndReports]);
    
    const handleDeleteEntry = async (id: string) => {
        if (!dateParam) return;

        const entryToDelete = dryerEntries.find(p => p.id === id);
        if (!entryToDelete) {
             toast({ title: "Error", description: "Could not find the plan entry to delete.", variant: "destructive" });
            return;
        }

        try {
            await deleteDryerPlanEntry(dateParam, id);
            toast({ title: "Success", description: "Plan entry deleted." });
            fetchDryerPlanAndReports(dateParam); // Refresh the list
        } catch (error) {
            toast({ title: "Error", description: "Failed to delete entry.", variant: "destructive" });
        }
    };
    
    const handleGeneratePdf = () => {
        const doc = new jsPDF();
        
        doc.setFontSize(16);
        doc.text("Dryer Production Plan", 14, 15);
        doc.setFontSize(10);
        doc.text(`Date: ${format(selectedDate, 'PPP')}`, 14, 22);

        const tableColumn = ["Design Name", "Paper Size", "Quantity (pcs)"];
        const tableRows: any[][] = [];

        let totalQuantity = 0;
        dryerEntries.forEach(entry => {
            totalQuantity += entry.quantity;
            const row = [
                entry.design,
                entry.paperSize,
                { content: entry.quantity.toLocaleString(), styles: { halign: 'right' } }
            ];
            tableRows.push(row);
        });

        autoTable(doc, {
            head: [tableColumn],
            body: tableRows,
            startY: 30,
            foot: [['Total', '', { content: totalQuantity.toLocaleString(), styles: { halign: 'right' } }]],
            footStyles: { fontStyle: 'bold' },
            headStyles: { fillColor: [41, 128, 185] },
        });

        doc.save(`Dryer_Plan_${dateParam}.pdf`);
    };


  return (
    <MainLayout>
        <div className="flex items-center justify-between">
            <PageHeader
                title="Dryer Production Plan"
                description={`Planning for ${format(selectedDate, 'PPP')}`}
            />
            <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                <Link href="/production/plan">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Plan Selection
                </Link>
            </Button>
        </div>
      <div className="grid grid-cols-1 gap-4 mt-4">
        <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <div className="space-y-1">
                    <CardTitle className="text-sm font-medium flex items-center gap-2"><Flame className="h-4 w-4" />Dryer Schedule</CardTitle>
                    <CardDescription>Designs planned for the dryer on this date.</CardDescription>
                </div>
                <div className="flex gap-2">
                     <Button size="sm" variant="outline" onClick={handleGeneratePdf} disabled={dryerEntries.length === 0}>
                        <FileText className="mr-2 h-4 w-4" />
                        Generate PDF
                    </Button>
                    {!isFrozen && (
                    <Button asChild size="sm" onClick={() => setIsNavigating(true)}>
                        <Link href={`/production/plan/dryer/add?date=${dateParam}`}>
                            <PlusCircle className="mr-2 h-4 w-4" />
                            Add Design
                        </Link>
                    </Button>
                    )}
                </div>
            </CardHeader>
            <CardContent>
                {loading ? (
                    <div className="flex items-center justify-center p-8">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : dryerEntries.length > 0 ? (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Design Name</TableHead>
                                <TableHead>Paper Size</TableHead>
                                <TableHead className="text-right">Quantity (pcs)</TableHead>
                                {!isFrozen && <TableHead className="w-[100px] text-right">Actions</TableHead>}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {dryerEntries.map(entry => {
                                const hasReport = reportedPlanIds.has(entry.id);
                                return (
                                <TableRow key={entry.id}>
                                    <TableCell className="font-medium">{entry.design}</TableCell>
                                    <TableCell>{entry.paperSize}</TableCell>
                                    <TableCell className="text-right">{entry.quantity.toLocaleString()}</TableCell>
                                    {!isFrozen && (
                                    <TableCell className="text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            {!hasReport ? (
                                                <>
                                                    <Button asChild variant="ghost" size="icon">
                                                        <Link href={`/production/plan/dryer/${entry.id}/edit?date=${dateParam}`}>
                                                            <Pencil className="h-4 w-4" />
                                                        </Link>
                                                    </Button>
                                                    <Button variant="ghost" size="icon" onClick={() => handleDeleteEntry(entry.id)}>
                                                        <Trash2 className="h-4 w-4 text-destructive" />
                                                    </Button>
                                                </>
                                            ) : null}
                                        </div>
                                    </TableCell>
                                    )}
                                </TableRow>
                            )})}
                        </TableBody>
                    </Table>
                ) : (
                    <div className="flex flex-col items-center justify-center p-4 text-center text-sm text-muted-foreground border border-dashed rounded-lg min-h-[100px]">
                    <p>No designs added to the dryer plan for this date.</p>
                    {!isFrozen && (
                    <Link href={`/production/plan/dryer/add?date=${dateParam}`} className="text-primary hover:underline" onClick={() => setIsNavigating(true)}>
                        Click here to add a plan.
                    </Link>
                    )}
                </div>
                )}
            </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
