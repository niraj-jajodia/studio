
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Flame, Layers, Package, PlusCircle, Trash2, Loader2 } from "lucide-react";
import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getDryerPlanEntries, deleteDryerPlanEntry } from "@/data/production-plan-data";
import { DryerPlanEntry } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

const productionSections = [
  {
    title: "Dryer",
    icon: Flame,
  },
  {
    title: "Press 1",
    icon: Layers,
  },
  {
    title: "Press 2",
    icon: Layers,
  },
  {
    title: "Packing Machine",
    icon: Package,
  },
];


export default function ProductionPlanPage() {
    const { toast } = useToast();
    const [dryerEntries, setDryerEntries] = React.useState<DryerPlanEntry[]>([]);
    const [loading, setLoading] = React.useState(true);

    const fetchDryerPlan = React.useCallback(async () => {
        setLoading(true);
        try {
            const entries = await getDryerPlanEntries();
            setDryerEntries(entries);
        } catch (error) {
            toast({ title: "Error", description: "Could not load dryer plan.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        fetchDryerPlan();
    }, [fetchDryerPlan]);
    
    const handleDeleteEntry = async (id: string) => {
        try {
            await deleteDryerPlanEntry(id);
            toast({ title: "Success", description: "Plan entry deleted." });
            fetchDryerPlan(); // Refresh the list
        } catch (error) {
            toast({ title: "Error", description: "Failed to delete entry.", variant: "destructive" });
        }
    };


  return (
    <MainLayout>
      <PageHeader
        title="Production Plan"
        description="Plan and schedule production orders."
      />
      <div className="grid grid-cols-1 gap-4 mt-4">
        {productionSections.map(section => (
            <Card key={section.title}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">{section.title}</CardTitle>
                    <section.icon className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    {section.title === 'Dryer' ? (
                         <div className="flex flex-col gap-4">
                             <div className="flex justify-end">
                                <Button asChild size="sm">
                                    <Link href="/production/plan/dryer/add-design">
                                        <PlusCircle />
                                        <span>Add Design</span>
                                    </Link>
                                </Button>
                             </div>
                              {loading ? (
                                  <div className="flex items-center justify-center p-8">
                                      <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                  </div>
                              ) : dryerEntries.length > 0 ? (
                                  <Table>
                                      <TableHeader>
                                          <TableRow>
                                              <TableHead>Design Name</TableHead>
                                              <TableHead className="text-right">Quantity (pcs)</TableHead>
                                              <TableHead className="w-[50px]"></TableHead>
                                          </TableRow>
                                      </TableHeader>
                                      <TableBody>
                                          {dryerEntries.map(entry => (
                                              <TableRow key={entry.id}>
                                                  <TableCell className="font-medium">{entry.design}</TableCell>
                                                  <TableCell className="text-right">{entry.quantity.toLocaleString()}</TableCell>
                                                  <TableCell>
                                                      <Button variant="ghost" size="icon" onClick={() => handleDeleteEntry(entry.id)}>
                                                          <Trash2 className="h-4 w-4 text-destructive" />
                                                      </Button>
                                                  </TableCell>
                                              </TableRow>
                                          ))}
                                      </TableBody>
                                  </Table>
                              ) : (
                                 <div className="flex flex-col items-center justify-center p-4 text-center text-sm text-muted-foreground border border-dashed rounded-lg min-h-[100px]">
                                    <p>No designs added to the dryer plan yet.</p>
                                    <p>Click "Add Design" to get started.</p>
                                </div>
                              )}
                        </div>
                    ) : (
                        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm mt-4 min-h-[100px]">
                            <div className="flex flex-col items-center gap-1 text-center">
                                <h3 className="text-lg font-bold tracking-tight">
                                    Coming Soon
                                </h3>
                                <p className="text-xs text-muted-foreground">
                                    Planning for {section.title} will be available here.
                                </p>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>
        ))}
      </div>
    </MainLayout>
  );
}
