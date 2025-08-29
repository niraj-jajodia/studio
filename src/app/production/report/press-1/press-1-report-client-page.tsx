
"use client";

import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, FileText } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import { Press1PlanEntry, ProductionReportEntry } from "@/lib/types";
import { getPress1PlanEntries, getProductionReportsForMachine } from "@/data/production-plan-data";
import { ProductionReportCard } from "@/components/production/report/production-report-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import jsPDF from "jspdf";
import 'jspdf-autotable';
import { letterheadDataUri } from "@/lib/letterhead";


interface ExtendedPress1PlanEntry extends Press1PlanEntry {
    report?: ProductionReportEntry;
}

export function Press1ReportClientPage() {
    const { toast } = useToast();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { setIsNavigating } = useAuth();
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [plannedItems, setPlannedItems] = React.useState<ExtendedPress1PlanEntry[]>([]);
    const [loading, setLoading] = React.useState(true);

    const fetchPlanAndReports = React.useCallback(async () => {
        if (!dateParam) {
            toast({ title: "Error", description: "Date not specified.", variant: "destructive" });
            router.push("/production/report");
            return;
        }
        setLoading(true);
        try {
            const [entries, reports] = await Promise.all([
                getPress1PlanEntries(dateParam),
                getProductionReportsForMachine(dateParam, 'press1'),
            ]);
            
            const reportMap = reports.reduce((acc, report) => {
                acc[report.planId] = report;
                return acc;
            }, {} as Record<string, ProductionReportEntry>);

            const combinedItems = entries.map(entry => ({
                ...entry,
                report: reportMap[entry.id]
            }));

            setPlannedItems(combinedItems);
        } catch (error) {
             toast({ title: "Error", description: "Could not load Press 1 plan for this date.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [dateParam, toast, router]);
    
    React.useEffect(() => {
        fetchPlanAndReports();
    }, [fetchPlanAndReports]);
    
     const dayShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Day'), [plannedItems]);
    const nightShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Night'), [plannedItems]);

    const handleGeneratePdf = (shift: 'Day' | 'Night', items: ExtendedPress1PlanEntry[]) => {
        const doc = new jsPDF();

        // Letterhead
        doc.addImage(letterheadDataUri, 'PNG', 0, 0, 210, 297);

        // Title
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.text("Press 1 Production Report", 105, 60, { align: 'center' });

        // Date and Shift
        doc.setFontSize(12);
        doc.setFont('helvetica', 'normal');
        doc.text(`Date: ${format(selectedDate, 'PPP')}`, 14, 70);
        doc.text(`Shift: ${shift}`, 210 - 14, 70, { align: 'right' });


        const tableColumn = ["Customer", "Order Date", "Item", "Produced Qty", "B-Grade Qty", "Notes"];
        const tableRows: any[] = [];
        let totalProduced = 0;
        let totalBGrade = 0;

        items.forEach(entry => {
            if (!entry.report) return;

            const itemDescription = [
                `${entry.item.boardType} ${entry.item.thickness}mm ${entry.item.size}ft`,
                entry.item.lamination,
                entry.item.laminateFinish,
                entry.item.side1Design,
                (entry.item.side2Design && !(entry.item.lamination === 'BSL' && entry.item.side1Design === entry.item.side2Design)) ? entry.item.side2Design : null
            ].filter(Boolean).join(' | ');
            
            const row = [
                entry.customerName,
                format(new Date(entry.item.orderId ? (entry.order?.createdAt || new Date()) : new Date()), 'dd-MM-yy'), // Fallback date
                itemDescription,
                entry.report.producedQty || 0,
                entry.report.bGradeQty || 0,
                entry.report.notes || ''
            ];
            tableRows.push(row);
            totalProduced += entry.report.producedQty || 0;
            totalBGrade += entry.report.bGradeQty || 0;
        });

        if (tableRows.length === 0) {
            toast({ title: "No Data", description: `No production reported for the ${shift} shift.`, variant: "destructive"});
            return;
        }

        (doc as any).autoTable({
            head: [tableColumn],
            body: tableRows,
            startY: 80,
            foot: [['Total', '', '', totalProduced.toLocaleString(), totalBGrade.toLocaleString(), '']],
            showFoot: 'lastPage',
            footStyles: { fontStyle: 'bold', fillColor: [230, 230, 230], textColor: 20 },
            headStyles: { fillColor: [48, 107, 172] },
             columnStyles: {
                0: { cellWidth: 30 },
                1: { cellWidth: 18 },
                2: { cellWidth: 'auto' },
                3: { cellWidth: 15, halign: 'right' },
                4: { cellWidth: 15, halign: 'right' },
                5: { cellWidth: 'auto' },
            },
        });

        doc.save(`Press1_Report_${format(selectedDate, 'yyyy-MM-dd')}_${shift}.pdf`);
    };

    
    const renderShiftContent = (items: ExtendedPress1PlanEntry[], shift: 'Day' | 'Night') => (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between">
                 <CardTitle className="text-base">{shift} Shift</CardTitle>
                 <Button variant="outline" size="sm" onClick={() => handleGeneratePdf(shift, items)}>
                     <FileText className="mr-2 h-4 w-4" />
                     Generate Report
                 </Button>
            </CardHeader>
            <CardContent>
                {items.length > 0 ? (
                    <div className="space-y-4">
                        {items.map(item => (
                            <ProductionReportCard key={item.id} item={item} machine="press1" date={selectedDate} />
                        ))}
                    </div>
                ) : (
                    <div className="text-center text-muted-foreground py-8">No items planned for this shift.</div>
                )}
            </CardContent>
        </Card>
    );
    
    if (loading) {
        return (
            <MainLayout>
                <div className="flex justify-center items-center h-full">
                    <Loader2 className="h-8 w-8 animate-spin" />
                </div>
            </MainLayout>
        );
    }
    
    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader 
                        title="Press 1 Production Report"
                        description={`Log production for ${format(selectedDate, 'PPP')}`}
                    />
                    <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                        <Link href={`/production/report?date=${dateParam}`}>
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Report Sections
                        </Link>
                    </Button>
                </div>
                
                 <Card>
                    <CardHeader>
                        <CardTitle>Planned Items</CardTitle>
                        <CardDescription>File reports for items planned on Press 1 for this date.</CardDescription>
                    </CardHeader>
                     <CardContent>
                        {loading ? (
                            <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        ) : plannedItems.length > 0 ? (
                            <Tabs defaultValue="day">
                               <TabsList className="grid w-full grid-cols-2">
                                   <TabsTrigger value="day">Day Shift</TabsTrigger>
                                   <TabsTrigger value="night">Night Shift</TabsTrigger>
                               </TabsList>
                               <TabsContent value="day" className="pt-4">
                                    {renderShiftContent(dayShiftItems, 'Day')}
                               </TabsContent>
                               <TabsContent value="night" className="pt-4">
                                    {renderShiftContent(nightShiftItems, 'Night')}
                               </TabsContent>
                           </Tabs>
                        ) : (
                           <div className="text-center text-muted-foreground p-8">No items planned for Press 1 on this date.</div>
                        )}
                   </CardContent>
                </Card>

            </div>
        </MainLayout>
    );
}
