
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, ProductionReportEntry } from "@/lib/types";
import { getDryerPlanEntries, getPress1PlanEntries, getPress2PlanEntries } from "@/data/production-plan-data";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Loader2, Flame, Layers } from "lucide-react";
import { getProductionReportsForMachine } from "@/data/production-reports-data";
import { ProductionPlanVsReportChart } from "@/components/production/dashboard/production-plan-vs-report-chart";

export default function ProductionDashboardPage() {
  const { toast } = useToast();
  const [dryerPlan, setDryerPlan] = React.useState<DryerPlanEntry[]>([]);
  const [press1Plan, setPress1Plan] = React.useState<Press1PlanEntry[]>([]);
  const [press2Plan, setPress2Plan] = React.useState<Press2PlanEntry[]>([]);
  const [dryerReports, setDryerReports] = React.useState<ProductionReportEntry[]>([]);
  const [press1Reports, setPress1Reports] = React.useState<ProductionReportEntry[]>([]);
  const [press2Reports, setPress2Reports] = React.useState<ProductionReportEntry[]>([]);
  const [loading, setLoading] = React.useState(true);
  const today = new Date();
  const dateString = format(today, "yyyy-MM-dd");

  React.useEffect(() => {
    const fetchPlanAndReportData = async () => {
      setLoading(true);
      try {
        const [
            dryerEntries, press1Entries, press2Entries,
            fetchedDryerReports, fetchedPress1Reports, fetchedPress2Reports
        ] = await Promise.all([
          getDryerPlanEntries(dateString),
          getPress1PlanEntries(dateString),
          getPress2PlanEntries(dateString),
          getProductionReportsForMachine(dateString, 'dryer'),
          getProductionReportsForMachine(dateString, 'press1'),
          getProductionReportsForMachine(dateString, 'press2'),
        ]);
        setDryerPlan(dryerEntries);
        setPress1Plan(press1Entries);
        setPress2Plan(press2Entries);
        setDryerReports(fetchedDryerReports);
        setPress1Reports(fetchedPress1Reports);
        setPress2Reports(fetchedPress2Reports);
      } catch (error) {
        toast({ title: "Error", description: "Could not fetch today's production data.", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };
    fetchPlanAndReportData();
  }, [dateString, toast]);

  const dryerPlanTotal = React.useMemo(() => dryerPlan.reduce((sum, entry) => sum + entry.quantity, 0), [dryerPlan]);
  const press1PlanTotal = React.useMemo(() => press1Plan.reduce((sum, entry) => sum + entry.plannedQuantity, 0), [press1Plan]);
  const press2PlanTotal = React.useMemo(() => press2Plan.reduce((sum, entry) => sum + entry.plannedQuantity, 0), [press2Plan]);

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


  return (
    <MainLayout>
       <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
           <PageHeader title="Production Dashboard" description={`Summary for ${format(today, "PPP")}`} />
        </div>

        <ProductionPlanVsReportChart 
          dryerPlan={dryerPlan}
          press1Plan={press1Plan}
          press2Plan={press2Plan}
          dryerReports={dryerReports}
          press1Reports={press1Reports}
          press2Reports={press2Reports}
        />
        
        <div className="space-y-4">
            <h3 className="text-lg font-semibold tracking-tight">Today's Plan</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Dryer Plan Card */}
            <Card>
                <CardHeader>
                <div className="flex items-center gap-2">
                    <Flame className="h-5 w-5 text-primary" />
                    <CardTitle>Dryer Plan</CardTitle>
                </div>
                </CardHeader>
                <CardContent>
                {loading ? (
                    <div className="flex items-center justify-center p-8">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : dryerPlan.length > 0 ? (
                    <div className="max-h-96 overflow-y-auto border rounded-md">
                    <Table>
                        <TableHeader className="sticky top-0 bg-background">
                        <TableRow>
                            <TableHead>Design</TableHead>
                            <TableHead>Size</TableHead>
                            <TableHead className="text-right">Qty</TableHead>
                        </TableRow>
                        </TableHeader>
                        <TableBody>
                        {dryerPlan.map(entry => (
                            <TableRow key={entry.id}>
                            <TableCell className="font-medium text-xs">{entry.design}</TableCell>
                            <TableCell className="text-xs">{entry.paperSize}</TableCell>
                            <TableCell className="text-right text-xs">{entry.quantity.toLocaleString()}</TableCell>
                            </TableRow>
                        ))}
                        </TableBody>
                        <TableFooter>
                            <TableRow>
                                <TableCell colSpan={2} className="font-bold text-right">Total</TableCell>
                                <TableCell className="font-bold text-right">{dryerPlanTotal.toLocaleString()}</TableCell>
                            </TableRow>
                        </TableFooter>
                    </Table>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center text-center gap-1 p-8 rounded-lg border border-dashed h-full">
                        <h3 className="text-sm font-bold tracking-tight">
                        No Dryer Plan
                        </h3>
                    </div>
                )}
                </CardContent>
            </Card>

            {/* Press 1 Plan Card */}
            <Card>
                <CardHeader>
                <div className="flex items-center gap-2">
                    <Layers className="h-5 w-5 text-primary" />
                    <CardTitle>Press 1 Plan</CardTitle>
                </div>
                </CardHeader>
                <CardContent>
                {loading ? (
                    <div className="flex items-center justify-center p-8">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : press1Plan.length > 0 ? (
                    <div className="max-h-96 overflow-y-auto border rounded-md">
                    <Table>
                        <TableHeader className="sticky top-0 bg-background">
                        <TableRow>
                            <TableHead>Design</TableHead>
                            <TableHead>Lamination</TableHead>
                            <TableHead className="text-right">Qty</TableHead>
                        </TableRow>
                        </TableHeader>
                        <TableBody>
                        {press1Plan.map(entry => (
                            <TableRow key={entry.id}>
                            <TableCell className="font-medium text-xs">{entry.item.side1Design}{entry.item.side2Design && ` / ${entry.item.side2Design}`}</TableCell>
                            <TableCell className="text-xs">{entry.plannedLamination}</TableCell>
                            <TableCell className="text-right text-xs">{entry.plannedQuantity.toLocaleString()}</TableCell>
                            </TableRow>
                        ))}
                        </TableBody>
                         <TableFooter>
                            <TableRow>
                                <TableCell colSpan={2} className="font-bold text-right">Total</TableCell>
                                <TableCell className="font-bold text-right">{press1PlanTotal.toLocaleString()}</TableCell>
                            </TableRow>
                        </TableFooter>
                    </Table>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center text-center gap-1 p-8 rounded-lg border border-dashed h-full">
                        <h3 className="text-sm font-bold tracking-tight">
                        No Press 1 Plan
                        </h3>
                    </div>
                )}
                </CardContent>
            </Card>

            {/* Press 2 Plan Card */}
            <Card>
                <CardHeader>
                <div className="flex items-center gap-2">
                    <Layers className="h-5 w-5 text-primary" />
                    <CardTitle>Press 2 Plan</CardTitle>
                </div>
                </CardHeader>
                <CardContent>
                {loading ? (
                    <div className="flex items-center justify-center p-8">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : press2Plan.length > 0 ? (
                    <div className="max-h-96 overflow-y-auto border rounded-md">
                    <Table>
                        <TableHeader className="sticky top-0 bg-background">
                        <TableRow>
                            <TableHead>Design</TableHead>
                            <TableHead>Lamination</TableHead>
                            <TableHead className="text-right">Qty</TableHead>
                        </TableRow>
                        </TableHeader>
                        <TableBody>
                        {press2Plan.map(entry => (
                            <TableRow key={entry.id}>
                            <TableCell className="font-medium text-xs">{entry.item.side1Design}{entry.item.side2Design && ` / ${entry.item.side2Design}`}</TableCell>
                            <TableCell className="text-xs">{entry.plannedLamination}</TableCell>
                            <TableCell className="text-right text-xs">{entry.plannedQuantity.toLocaleString()}</TableCell>
                            </TableRow>
                        ))}
                        </TableBody>
                         <TableFooter>
                            <TableRow>
                                <TableCell colSpan={2} className="font-bold text-right">Total</TableCell>
                                <TableCell className="font-bold text-right">{press2PlanTotal.toLocaleString()}</TableCell>
                            </TableRow>
                        </TableFooter>
                    </Table>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center text-center gap-1 p-8 rounded-lg border border-dashed h-full">
                        <h3 className="text-sm font-bold tracking-tight">
                        No Press 2 Plan
                        </h3>
                    </div>
                )}
                </CardContent>
            </Card>
            </div>
        </div>

        <div className="space-y-4 mt-8">
            <h3 className="text-lg font-semibold tracking-tight">Today's Report</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                 {/* Dryer Report Card */}
                <Card>
                    <CardHeader>
                        <div className="flex items-center gap-2">
                            <Flame className="h-5 w-5 text-primary" />
                            <CardTitle>Dryer Report</CardTitle>
                        </div>
                    </CardHeader>
                    <CardContent>
                        {loading ? (
                             <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        ) : dryerReports.length > 0 ? (
                            <Table>
                                <TableBody>
                                    <TableRow><TableCell>Production</TableCell><TableCell className="text-right font-bold">{dryerReportTotals.produced.toLocaleString()} pcs</TableCell></TableRow>
                                    <TableRow><TableCell>Paper Used</TableCell><TableCell className="text-right">{dryerReportTotals.paperUsed.toFixed(2)} kgs</TableCell></TableRow>
                                    <TableRow><TableCell>Wastage</TableCell><TableCell className="text-right">{dryerReportTotals.paperWastage.toFixed(2)} kgs</TableCell></TableRow>
                                </TableBody>
                            </Table>
                        ) : (
                            <div className="flex flex-col items-center justify-center text-center gap-1 p-8 rounded-lg border border-dashed h-full">
                                <h3 className="text-sm font-bold tracking-tight">No Dryer Report</h3>
                            </div>
                        )}
                    </CardContent>
                </Card>

                 {/* Press 1 Report Card */}
                <Card>
                    <CardHeader>
                        <div className="flex items-center gap-2">
                            <Layers className="h-5 w-5 text-primary" />
                            <CardTitle>Press 1 Report</CardTitle>
                        </div>
                    </CardHeader>
                    <CardContent>
                        {loading ? (
                            <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        ) : press1Reports.length > 0 ? (
                            <Table>
                                <TableBody>
                                    <TableRow><TableCell>Production</TableCell><TableCell className="text-right font-bold">{press1ReportTotals.produced.toLocaleString()} pcs</TableCell></TableRow>
                                    <TableRow><TableCell>B-Grade</TableCell><TableCell className="text-right text-destructive">{press1ReportTotals.bGrade.toLocaleString()} pcs</TableCell></TableRow>
                                </TableBody>
                            </Table>
                        ) : (
                            <div className="flex flex-col items-center justify-center text-center gap-1 p-8 rounded-lg border border-dashed h-full">
                                <h3 className="text-sm font-bold tracking-tight">No Press 1 Report</h3>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Press 2 Report Card */}
                <Card>
                    <CardHeader>
                        <div className="flex items-center gap-2">
                            <Layers className="h-5 w-5 text-primary" />
                            <CardTitle>Press 2 Report</CardTitle>
                        </div>
                    </CardHeader>
                    <CardContent>
                        {loading ? (
                            <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        ) : press2Reports.length > 0 ? (
                            <Table>
                                <TableBody>
                                    <TableRow><TableCell>Production</TableCell><TableCell className="text-right font-bold">{press2ReportTotals.produced.toLocaleString()} pcs</TableCell></TableRow>
                                    <TableRow><TableCell>B-Grade</TableCell><TableCell className="text-right text-destructive">{press2ReportTotals.bGrade.toLocaleString()} pcs</TableCell></TableRow>
                                </TableBody>
                            </Table>
                        ) : (
                            <div className="flex flex-col items-center justify-center text-center gap-1 p-8 rounded-lg border border-dashed h-full">
                                <h3 className="text-sm font-bold tracking-tight">No Press 2 Report</h3>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>

       </div>
    </MainLayout>
  );
}
