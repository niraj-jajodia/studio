

"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Flame, Loader2, ArrowLeft, FileText } from "lucide-react";
import Link from "next/link";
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
    const [reports, setReports] = React.useState<Record<string, ProductionReportEntry>>({});
    const [loading, setLoading] = React.useState(true);
    const [isFrozen, setIsFrozen] = React.useState(false);

    const fetchDryerPlanAndReports = React.useCallback(async (date: string) => {
        setLoading(true);
        try {
            const [entries, fetchedReports, allReports] = await Promise.all([
                getDryerPlanEntries(date),
                getProductionReportsForMachine(date, 'dryer'),
                getProductionReports()
            ]);
            setDryerEntries(entries);
            const reportsMap = fetchedReports.reduce((acc, report) => {
                acc[report.planId] = report;
                return acc;
            }, {} as Record<string, ProductionReportEntry>);
            setReports(reportsMap);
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
        if (dryerEntries.length === 0) {
            toast({ title: "No data", description: "There is no production data to generate a report." });
            return;
        }

        const doc = new jsPDF({ orientation: "landscape" });
        
        doc.setFontSize(16);
        doc.text("Dryer Production Report", 14, 15);
        doc.setFontSize(10);
        doc.text(`Date: ${format(selectedDate, 'PPP')}`, 14, 22);

        const tableColumn = ["Design Name", "Paper Size", "Planned Qty", "Produced Qty", "Opening Wt (kg)", "Paper Used (kg)", "Paper Wastage (kg)", "Closing Wt (kg)", "Notes"];
        const tableRows: any[][] = [];
        
        let totalPlanned = 0;
        let totalProduced = 0;
        let totalPaperUsed = 0;
        let totalPaperWastage = 0;

        dryerEntries.forEach(entry => {
            const report = reports[entry.id];
            totalPlanned += entry.quantity || 0;
            totalProduced += report?.producedQty || 0;
            totalPaperUsed += report?.paperUsed || 0;
            totalPaperWastage += report?.paperWastage || 0;
            
            const row = [
                entry.design,
                entry.paperSize,
                { content: (entry.quantity || 0).toLocaleString(), styles: { halign: 'right' } },
                { content: (report?.producedQty || 0).toLocaleString(), styles: { halign: 'right' } },
                { content: (report?.openingWeight || 0).toFixed(2), styles: { halign: 'right' } },
                { content: (report?.paperUsed || 0).toFixed(2), styles: { halign: 'right' } },
                { content: (report?.paperWastage || 0).toFixed(2), styles: { halign: 'right' } },
                { content: (report?.closingWeight || 0).toFixed(2), styles: { halign: 'right' } },
                report?.notes || '',
            ];
            tableRows.push(row);
        });

        autoTable(doc, {
            head: [tableColumn],
            body: tableRows,
            startY: 30,
            headStyles: { fillColor: [41, 128, 185] },
            foot: [[
                'Total',
                '',
                { content: totalPlanned.toLocaleString(), styles: { halign: 'right' } },
                { content: totalProduced.toLocaleString(), styles: { halign: 'right' } },
                '',
                { content: totalPaperUsed.toFixed(2), styles: { halign: 'right' } },
                { content: totalPaperWastage.toFixed(2), styles: { halign: 'right' } },
                '',
                ''
            ]],
            footStyles: { fontStyle: 'bold', fillColor: [230, 230, 230], textColor: 20 },
        });

        doc.save(`Dryer_Report_${dateParam}.pdf`);
    };


  return (
    <MainLayout>
        <div className="flex items-center justify-between">
            <PageHeader
                title="Dryer Production Report"
                description={`Log production for ${format(selectedDate, 'PPP')}`}
            />
             <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={handleGeneratePdf} disabled={dryerEntries.length === 0}>
                    <FileText className="mr-2 h-4 w-4" />
                    Generate PDF
                </Button>
                <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                    <Link href={`/production/report?date=${dateParam}`}>
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to Report Sections
                    </Link>
                </Button>
            </div>
        </div>
      <div className="grid grid-cols-1 gap-4 mt-4">
        <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <div className="space-y-1">
                    <CardTitle className="text-sm font-medium flex items-center gap-2"><Flame className="h-4 w-4" />Planned Designs</CardTitle>
                    <CardDescription>Designs planned for the dryer on this date.</CardDescription>
                </div>
            </CardHeader>
            <CardContent>
                {loading ? (
                    <div className="flex items-center justify-center p-8">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : dryerEntries.length > 0 ? (
                    <div className="space-y-4">
                        {dryerEntries.map(entry => (
                           <ProductionReportCard 
                                key={entry.id} 
                                item={entry} 
                                machine="dryer" 
                                date={selectedDate}
                                report={reports[entry.id]}
                                isFrozen={isFrozen}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center p-4 text-center text-sm text-muted-foreground border border-dashed rounded-lg min-h-[100px]">
                    <p>No designs added to the dryer plan for this date.</p>
                    <Link href={`/production/plan/dryer?date=${dateParam}`} className="text-primary hover:underline" onClick={() => setIsNavigating(true)}>
                        Click here to add a plan.
                    </Link>
                </div>
                )}
            </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
