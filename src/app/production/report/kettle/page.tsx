

"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, Beaker } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { KettlePlanEntry } from "@/lib/types";
import { getKettlePlanEntries } from "@/data/production-plan-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { format, parseISO } from "date-fns";
import { useSearchParams } from "next/navigation";
import { ProductionReportCard } from "@/components/production/report/production-report-card";


export default function KettleReportPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const searchParams = useSearchParams();
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [entries, setEntries] = React.useState<KettlePlanEntry[]>([]);
    const [loading, setLoading] = React.useState(true);

    const fetchKettlePlan = React.useCallback(async (date: string) => {
        setLoading(true);
        try {
            const fetchedEntries = await getKettlePlanEntries(date);
            setEntries(fetchedEntries);
        } catch (error) {
            toast({ title: "Error", description: "Could not load kettle plan.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        if (dateParam) {
            fetchKettlePlan(dateParam);
        }
    }, [dateParam, fetchKettlePlan]);


    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader title="Kettle Report" description={`Log production details for ${format(selectedDate, 'PPP')}`} />
                     <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                        <Link href={`/production/report?date=${dateParam}`}>
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back
                        </Link>
                    </Button>
                </div>
                
                 <Card>
                    <CardHeader>
                        <CardTitle>Planned Batches</CardTitle>
                        <CardDescription>File reports for kettle batches planned for this date.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {loading ? <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        : entries.length === 0 ? <div className="text-center p-8 text-muted-foreground">No kettle batches planned for this date.</div>
                        : (
                           entries.map(item => (
                            <ProductionReportCard key={item.id} item={item} machine="kettle" date={selectedDate} />
                           ))
                        )}
                    </CardContent>
                </Card>

            </div>
        </MainLayout>
    );
}
