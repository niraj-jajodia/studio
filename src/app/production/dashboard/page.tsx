
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { DryerPlanEntry, Press1PlanEntry, Press2PlanEntry } from "@/lib/types";
import { getDryerPlanEntries, getPress1PlanEntries, getPress2PlanEntries } from "@/data/production-plan-data";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Loader2, Flame, Layers } from "lucide-react";

export default function ProductionDashboardPage() {
  const { toast } = useToast();
  const [dryerPlan, setDryerPlan] = React.useState<DryerPlanEntry[]>([]);
  const [press1Plan, setPress1Plan] = React.useState<Press1PlanEntry[]>([]);
  const [press2Plan, setPress2Plan] = React.useState<Press2PlanEntry[]>([]);
  const [loading, setLoading] = React.useState(true);
  const today = new Date();
  const dateString = format(today, "yyyy-MM-dd");

  React.useEffect(() => {
    const fetchPlan = async () => {
      setLoading(true);
      try {
        const [dryerEntries, press1Entries, press2Entries] = await Promise.all([
          getDryerPlanEntries(dateString),
          getPress1PlanEntries(dateString),
          getPress2PlanEntries(dateString),
        ]);
        setDryerPlan(dryerEntries);
        setPress1Plan(press1Entries);
        setPress2Plan(press2Entries);
      } catch (error) {
        toast({ title: "Error", description: "Could not fetch today's production plans.", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };
    fetchPlan();
  }, [dateString, toast]);

  const dryerTotal = React.useMemo(() => dryerPlan.reduce((sum, entry) => sum + entry.quantity, 0), [dryerPlan]);
  const press1Total = React.useMemo(() => press1Plan.reduce((sum, entry) => sum + entry.plannedQuantity, 0), [press1Plan]);
  const press2Total = React.useMemo(() => press2Plan.reduce((sum, entry) => sum + entry.plannedQuantity, 0), [press2Plan]);


  return (
    <MainLayout>
       <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
           <PageHeader title="Production Dashboard" description={`Summary for ${format(today, "PPP")}`} />
        </div>
        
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
                                <TableCell className="font-bold text-right">{dryerTotal.toLocaleString()}</TableCell>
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
                                <TableCell className="font-bold text-right">{press1Total.toLocaleString()}</TableCell>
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
                                <TableCell className="font-bold text-right">{press2Total.toLocaleString()}</TableCell>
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
       </div>
    </MainLayout>
  );
}
