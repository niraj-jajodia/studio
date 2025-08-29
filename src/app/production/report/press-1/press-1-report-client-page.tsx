

"use client";

import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ChevronsUpDown, Check, Loader2, Trash2, Pencil, AlertTriangle, FileText } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Order, Press1PlanEntry, ProductConfig, OrderItem, ProductionShift, ProductionReportEntry } from "@/lib/types";
import { getOrdersFirebase, getProductConfig, updateOrderFirebase, getOrderByIdFirebase } from "@/data/firebase-data";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { ItemSelectionCard } from "@/components/production/press/item-selection-card";
import { addPress1PlanEntry, getPress1PlanEntries, deletePress1PlanEntry, getPress2PlanEntries, updatePress1PlanEntry, getPackingPlanEntries, getProductionReportsForMachine } from "@/data/production-plan-data";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/context/auth-context";
import { EditPressPlanEntryModal } from "@/components/production/press/edit-press-plan-entry-modal";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShiftSelectionModal } from "@/components/production/press/shift-selection-modal";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import jsPDF from "jspdf";
import 'jspdf-autotable';
import { letterheadDataUri } from "@/lib/letterhead";
import { ProductionReportCard } from "@/components/production/report/production-report-card";

interface ExtendedPress1PlanEntry extends Press1PlanEntry {
    report?: ProductionReportEntry;
}


function ErrorDetailModal({ error, onClose }: { error: string | null, onClose: () => void }) {
    if (!error) return null;
    return (
        <Dialog open={!!error} onOpenChange={onClose}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <AlertTriangle className="text-destructive" />
                        An Error Occurred
                    </DialogTitle>
                    <DialogDescription>
                        The following error was encountered during the operation.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 my-4 bg-muted text-muted-foreground p-4 rounded-lg text-sm overflow-y-auto max-h-60">
                    {error}
                </div>
                <DialogFooter>
                    <Button onClick={onClose}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export function Press1ReportClientPage() {
    const { toast } = useToast();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { setIsNavigating } = useAuth();
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [plannedItems, setPlannedItems] = React.useState<Press1PlanEntry[]>([]);
    const [loading, setLoading] = React.useState(true);
    
    React.useEffect(() => {
        if (!dateParam) {
            toast({ title: "Error", description: "Date not specified.", variant: "destructive" });
            router.push("/production/report");
            return;
        }

        const fetchPlan = async () => {
            setLoading(true);
            try {
                const entries = await getPress1PlanEntries(dateParam);
                setPlannedItems(entries);
            } catch (error) {
                 toast({ title: "Error", description: "Could not load Press 1 plan for this date.", variant: "destructive" });
            } finally {
                setLoading(false);
            }
        };
        fetchPlan();

    }, [dateParam, toast, router]);

    const handleGeneratePdf = (shift: 'Day' | 'Night', shiftItems: Press1PlanEntry[]) => {
        const doc = new jsPDF({ orientation: 'landscape', compress: true });
        
        // Add letterhead
        doc.addImage(letterheadDataUri, 'PNG', 0, 0, 297, 210);

        // Add title and date
        doc.setFontSize(16);
        doc.setFont('helvetica', 'bold');
        doc.text("Press 1 Production Report", 148.5, 30, { align: 'center' });
        doc.setFontSize(12);
        doc.setFont('helvetica', 'normal');
        doc.text(`Date: ${format(selectedDate, 'PPP')} | Shift: ${shift}`, 148.5, 38, { align: 'center'});

        // Table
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
    
    const dayShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Day'), [plannedItems]);
    const nightShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Night'), [plannedItems]);
    
    const renderReportCards = (items: Press1PlanEntry[], shift: 'Day' | 'Night') => (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <CardTitle>{shift} Shift</CardTitle>
                    <Button onClick={() => handleGeneratePdf(shift, items)} disabled={items.length === 0}>
                        <FileText className="mr-2 h-4 w-4"/>
                        Generate PDF
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="space-y-4">
                 {items.length === 0 ? (
                    <div className="text-center text-muted-foreground p-8">No items planned for the {shift} shift.</div>
                ) : items.map(item => (
                    <ProductionReportCard key={item.id} item={item} machine="press1" date={selectedDate} />
                ))}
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
                
                <Tabs defaultValue="day">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="day">Day Shift</TabsTrigger>
                        <TabsTrigger value="night">Night Shift</TabsTrigger>
                    </TabsList>
                    <TabsContent value="day" className="pt-4">
                        {renderReportCards(dayShiftItems, 'Day')}
                    </TabsContent>
                    <TabsContent value="night" className="pt-4">
                         {renderReportCards(nightShiftItems, 'Night')}
                    </TabsContent>
                </Tabs>
            </div>
        </MainLayout>
    );
}

