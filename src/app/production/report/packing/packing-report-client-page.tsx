
"use client";

import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, FileText, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import { PackingPlanEntry, ProductionReportEntry } from "@/lib/types";
import { getPackingPlanEntries } from "@/data/production-plan-data";
import { getProductionReportsForMachine } from "@/data/production-reports-data";
import { ProductionReportCard } from "@/components/production/report/production-report-card";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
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
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { Dialog, DialogFooter, DialogDescription, DialogTitle, DialogHeader } from "@/components/ui/dialog";


interface ExtendedPress2PlanEntry extends PackingPlanEntry {
    report?: ProductionReportEntry;
}


function ErrorDetailModal({ error, onClose }: { error: string | null, onClose: () => void }) {
    if (!error) return null;
    return (
        <AlertDialog open={!!error} onOpenChange={onClose}>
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
                <div className="py-4 my-4 bg-muted text-muted-foreground p-4 rounded-lg text-sm overflow-y-auto max-h-60">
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

export function PackingReportClientPage() {
    const { toast } = useToast();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { setIsNavigating } = useAuth();
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [plannedItems, setPlannedItems] = React.useState<PackingPlanEntry[]>([]);
    const [reports, setReports] = React.useState<Record<string, ProductionReportEntry>>({});
    const [loading, setLoading] = React.useState(true);
    
    React.useEffect(() => {
        if (!dateParam) {
            toast({ title: "Error", description: "Date not specified.", variant: "destructive" });
            router.push("/production/report");
            return;
        }

        const fetchPlanAndReports = async () => {
            setLoading(true);
            try {
                const [entries, fetchedReports] = await Promise.all([
                    getPackingPlanEntries(dateParam),
                    getProductionReportsForMachine(dateParam, 'packing')
                ]);
                setPlannedItems(entries);
                 const realertportsMap = fetchedReports.reduce((acc, report) => {
                    acc[report.planId] = report;
                    return acc;
                }, {} as Record<string, ProductionReportEntry>);
                setReports(realertportsMap);
            } catch (error) {
                 toast({ title: "Error", description: "Could not load Packing plan for this date.", variant: "destructive" });
            } finally {
                setLoading(false);
            }
        };
        fetchPlanAndReports();

    }, [dateParam, toast, router]);
    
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
                        title="Packing Machine Report"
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
                        <CardDescription>File reports for items planned for Packing on this date.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {plannedItems.length === 0 ? (
                            <div className="text-center text-muted-foreground p-8">No items planned for Packing on this date.</div>
                        ) : plannedItems.map(item => (
                            <ProductionReportCard 
                                key={item.id} 
                                item={item} 
                                machine="packing" 
                                date={selectedDate} 
                                report={reports[item.id]}
                            />
                        ))}
                    </CardContent>
                </Card>

            </div>
        </MainLayout>
    );
}
