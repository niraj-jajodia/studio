
"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, Trash2, Pencil, FileText } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { KettlePlanEntry, ProductionReportEntry } from "@/lib/types";
import { getKettlePlanEntries, addKettlePlanEntry, updateKettlePlanEntry, deleteKettlePlanEntry } from "@/data/production-plan-data";
import { getProductionReportsForMachine, getProductionReports } from "@/data/production-reports-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format, parseISO } from "date-fns";
import { useSearchParams } from "next/navigation";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ProductionReportCard } from "@/components/production/report/production-report-card";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";


const kettlePlanSchema = z.object({
  productionType: z.enum(["UF", "MF"], { required_error: "Production type is required." }),
  batchWeight: z.coerce.number().min(0.01, "Batch weight must be greater than zero."),
});

type KettlePlanFormValues = z.infer<typeof kettlePlanSchema>;

export default function KettleReportPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const searchParams = useSearchParams();
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [entries, setEntries] = React.useState<KettlePlanEntry[]>([]);
    const [reports, setReports] = React.useState<Record<string, ProductionReportEntry>>({});
    const [loading, setLoading] = React.useState(true);
    const [isFrozen, setIsFrozen] = React.useState(false);

    const form = useForm<KettlePlanFormValues>({
        resolver: zodResolver(kettlePlanSchema),
        defaultValues: { productionType: "UF", batchWeight: undefined },
    });
    
    const fetchKettlePlanAndReports = React.useCallback(async (date: string) => {
        setLoading(true);
        try {
            const [fetchedEntries, fetchedReports, allReports] = await Promise.all([
                getKettlePlanEntries(date),
                getProductionReportsForMachine(date, 'kettle'),
                getProductionReports()
            ]);
            setEntries(fetchedEntries);
            const reportsMap = fetchedReports.reduce((acc, report) => {
                acc[report.planId] = report;
                return acc;
            }, {} as Record<string, ProductionReportEntry>);
            setReports(reportsMap);
            setIsFrozen(!!allReports[date]?.isFrozen);

        } catch (error) {
            toast({ title: "Error", description: "Could not load kettle plan.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        if (dateParam) {
            fetchKettlePlanAndReports(dateParam);
        }
    }, [dateParam, fetchKettlePlanAndReports]);

    const handleGeneratePdf = () => {
        const doc = new jsPDF();
        const dateString = format(selectedDate, 'PPP');
        const reportedEntries = entries.filter(entry => reports[entry.id]);

        if (reportedEntries.length === 0) {
            toast({ title: "No Data", description: "There is no reported production data to generate a PDF for."});
            return;
        }

        doc.setFontSize(16);
        doc.text("Kettle Report", 14, 15);
        doc.setFontSize(10);
        doc.text(`Date: ${dateString}`, 14, 22);

        let y = 30; // Initial Y position for content

        reportedEntries.forEach((entry, index) => {
            const report = reports[entry.id];
            if (!report) return;

            if (index > 0) {
                 if (y > 250) { // Check if new section fits, add new page if not
                    doc.addPage();
                    y = 15;
                }
                doc.setDrawColor(200);
                doc.line(14, y, 196, y); // Separator line
                y += 10;
            }

            doc.setFontSize(12);
            doc.setFont("helvetica", "bold");
            doc.text(`Batch: ${entry.productionType} (Planned: ${entry.batchWeight} MT)`, 14, y);
            y += 7;
            
            doc.setFontSize(10);
            doc.setFont("helvetica", "normal");
            
            const metrics = [
                `Produced: ${report.producedQty || 0} MT`,
                `pH: ${report.phValue || 'N/A'}`,
                `Water Tolerance: ${report.waterTolerance || 'N/A'}`,
                `Flow Time: ${report.flowTime || 'N/A'}`,
            ];

            doc.text(metrics.join(' | '), 14, y);
            y += 10;

            if (report.chemicalsUsed && report.chemicalsUsed.length > 0) {
                 autoTable(doc, {
                    head: [['Chemical Name', 'Weight (kgs)']],
                    body: report.chemicalsUsed.map(chem => [chem.chemicalName, chem.weight.toFixed(2)]),
                    startY: y,
                    theme: 'grid',
                    headStyles: { fillColor: [41, 128, 185] },
                    styles: { fontSize: 9 },
                });
                y = (doc as any).lastAutoTable.finalY + 10;
            }

            if (report.notes) {
                doc.setFont("helvetica", "bold");
                doc.text('Notes:', 14, y);
                doc.setFont("helvetica", "normal");
                const notesLines = doc.splitTextToSize(report.notes, 180);
                doc.text(notesLines, 14, y + 5);
                y += (notesLines.length * 5) + 5;
            }

            y += 5; // Extra space before next entry
        });

        doc.save(`Kettle_Report_${dateParam}.pdf`);
    };


    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader title="Kettle Report" description={`Log production details for ${format(selectedDate, 'PPP')}`} />
                     <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={handleGeneratePdf}>
                            <FileText className="mr-2 h-4 w-4" />
                            Generate PDF
                        </Button>
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href={`/production/report?date=${dateParam}`}>
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back
                            </Link>
                        </Button>
                    </div>
                </div>
                
                 <Card>
                    <CardHeader><CardTitle>Planned Batches</CardTitle><CardDescription>File reports for kettle batches planned for this date.</CardDescription></CardHeader>
                    <CardContent className="space-y-4">
                        {loading ? <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        : entries.length === 0 ? <div className="text-center p-8 text-muted-foreground">No kettle batches planned for this date.</div>
                        : (
                           entries.map(item => (
                            <ProductionReportCard 
                                key={item.id} 
                                item={item} 
                                machine="kettle" 
                                date={selectedDate} 
                                report={reports[item.id]}
                                isFrozen={isFrozen}
                            />
                           ))
                        )}
                    </CardContent>
                </Card>

            </div>
        </MainLayout>
    );
}
