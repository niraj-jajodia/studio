
"use client";

import * as React from "react";
import { format, isAfter, startOfTomorrow } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, PlusCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import Link from "next/link";
import { DispatchPlan } from "@/lib/types";
import { getDispatchPlansForDate } from "@/data/dispatch-data";
import { DispatchPlanCard } from "@/components/dispatch/dispatch-plan-card";

export default function DispatchDashboardPage() {
    const router = useRouter();
    const { toast } = useToast();
    const { setIsNavigating } = useAuth();
    const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(new Date());
    const [loading, setLoading] = React.useState(false);
    const [dispatchPlans, setDispatchPlans] = React.useState<DispatchPlan[]>([]);
    const dateString = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";
    
    const fetchPlans = React.useCallback(async (date: string) => {
        setLoading(true);
        try {
            const plans = await getDispatchPlansForDate(date);
            setDispatchPlans(plans);
        } catch (error) {
            toast({ title: "Error", description: "Could not load dispatch plans for this date.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        if(dateString) {
            fetchPlans(dateString);
        }
    }, [dateString, fetchPlans]);

    const handleDateSelect = (date: Date | undefined) => {
        setSelectedDate(date);
    }
    
    const handlePlanChange = () => {
        if(dateString) fetchPlans(dateString);
    }

    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                 <div className="flex items-center justify-between">
                    <PageHeader
                        title="Dispatch Dashboard"
                        description="Create and manage dispatch plans for each day."
                    />
                     <Button asChild onClick={() => setIsNavigating(true)}>
                        <Link href="/dispatch/new">
                            <PlusCircle className="mr-2 h-4 w-4" />
                            New Dispatch Plan
                        </Link>
                    </Button>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-1">
                        <Card>
                            <CardContent className="p-0 flex justify-center">
                                <Calendar
                                    mode="single"
                                    selected={selectedDate}
                                    onSelect={handleDateSelect}
                                    disabled={(date) => isAfter(date, startOfTomorrow())}
                                    captionLayout="dropdown-nav"
                                    fromYear={2010}
                                    toYear={new Date().getFullYear() + 1}
                                />
                            </CardContent>
                        </Card>
                    </div>

                     <div className="md:col-span-2 space-y-4">
                        {loading ? (
                            <div className="flex justify-center items-center h-48"><Loader2 className="h-8 w-8 animate-spin" /></div>
                        ) : dispatchPlans.length > 0 ? (
                            dispatchPlans.map(plan => (
                                <DispatchPlanCard key={plan.id} plan={plan} onPlanChange={handlePlanChange} />
                            ))
                        ) : (
                            <Card>
                                <CardContent className="p-8 text-center text-muted-foreground">
                                    No dispatch plans for {selectedDate ? format(selectedDate, 'PPP') : 'this date'}.
                                </CardContent>
                            </Card>
                        )}
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
