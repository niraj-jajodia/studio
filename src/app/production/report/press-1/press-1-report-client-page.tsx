
"use client";

import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, FileText } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Press1PlanEntry, ProductionReportEntry } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { getPress1PlanEntries } from "@/data/production-plan-data";
import { getProductionReportsForMachine } from "@/data/production-reports-data";
import { useAuth } from "@/context/auth-context";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ProductionReportCard } from "@/components/production/report/production-report-card";
import jsPDF from "jspdf";
import 'jspdf-autotable';
import { letterheadDataUri } from "@/lib/letterhead";

interface ExtendedPress1PlanEntry extends Press1PlanEntry {
    report?: ProductionReportEntry;
}

export function Press1ReportClientPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { toast } = useAuth();
    const { setIsNavigating } = useAuth();
    
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [loading, setLoading] = React.useState(true);
    const [plannedItems, setPlannedItems] = React.useState<ExtendedPress1PlanEntry[]>([]);

    const fetchAllData = React.useCallback(async () => {
        if (!dateParam) {
            toast({ title: "Error", description: "Date not specified.", variant: "destructive" });
            router.push("/production/report");
            return;
        }
        setLoading(true);
        try {
            const [press1Data, reports] = await Promise.all([
                getPress1PlanEntries(dateParam),
                getProductionReportsForMachine(dateParam, 'press1')
            ]);
            
            const press1Items = Object.values(press1Data) as Press1PlanEntry[];
            const reportsMap = new Map(reports.map(r => [r.planId, r]));

            const extendedPress1Items: ExtendedPress1PlanEntry[] = press1Items.map(item => ({
                ...item,
                report: reportsMap.get(item.id)
            }));

            setPlannedItems(extendedPress1Items);
        } catch (error) {
            toast({ title: "Error", description: "Could not load production plan data.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [dateParam, toast, router]);

    React.useEffect(() => {
        fetchAllData();
    }, [fetchAllData]);

    const dayShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Day'), [plannedItems]);
    const nightShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Night'), [plannedItems]);

     const handleGeneratePdf = (shift: 'Day' | 'Night', shiftItems: ExtendedPress1PlanEntry[]) => {
        const doc = new jsPDF({ orientation: 'landscape', compress: true });
        
        doc.addImage(letterheadDataUri, 'PNG', 0, 0, 297, 210);

        doc.setFontSize(16);
        doc.setFont('helvetica', 'bold');
        doc.text("Press 1 Production Report", 148.5, 30, { align: 'center' });
        doc.setFontSize(12);
        doc.setFont('helvetica', 'normal');
        doc.text(`Date: ${format(selectedDate, 'PPP')} | Shift: ${shift}`, 148.5, 38, { align: 'center'});

        const tableColumn = ["Customer", "Order Date", "Item", "Produced", "B-Grade", "Notes"];
        const tableRows: any[][] = [];

        let totalProduced = 0;
        let totalBGrade = 0;

        shiftItems.forEach(entry => {
            const shouldShowSide2 = entry.item.side2Design && !(entry.item.lamination === 'BSL' && entry.item.side1Design === entry.item.side2Design);
            const itemDescription = [
                `${entry.item.boardType} ${entry.item.thickness}mm ${entry.item.size}ft`,
                `${entry.plannedLamination}`,
                `${entry.item.laminateFinish}`,
                `${entry.item.side1Design}${shouldShowSide2 ? ` / ${entry.item.side2Design}` : ''}`
            ].filter(Boolean).join(' | ');

            const produced = entry.report?.producedQty || 0;
            const bGrade = entry.report?.bGradeQty || 0;
            totalProduced += produced;
            totalBGrade += bGrade;
            
            const itemRow = [
                entry.customerName,
                format(new Date(entry.item.orderId ? entry.orderId : entry.createdAt), 'dd-MMM'),
                itemDescription,
                produced,
                bGrade,
                entry.report?.notes || '',
            ];
            tableRows.push(itemRow);
        });
        
         const footerRow = [
            { content: 'Total', colSpan: 3, styles: { halign: 'right', fontStyle: 'bold' } },
            { content: totalProduced.toLocaleString(), styles: { fontStyle: 'bold' } },
            { content: totalBGrade.toLocaleString(), styles: { fontStyle: 'bold' } },
            ''
        ];
        tableRows.push(footerRow as any);

        (doc as any).autoTable({
            head: [tableColumn],
            body: tableRows,
            startY: 50,
            headStyles: { fillColor: [48, 107, 172] },
            columnStyles: {
                0: { cellWidth: 35 },
                1: { cellWidth: 20 },
                2: { cellWidth: 'auto' },
                3: { cellWidth: 20, halign: 'right' },
                4: { cellWidth: 20, halign: 'right' },
                5: { cellWidth: 40 },
            },
        });
        
        doc.save(`Press1_Report_${dateParam}_${shift}.pdf`);
    };

    const renderShiftContent = (items: ExtendedPress1PlanEntry[], shift: 'Day' | 'Night') => (
        <CardContent>
            <div className="flex justify-end mb-4">
                <Button onClick={() => handleGeneratePdf(shift, items)} disabled={items.length === 0}>
                    <FileText className="mr-2 h-4 w-4"/>
                    Generate PDF
                </Button>
            </div>
            {items.length === 0 ? (
                <div className="text-center text-muted-foreground py-8">No items planned for this shift.</div>
            ) : (
                <div className="space-y-4">
                    {items.map(item => (
                        <ProductionReportCard key={item.id} item={item} machine="press1" date={selectedDate} />
                    ))}
                </div>
            )}
        </CardContent>
    );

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
                        <CardDescription>File reports for items planned for Press 1 on this date.</CardDescription>
                    </CardHeader>
                    {loading ? (
                        <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                    ) : (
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
                    )}
                </Card>
            </div>
        </MainLayout>
    );
}