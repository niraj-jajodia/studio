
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
import { Press2PlanEntry } from "@/lib/types";
import { getPress2PlanEntries } from "@/data/production-plan-data";
import { ProductionReportCard } from "@/components/production/report/production-report-card";

export function Press2ReportClientPage() {
    const { toast } = useToast();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { setIsNavigating } = useAuth();
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [plannedItems, setPlannedItems] = React.useState<Press2PlanEntry[]>([]);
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
                const entries = await getPress2PlanEntries(dateParam);
                setPlannedItems(entries);
            } catch (error) {
                 toast({ title: "Error", description: "Could not load Press 2 plan for this date.", variant: "destructive" });
            } finally {
                setLoading(false);
            }
        };
        fetchPlan();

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
                        title="Press 2 Production Report"
                        description={`Log production for ${format(selectedDate, 'PPP')}`}
                    />
                    <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                        <Link href={`/production/report?date=${dateParam}`}>
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Report Sections
                        </Link>
                    </Button>
                </div>
                
                 <div className="space-y-4">
                    {plannedItems.length === 0 ? (
                        <div className="text-center text-muted-foreground p-8">No items planned for Press 2 on this date.</div>
                    ) : plannedItems.map(item => (
                        <ProductionReportCard key={item.id} item={item} machine="press2" date={selectedDate} />
                    ))}
                </div>

            </div>
        </MainLayout>
    );
}
