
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
import { Order, Press2PlanEntry, ProductConfig, OrderItem, ProductionShift, ProductionReportEntry } from "@/lib/types";
import { getOrdersFirebase, getProductConfig, updateOrderFirebase, getOrderByIdFirebase } from "@/data/firebase-data";
import { getProductionReportsForMachine, getProductionReports } from "@/data/production-reports-data";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { ItemSelectionCard } from "@/components/production/press/item-selection-card";
import { addPress2PlanEntry, getPress2PlanEntries, deletePress2PlanEntry, getPress1PlanEntries, updatePress2PlanEntry, getPackingPlanEntries } from "@/data/production-plan-data";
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
import autoTable from "jspdf-autotable";
import { ProductionReportCard } from "@/components/production/report/production-report-card";


interface ExtendedPress2PlanEntry extends Press2PlanEntry {
    report?: ProductionReportEntry;
}


function ErrorDetailModal({ error, onClose }: { error: string | null, onClose: () => void }) {
    if (!error) return null;
    return (
        <AlertDialog open={!!error} onOpenChange={(open) => !open && onClose()}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <AlertTriangle className="text-destructive" />
                        An Error Occurred
                    </DialogTitle>
                    <DialogDescription>
                        The following error was encountered during the operation. This might be due to incomplete data or a problem connecting to the database.
                        If a report was created before inventory mapping was implemented, it may need to be deleted and recreated.
                    </DialogDescription>
                </AlertDialogHeader>
                <div className="py-4 my-4 bg-muted text-muted-foreground p-4 rounded-lg text-sm font-mono overflow-y-auto max-h-60">
                    <p className="font-bold text-foreground">Error Details:</p>
                    <p>{error}</p>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Close</Button>
                </DialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}

export function Press2ReportClientPage() {
    const { toast } = useToast();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { setIsNavigating } = useAuth();
    
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [plannedItems, setPlannedItems] = React.useState<ExtendedPress2PlanEntry[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [error, setError] = React.useState<string | null>(null);
    const [isFrozen, setIsFrozen] = React.useState(false);

    const fetchAllData = React.useCallback(async () => {
        if (!dateParam) {
            toast({ title: "Error", description: "Date not specified.", variant: "destructive" });
            router.push("/production/report");
            return;
        }
        setLoading(true);
        try {
            const [press2Data, reports, allReports] = await Promise.all([
                getPress2PlanEntries(dateParam),
                getProductionReportsForMachine(dateParam, 'press2'),
                getProductionReports(),
            ]);
            
            setIsFrozen(!!allReports[dateParam]?.isFrozen);
            
            const press2Items = Object.values(press2Data) as Press2PlanEntry[];
            const reportsMap = new Map(reports.map(r => [r.planId, r]));

            const extendedPress2Items: ExtendedPress2PlanEntry[] = press2Items.map(item => ({
                ...item,
                report: reportsMap.get(item.id)
            }));

            setPlannedItems(extendedPress2Items);
        } catch (error: any) {
             console.error("Failed to load production plan data", error);
             setError(error.message || "An unknown error occurred while loading data.");
        } finally {
            setLoading(false);
        }
    }, [dateParam, toast, router]);
    
    React.useEffect(() => {
        fetchAllData();
    }, [fetchAllData]);

    const dayShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Day'), [plannedItems]);
    const nightShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Night'), [plannedItems]);
    
    const handleGeneratePdf = () => {
        const doc = new jsPDF({ orientation: "landscape" });
        
        const generateShiftPage = (shiftName: 'Day' | 'Night', items: ExtendedPress2PlanEntry[], isFirstPage: boolean) => {
            if (!isFirstPage) {
                doc.addPage();
            }

            doc.setFontSize(16);
            doc.text("Press 2 Production Report", 14, 15);
            doc.setFontSize(10);
            doc.text(`Date: ${format(selectedDate, 'PPP')} | Shift: ${shiftName}`, 14, 22);

            const tableColumn = ["Customer Name", "Order Date", "Item", "Produced Qty", "B-Grade Qty", "Notes"];
            const tableRows: any[] = [];
            
            let totalProduced = 0;
            let totalBGrade = 0;

            items.forEach(entry => {
                const report = entry.report;
                const producedQty = report?.producedQty || 0;
                const bGradeQty = report?.bGradeQty || 0;
                
                totalProduced += producedQty;
                totalBGrade += bGradeQty;

                 const designString = [
                    entry.item.side1Design,
                    (entry.item.side2Design && !(entry.item.lamination === 'BSL' && entry.item.side1Design === entry.item.side2Design)) ? entry.item.side2Design : null
                ].filter(Boolean).join(' / ');

                const itemDescription = [
                    `${entry.item.boardType} ${entry.item.thickness}mm ${entry.item.size}ft`,
                    `${entry.plannedLamination || entry.item.lamination}`,
                    designString,
                    entry.item.laminateFinish,
                ].filter(Boolean).join(' - ');


                tableRows.push([
                    entry.customerName,
                    format(new Date(entry.order?.createdAt || Date.now()), 'PP'),
                    itemDescription,
                    { content: producedQty.toLocaleString(), styles: { halign: 'right' } },
                    { content: bGradeQty.toLocaleString(), styles: { halign: 'right' } },
                    report?.notes || ''
                ]);
            });

            autoTable(doc, {
                head: [tableColumn],
                body: tableRows,
                startY: 30,
                foot: [['', '', 'Total', 
                    { content: totalProduced.toLocaleString(), styles: { halign: 'right' } },
                    { content: totalBGrade.toLocaleString(), styles: { halign: 'right' } },
                    ''
                ]],
                footStyles: { fontStyle: 'bold', fillColor: [230, 230, 230], textColor: 20 },
                columnStyles: {
                    2: { cellWidth: 100 }, // Item column
                },
                headStyles: { fillColor: [41, 128, 185] },
            });
        };
        
        if (dayShiftItems.length > 0) {
            generateShiftPage('Day', dayShiftItems, true);
        }
        if (nightShiftItems.length > 0) {
            generateShiftPage('Night', nightShiftItems, dayShiftItems.length === 0);
        }
        
        if(dayShiftItems.length === 0 && nightShiftItems.length === 0) {
            toast({title: "No Data", description: "There is no production data to generate a PDF for."});
            return;
        }

        doc.save(`Press2_Report_${dateParam}.pdf`);
    };

    const renderReportCards = (items: ExtendedPress2PlanEntry[]) => (
        <div className="space-y-4">
            {items.map(item => (
                <ProductionReportCard 
                    key={item.id} 
                    item={item} 
                    machine="press2" 
                    date={selectedDate} 
                    report={item.report}
                    isFrozen={isFrozen}
                />
            ))}
        </div>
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
             <ErrorDetailModal error={error} onClose={() => setError(null)} />
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader 
                        title="Press 2 Production Report"
                        description={`Log production for ${format(selectedDate, 'PPP')}`}
                    />
                    <div className="flex items-center gap-2">
                         <Button size="sm" variant="outline" onClick={handleGeneratePdf}>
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
                
                 <Card>
                    <CardHeader>
                        <CardTitle>Planned Items</CardTitle>
                        <CardDescription>File reports for items planned on Press 2 for this date.</CardDescription>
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
                                    {dayShiftItems.length > 0 ? (
                                        renderReportCards(dayShiftItems)
                                    ) : (
                                        <div className="text-center text-muted-foreground py-8">No items planned for Day Shift.</div>
                                    )}
                               </TabsContent>
                               <TabsContent value="night" className="pt-4">
                                    {nightShiftItems.length > 0 ? (
                                        renderReportCards(nightShiftItems)
                                    ) : (
                                        <div className="text-center text-muted-foreground py-8">No items planned for Night Shift.</div>
                                    )}
                               </TabsContent>
                           </Tabs>
                       ) : (
                           <div className="text-center text-muted-foreground p-8">No items planned for Press 2 on this date.</div>
                       )}
                   </CardContent>
                </Card>

            </div>
        </MainLayout>
    );
}
