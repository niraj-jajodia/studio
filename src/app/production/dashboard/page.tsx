
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DryerPlanEntry } from "@/lib/types";
import { getDryerPlanEntries } from "@/data/production-plan-data";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Loader2, Flame } from "lucide-react";

export default function ProductionDashboardPage() {
  const { toast } = useToast();
  const [dryerPlan, setDryerPlan] = React.useState<DryerPlanEntry[]>([]);
  const [loading, setLoading] = React.useState(true);
  const today = new Date();
  const dateString = format(today, "yyyy-MM-dd");

  React.useEffect(() => {
    const fetchPlan = async () => {
      setLoading(true);
      try {
        const entries = await getDryerPlanEntries(dateString);
        setDryerPlan(entries);
      } catch (error) {
        toast({ title: "Error", description: "Could not fetch today's dryer plan.", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };
    fetchPlan();
  }, [dateString, toast]);


  return (
    <MainLayout>
       <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
           <PageHeader title="Production Dashboard" description={`Summary for ${format(today, "PPP")}`} />
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Card className="md:col-span-2 lg:col-span-1">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Flame className="h-5 w-5 text-primary" />
                <CardTitle>Today's Dryer Plan</CardTitle>
              </div>
              <CardDescription>Items scheduled for the dryer machine today.</CardDescription>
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
                        <TableHead>Design Name</TableHead>
                        <TableHead>Paper Size</TableHead>
                        <TableHead className="text-right">Quantity (pcs)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {dryerPlan.map(entry => (
                        <TableRow key={entry.id}>
                          <TableCell className="font-medium">{entry.design}</TableCell>
                          <TableCell>{entry.paperSize}</TableCell>
                          <TableCell className="text-right">{entry.quantity.toLocaleString()}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center gap-1 p-8 rounded-lg border border-dashed">
                    <h3 className="text-lg font-bold tracking-tight">
                      No Dryer Plan for Today
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Create a plan to see it here.
                    </p>
                  </div>
              )}
            </CardContent>
          </Card>
        </div>

       </div>
    </MainLayout>
  );
}
