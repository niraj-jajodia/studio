
"use client";

import * as React from "react";
import { format, isAfter, startOfTomorrow } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, ProductionReportEntry, PackingPlanEntry } from "@/lib/types";
import { getDryerPlanEntries, getPress1PlanEntries, getPress2PlanEntries, getPackingPlanEntries } from "@/data/production-plan-data";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Flame, Layers, Package, ArrowLeft, CalendarIcon } from "lucide-react";
import { getProductionReports, getProductionReportsForMachine } from "@/data/production-reports-data";
import { ProductionPlanVsReportChart } from "@/components/production/dashboard/production-plan-vs-report-chart";
import { ProductionTrendsChart } from "@/components/production/dashboard/production-trends-chart";
import { useAuth } from "@/context/auth-context";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";


export default function ProductionDashboardPage() {
  const { toast } = useToast();
  const { setIsNavigating } = useAuth();
  const router = useRouter();
  const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(new Date());
  const [dryerPlan, setDryerPlan] = React.useState<DryerPlanEntry[]>([]);
  const [press1Plan, setPress1Plan] = React.useState<Record<string, Press1PlanEntry>>({});
  const [press2Plan, setPress2Plan] = React.useState<Record<string, Press2PlanEntry>>({});
  const [packingPlan, setPackingPlan] = React.useState<PackingPlanEntry[]>([]);
  const [dryerReports, setDryerReports] = React.useState<ProductionReportEntry[]>([]);
  const [press1Reports, setPress1Reports] = React.useState<ProductionReportEntry[]>([]);
  const [press2Reports, setPress2Reports] = React.useState<ProductionReportEntry[]>([]);
  const [packingReports, setPackingReports] = React.useState<ProductionReportEntry[]>([]);
  const [allReports, setAllReports] = React.useState<Record<string, any>>({});
  const [loading, setLoading] = React.useState(true);

  const dateString = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";

  React.useEffect(() => {
    if (!dateString) return;

    const fetchPlanAndReportData = async () => {
      setLoading(true);
      try {
        const [
            dryerEntries, press1Entries, press2Entries, packingEntries,
            fetchedDryerReports, fetchedPress1Reports, fetchedPress2Reports, fetchedPackingReports,
            allFetchedReports
        ] = await Promise.all([
          getDryerPlanEntries(dateString),
          getPress1PlanEntries(dateString),
          getPress2PlanEntries(dateString),
          getPackingPlanEntries(dateString),
          getProductionReportsForMachine(dateString, 'dryer'),
          getProductionReportsForMachine(dateString, 'press1'),
          getProductionReportsForMachine(dateString, 'press2'),
          getProductionReportsForMachine(dateString, 'packing'),
          getProductionReports()
        ]);
        setDryerPlan(dryerEntries);
        setPress1Plan(press1Entries);
        setPress2Plan(press2Entries);
        setPackingPlan(packingEntries);
        setDryerReports(fetchedDryerReports);
        setPress1Reports(fetchedPress1Reports);
        setPress2Reports(fetchedPress2Reports);
        setPackingReports(fetchedPackingReports);
        setAllReports(allFetchedReports);
      } catch (error) {
        toast({ title: "Error", description: "Could not fetch production data for this date.", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };
    fetchPlanAndReportData();
  }, [dateString, toast]);

  const dryerPlanTotal = React.useMemo(() => dryerPlan.reduce((sum, entry) => sum + entry.quantity, 0), [dryerPlan]);
  const press1PlanTotal = React.useMemo(() => Object.values(press1Plan).reduce((sum, entry) => sum + entry.plannedQuantity, 0), [press1Plan]);
  const press2PlanTotal = React.useMemo(() => Object.values(press2Plan).reduce((sum, entry) => sum + entry.plannedQuantity, 0), [press2Plan]);
  const packingPlanTotal = React.useMemo(() => packingPlan.reduce((sum, entry) => sum + entry.plannedQuantity, 0), [packingPlan]);

  const dryerReportTotals = React.useMemo(() => {
    return dryerReports.reduce((acc, report) => {
        acc.produced += report.producedQty || 0;
        acc.paperUsed += report.paperUsed || 0;
        acc.paperWastage += report.paperWastage || 0;
        return acc;
    }, { produced: 0, paperUsed: 0, paperWastage: 0 });
  }, [dryerReports]);

  const press1ReportTotals = React.useMemo(() => {
      return press1Reports.reduce((acc, report) => {
          acc.produced += report.producedQty || 0;
          acc.bGrade += report.bGradeQty || 0;
          return acc;
      }, { produced: 0, bGrade: 0 });
  }, [press1Reports]);

  const press2ReportTotals = React.useMemo(() => {
      return press2Reports.reduce((acc, report) => {
          acc.produced += report.producedQty || 0;
          acc.bGrade += report.bGradeQty || 0;
          return acc;
      }, { produced: 0, bGrade: 0 });
  }, [press2Reports]);
  
  const packingReportTotals = React.useMemo(() => {
      return packingReports.reduce((acc, report) => {
          acc.produced += report.producedQty || 0;
          acc.bGrade += report.bGradeQty || 0;
          return acc;
      }, { produced: 0, bGrade: 0 });
  }, [packingReports]);

  const handleCardClick = (link: string) => {
    setIsNavigating(true);
    router.push(link);
  }

  const dryerProgressPercentage = dryerPlanTotal > 0 ? (dryerReportTotals.produced / dryerPlanTotal) * 100 : 0;
  const totalPressPlan = press1PlanTotal + press2PlanTotal;
  const totalPressProduced = press1ReportTotals.produced + press2ReportTotals.produced;
  const pressProgressPercentage = totalPressPlan > 0 ? (totalPressProduced / totalPressPlan) * 100 : 0;
  const packingProgressPercentage = packingPlanTotal > 0 ? (packingReportTotals.produced / packingPlanTotal) * 100 : 0;

  return (
    <MainLayout>
       <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
           <PageHeader title="Production Dashboard" description={`Summary for ${selectedDate ? format(selectedDate, "PPP") : '...'}`} />
           <div className="flex items-center gap-2">
                <Popover>
                    <PopoverTrigger asChild>
                        <Button variant="outline">
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {selectedDate ? format(selectedDate, "PPP") : <span>Pick a date</span>}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                        <Calendar
                            mode="single"
                            selected={selectedDate}
                            onSelect={setSelectedDate}
                            disabled={(date) => date > new Date()}
                            initialFocus
                        />
                    </PopoverContent>
                </Popover>
                <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                    <Link href="/">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to Home
                    </Link>
                </Button>
           </div>
        </div>
        
        {loading ? (
             <div className="flex justify-center items-center h-48"><Loader2 className="h-8 w-8 animate-spin" /></div>
        ) : (
            <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card>
                        <CardHeader className="p-4"><CardTitle className="text-sm font-medium">Dryer Progress</CardTitle></CardHeader>
                        <CardContent className="p-4 pt-0">
                             <Progress value={dryerProgressPercentage} className="h-2" />
                             <div className="flex justify-between text-xs text-muted-foreground mt-1.5">
                                <span>{dryerReportTotals.produced.toLocaleString('en-IN')} pcs</span>
                                <span className="font-semibold">{dryerProgressPercentage.toFixed(1)}%</span>
                                <span>{dryerPlanTotal.toLocaleString('en-IN')} pcs</span>
                             </div>
                        </CardContent>
                    </Card>
                     <Card>
                        <CardHeader className="p-4"><CardTitle className="text-sm font-medium">Press Progress</CardTitle></CardHeader>
                        <CardContent className="p-4 pt-0">
                             <Progress value={pressProgressPercentage} className="h-2" />
                             <div className="flex justify-between text-xs text-muted-foreground mt-1.5">
                                <span>{totalPressProduced.toLocaleString('en-IN')} pcs</span>
                                 <span className="font-semibold">{pressProgressPercentage.toFixed(1)}%</span>
                                <span>{totalPressPlan.toLocaleString('en-IN')} pcs</span>
                             </div>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="p-4"><CardTitle className="text-sm font-medium">Packing Progress</CardTitle></CardHeader>
                        <CardContent className="p-4 pt-0">
                             <Progress value={packingProgressPercentage} className="h-2" />
                             <div className="flex justify-between text-xs text-muted-foreground mt-1.5">
                                <span>{packingReportTotals.produced.toLocaleString('en-IN')} pcs</span>
                                 <span className="font-semibold">{packingProgressPercentage.toFixed(1)}%</span>
                                <span>{packingPlanTotal.toLocaleString('en-IN')} pcs</span>
                             </div>
                        </CardContent>
                    </Card>
                </div>
                
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <ProductionPlanVsReportChart 
                        dryerPlan={dryerPlan}
                        press1Plan={Object.values(press1Plan)}
                        press2Plan={Object.values(press2Plan)}
                        dryerReports={dryerReports}
                        press1Reports={press1Reports}
                        press2Reports={press2Reports}
                    />
                    <Card>
                        <ProductionTrendsChart reports={allReports} />
                    </Card>
                </div>
                
                <div className="space-y-4">
                    <h3 className="text-lg font-semibold tracking-tight">Plan for {selectedDate ? format(selectedDate, "PPP") : '...'}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* Dryer Plan Card */}
                    <div onClick={() => handleCardClick(`/production/plan/dryer?date=${dateString}`)} className={cn("hover:border-primary transition-colors cursor-pointer")}>
                        <Card>
                            <CardHeader><div className="flex items-center gap-2"><Flame className="h-5 w-5 text-primary" /><CardTitle>Dryer Plan</CardTitle></div></CardHeader>
                            <CardContent>
                            {dryerPlan.length > 0 ? (
                                <Table><TableBody><TableRow><TableCell>Total Items</TableCell><TableCell className="text-right font-bold">{dryerPlan.length.toLocaleString('en-IN')}</TableCell></TableRow><TableRow><TableCell>Total Quantity</TableCell><TableCell className="text-right font-bold">{dryerPlanTotal.toLocaleString('en-IN')} pcs</TableCell></TableRow></TableBody></Table>
                            ) : (
                                <div className="flex flex-col items-center justify-center text-center gap-1 p-4 rounded-lg border border-dashed h-full"><h3 className="text-sm font-bold tracking-tight">No Plan</h3></div>
                            )}
                            </CardContent>
                        </Card>
                    </div>

                    {/* Press 1 Plan Card */}
                     <div onClick={() => handleCardClick(`/production/plan/press-1?date=${dateString}`)} className={cn("hover:border-primary transition-colors cursor-pointer")}>
                        <Card>
                            <CardHeader><div className="flex items-center gap-2"><Layers className="h-5 w-5 text-primary" /><CardTitle>Press 1 Plan</CardTitle></div></CardHeader>
                            <CardContent>
                            {Object.keys(press1Plan).length > 0 ? (
                                <Table><TableBody><TableRow><TableCell>Total Items</TableCell><TableCell className="text-right font-bold">{Object.keys(press1Plan).length.toLocaleString('en-IN')}</TableCell></TableRow><TableRow><TableCell>Total Quantity</TableCell><TableCell className="text-right font-bold">{press1PlanTotal.toLocaleString('en-IN')} pcs</TableCell></TableRow></TableBody></Table>
                            ) : (
                                <div className="flex flex-col items-center justify-center text-center gap-1 p-4 rounded-lg border border-dashed h-full"><h3 className="text-sm font-bold tracking-tight">No Plan</h3></div>
                            )}
                            </CardContent>
                        </Card>
                    </div>

                    {/* Press 2 Plan Card */}
                     <div onClick={() => handleCardClick(`/production/plan/press-2?date=${dateString}`)} className={cn("hover:border-primary transition-colors cursor-pointer")}>
                        <Card>
                            <CardHeader><div className="flex items-center gap-2"><Layers className="h-5 w-5 text-primary" /><CardTitle>Press 2 Plan</CardTitle></div></CardHeader>
                            <CardContent>
                            {Object.keys(press2Plan).length > 0 ? (
                                <Table><TableBody><TableRow><TableCell>Total Items</TableCell><TableCell className="text-right font-bold">{Object.keys(press2Plan).length.toLocaleString('en-IN')}</TableCell></TableRow><TableRow><TableCell>Total Quantity</TableCell><TableCell className="text-right font-bold">{press2PlanTotal.toLocaleString('en-IN')} pcs</TableCell></TableRow></TableBody></Table>
                            ) : (
                                <div className="flex flex-col items-center justify-center text-center gap-1 p-4 rounded-lg border border-dashed h-full"><h3 className="text-sm font-bold tracking-tight">No Plan</h3></div>
                            )}
                            </CardContent>
                        </Card>
                    </div>

                     {/* Packing Plan Card */}
                     <div onClick={() => handleCardClick(`/production/plan/packing?date=${dateString}`)} className={cn("hover:border-primary transition-colors cursor-pointer")}>
                        <Card>
                            <CardHeader><div className="flex items-center gap-2"><Package className="h-5 w-5 text-primary" /><CardTitle>Packing Plan</CardTitle></div></CardHeader>
                            <CardContent>
                            {packingPlan.length > 0 ? (
                                <Table><TableBody><TableRow><TableCell>Total Items</TableCell><TableCell className="text-right font-bold">{packingPlan.length.toLocaleString('en-IN')}</TableCell></TableRow><TableRow><TableCell>Total Quantity</TableCell><TableCell className="text-right font-bold">{packingPlanTotal.toLocaleString('en-IN')} pcs</TableCell></TableRow></TableBody></Table>
                            ) : (
                                <div className="flex flex-col items-center justify-center text-center gap-1 p-4 rounded-lg border border-dashed h-full"><h3 className="text-sm font-bold tracking-tight">No Plan</h3></div>
                            )}
                            </CardContent>
                        </Card>
                    </div>

                    </div>
                </div>

                <div className="space-y-4 mt-8">
                    <h3 className="text-lg font-semibold tracking-tight">Report for {selectedDate ? format(selectedDate, "PPP") : '...'}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        {/* Dryer Report Card */}
                         <div onClick={() => handleCardClick(`/production/report/dryer?date=${dateString}`)} className={cn("hover:border-primary transition-colors cursor-pointer")}>
                            <Card>
                                <CardHeader><div className="flex items-center gap-2"><Flame className="h-5 w-5 text-primary" /><CardTitle>Dryer Report</CardTitle></div></CardHeader>
                                <CardContent>
                                    {dryerReports.length > 0 ? (
                                        <Table><TableBody><TableRow><TableCell>Production</TableCell><TableCell className="text-right font-bold">{dryerReportTotals.produced.toLocaleString('en-IN')} pcs</TableCell></TableRow><TableRow><TableCell>Paper Used</TableCell><TableCell className="text-right">{dryerReportTotals.paperUsed.toFixed(2)} kgs</TableCell></TableRow><TableRow><TableCell>Wastage</TableCell><TableCell className="text-right">{dryerReportTotals.paperWastage.toFixed(2)} kgs</TableCell></TableRow></TableBody></Table>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center text-center gap-1 p-4 rounded-lg border border-dashed h-full"><h3 className="text-sm font-bold tracking-tight">No Report</h3></div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>

                        {/* Press 1 Report Card */}
                         <div onClick={() => handleCardClick(`/production/report/press-1?date=${dateString}`)} className={cn("hover:border-primary transition-colors cursor-pointer")}>
                            <Card>
                                <CardHeader><div className="flex items-center gap-2"><Layers className="h-5 w-5 text-primary" /><CardTitle>Press 1 Report</CardTitle></div></CardHeader>
                                <CardContent>
                                    {press1Reports.length > 0 ? (
                                        <Table><TableBody><TableRow><TableCell>Production</TableCell><TableCell className="text-right font-bold">{press1ReportTotals.produced.toLocaleString('en-IN')} pcs</TableCell></TableRow><TableRow><TableCell>B-Grade</TableCell><TableCell className="text-right text-destructive">{press1ReportTotals.bGrade.toLocaleString('en-IN')} pcs</TableCell></TableRow></TableBody></Table>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center text-center gap-1 p-4 rounded-lg border border-dashed h-full"><h3 className="text-sm font-bold tracking-tight">No Report</h3></div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>

                        {/* Press 2 Report Card */}
                         <div onClick={() => handleCardClick(`/production/report/press-2?date=${dateString}`)} className={cn("hover:border-primary transition-colors cursor-pointer")}>
                            <Card>
                                <CardHeader><div className="flex items-center gap-2"><Layers className="h-5 w-5 text-primary" /><CardTitle>Press 2 Report</CardTitle></div></CardHeader>
                                <CardContent>
                                    {press2Reports.length > 0 ? (
                                        <Table><TableBody><TableRow><TableCell>Production</TableCell><TableCell className="text-right font-bold">{press2ReportTotals.produced.toLocaleString('en-IN')} pcs</TableCell></TableRow><TableRow><TableCell>B-Grade</TableCell><TableCell className="text-right text-destructive">{press2ReportTotals.bGrade.toLocaleString('en-IN')} pcs</TableCell></TableRow></TableBody></Table>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center text-center gap-1 p-4 rounded-lg border border-dashed h-full"><h3 className="text-sm font-bold tracking-tight">No Report</h3></div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>

                         {/* Packing Report Card */}
                         <div onClick={() => handleCardClick(`/production/report/packing?date=${dateString}`)} className={cn("hover:border-primary transition-colors cursor-pointer")}>
                            <Card>
                                <CardHeader><div className="flex items-center gap-2"><Package className="h-5 w-5 text-primary" /><CardTitle>Packing Report</CardTitle></div></CardHeader>
                                <CardContent>
                                    {packingReports.length > 0 ? (
                                        <Table><TableBody><TableRow><TableCell>Production</TableCell><TableCell className="text-right font-bold">{packingReportTotals.produced.toLocaleString('en-IN')} pcs</TableCell></TableRow><TableRow><TableCell>B-Grade</TableCell><TableCell className="text-right text-destructive">{packingReportTotals.bGrade.toLocaleString('en-IN')} pcs</TableCell></TableRow></TableBody></Table>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center text-center gap-1 p-4 rounded-lg border border-dashed h-full"><h3 className="text-sm font-bold tracking-tight">No Report</h3></div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                </div>
            </>
        )}
       </div>
    </MainLayout>
  );
}
