
"use client";

import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import { Press1PlanEntry } from "@/lib/types";
import { getPress1PlanEntries } from "@/data/production-plan-data";
import { ProductionReportCard } from "@/components/production/report/production-report-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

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
    
     const dayShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Day'), [plannedItems]);
    const nightShiftItems = React.useMemo(() => plannedItems.filter(item => item.shift === 'Night'), [plannedItems]);

    const renderReportCards = (items: Press1PlanEntry[]) => (
        <div className="space-y-4">
            {items.map(item => (
                <ProductionReportCard key={item.id} item={item} machine="press1" date={selectedDate} />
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
                        <CardDescription>File reports for items planned on Press 1 for this date.</CardDescription>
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
                           <div className="text-center text-muted-foreground p-8">No items planned for Press 1 on this date.</div>
                        )}
                    </CardContent>
                </Card>

            </div>
        </MainLayout>
    );
}
