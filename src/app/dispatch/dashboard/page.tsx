

"use client";

import * as React from "react";
import { format, isAfter, startOfTomorrow } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, PlusCircle, Filter, ArrowLeft } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import Link from "next/link";
import { DispatchPlan } from "@/lib/types";
import { getDispatchPlansForDate, getDispatchPlanDates } from "@/data/dispatch-data";
import { DispatchPlanCard } from "@/components/dispatch/dispatch-plan-card";
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DispatchFilters, DispatchFilterValues } from "@/components/dispatch/dispatch-filter";

function useDateFromQuery() {
    const searchParams = useSearchParams();
    const dateParam = searchParams.get('date');
    if (dateParam) {
        const date = new Date(dateParam);
        if (!isNaN(date.getTime())) {
            return date;
        }
    }
    return new Date();
}

export default function DispatchDashboardPage() {
    const router = useRouter();
    const { toast } = useToast();
    const { setIsNavigating } = useAuth();
    const initialDate = useDateFromQuery();
    const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(initialDate);
    const [loading, setLoading] = React.useState(false);
    const [dispatchPlans, setDispatchPlans] = React.useState<DispatchPlan[]>([]);
    const [planDates, setPlanDates] = React.useState<Record<string, boolean>>({});
    const [loadingPlans, setLoadingPlans] = React.useState(true);

    const [filters, setFilters] = React.useState<DispatchFilterValues>({
        vehicleNumber: "",
        status: "all",
        invoiceNumber: "",
        customerName: ""
    });
    const [isFilterModalOpen, setIsFilterModalOpen] = React.useState(false);
    const dateString = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";
    
    React.useEffect(() => {
        const fetchPlanDates = async () => {
            setLoadingPlans(true);
            const dates = await getDispatchPlanDates();
            setPlanDates(dates);
            setLoadingPlans(false);
        };
        fetchPlanDates();
    }, []);
    
    const fetchPlansForDate = React.useCallback(async (date: string) => {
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
            fetchPlansForDate(dateString);
        }
    }, [dateString, fetchPlansForDate]);

    const handleDateSelect = (date: Date | undefined) => {
        setSelectedDate(date);
    }
    
    const handlePlanChange = () => {
        if(dateString) fetchPlansForDate(dateString);
        // Also refetch all plan dates in case a new day's plan was added
        getDispatchPlanDates().then(setPlanDates);
    }

    const filteredPlans = React.useMemo(() => {
        return dispatchPlans.filter(plan => {
            if (filters.vehicleNumber && !plan.vehicleNumber.toLowerCase().includes(filters.vehicleNumber.toLowerCase())) {
                return false;
            }
            if (filters.status !== 'all' && plan.status !== filters.status) {
                return false;
            }
            if (filters.invoiceNumber && !(plan.invoiceNumbers || []).some(inv => inv.toLowerCase().includes(filters.invoiceNumber.toLowerCase()))) {
                return false;
            }
            if (filters.customerName && !plan.items.some(item => item.customerName.toLowerCase().includes(filters.customerName.toLowerCase()))) {
                return false;
            }
            return true;
        });
    }, [dispatchPlans, filters]);
    
    const handleApplyFilters = (newFilters: DispatchFilterValues) => {
        setFilters(newFilters);
        setIsFilterModalOpen(false);
    }
    
    const handleResetFilters = () => {
        setFilters({ vehicleNumber: "", status: "all", invoiceNumber: "", customerName: "" });
        setIsFilterModalOpen(false);
    }

    const datesWithPlan = React.useMemo(() => {
        return Object.keys(planDates).map(dateStr => new Date(new Date(dateStr).setHours(0, 0, 0, 0)));
    }, [planDates]);

    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                 <div className="flex items-center justify-between">
                    <PageHeader
                        title="Dispatch Dashboard"
                        description="Create and manage dispatch plans for each day."
                    />
                    <div className="flex items-center gap-2">
                         <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href="/">
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back to Home
                            </Link>
                        </Button>
                         <Dialog open={isFilterModalOpen} onOpenChange={setIsFilterModalOpen}>
                            <DialogTrigger asChild>
                                <Button variant="outline" size="icon">
                                    <Filter className="h-4 w-4"/>
                                    <span className="sr-only">Filter Plans</span>
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Filter Dispatch Plans</DialogTitle>
                                </DialogHeader>
                                <DispatchFilters 
                                    initialFilters={filters}
                                    onApply={handleApplyFilters}
                                    onReset={handleResetFilters}
                                    onCancel={() => setIsFilterModalOpen(false)}
                                />
                            </DialogContent>
                        </Dialog>
                         <Button asChild onClick={() => setIsNavigating(true)}>
                            <Link href={`/dispatch/new?date=${dateString}`}>
                                <PlusCircle className="mr-2 h-4 w-4" />
                                New Dispatch Plan
                            </Link>
                        </Button>
                    </div>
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
                                    modifiers={{ hasPlan: datesWithPlan }}
                                    modifiersClassNames={{ hasPlan: 'has-dispatch-plan' }}
                                    captionLayout="dropdown"
                                    fromYear={2010}
                                    toYear={new Date().getFullYear() + 1}
                                />
                            </CardContent>
                        </Card>
                    </div>

                     <div className="md:col-span-2 space-y-4">
                        {loading ? (
                            <div className="flex justify-center items-center h-48"><Loader2 className="h-8 w-8 animate-spin" /></div>
                        ) : filteredPlans.length > 0 ? (
                            filteredPlans.map(plan => (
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

