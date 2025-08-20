
"use client";

import * as React from "react";
import { format, isAfter, startOfTomorrow } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Flame, Layers, Package, ChevronRight, PowerOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getProductionReports, ReportInfo } from "@/data/production-reports-data";
import { useToast } from "@/hooks/use-toast";
import { Attachments } from "@/components/production/attachments";


const productionSections = [
  {
    title: "Dryer",
    icon: Flame,
    link: "/production/plan/dryer",
    disabled: false,
  },
  {
    title: "Press 1",
    icon: Layers,
    link: "#",
    disabled: true
  },
  {
    title: "Press 2",
    icon: Layers,
    link: "#",
    disabled: true
  },
  {
    title: "Packing Machine",
    icon: Package,
    link: "#",
    disabled: true
  },
];


export default function ProductionPlanPage() {
    const router = useRouter();
    const { toast } = useToast();
    const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(new Date());
    const [reports, setReports] = React.useState<Record<string, ReportInfo>>({});
    const [loadingReports, setLoadingReports] = React.useState(true);

    const dateString = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";
    const reportForSelectedDate = reports[dateString];
    const isShutdown = reportForSelectedDate?.status === 'shutdown';


    const fetchReports = React.useCallback(async () => {
        setLoadingReports(true);
        try {
            const fetchedReports = await getProductionReports();
            setReports(fetchedReports);
        } catch (error) {
            toast({ title: "Error", description: "Could not load report data.", variant: "destructive" });
        } finally {
            setLoadingReports(false);
        }
    }, [toast]);

    React.useEffect(() => {
        fetchReports();
    }, [fetchReports]);

    const handleDateSelect = (date: Date | undefined) => {
        setSelectedDate(date);
    }
    
    const handleSectionClick = (link: string) => {
        if (link === "#" || !selectedDate || isShutdown) return;
        router.push(`${link}?date=${dateString}`);
    }

    const datesWithShutdown = React.useMemo(() => {
        return Object.entries(reports)
            .filter(([, info]) => info.status === 'shutdown')
            .map(([dateStr]) => new Date(new Date(dateStr).setHours(0,0,0,0)));
    }, [reports]);

    return (
        <MainLayout>
        <PageHeader
            title="Production Plan"
            description="Select a date and a section to view or create a production plan."
        />
        <div className="grid grid-cols-1 gap-4 mt-4">
            <Card>
                <CardContent className="p-0">
                    <Calendar
                        mode="single"
                        selected={selectedDate}
                        onSelect={handleDateSelect}
                        className="w-full"
                        disabled={(date) => isAfter(date, startOfTomorrow()) || loadingReports}
                        loading={loadingReports}
                        modifiers={{ hasShutdown: datesWithShutdown }}
                        modifiersClassNames={{ hasShutdown: 'has-shutdown' }}
                    />
                </CardContent>
            </Card>

            {isShutdown && (
                 <Card>
                    <CardHeader>
                        <CardTitle>Production Shut Down on {selectedDate ? format(selectedDate, 'PPP') : '...'}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex flex-col items-center justify-center text-center gap-4 p-4 rounded-lg bg-muted/50 border border-dashed">
                            <PowerOff className="h-10 w-10 text-destructive" />
                            <h3 className="font-bold">This day is marked as a non-production day.</h3>
                            {reportForSelectedDate?.shutdownReason && (
                                <p className="text-sm text-muted-foreground">Reason: <span className="font-medium text-foreground">{reportForSelectedDate.shutdownReason}</span></p>
                            )}
                            <p className="text-sm text-muted-foreground">You can manage shutdown status from the Production Report screen.</p>
                        </div>
                    </CardContent>
                </Card>
            )}

            {!isShutdown && (
                <>
                    <Card>
                        <CardHeader>
                            <CardTitle>Plan for {selectedDate ? format(selectedDate, 'PPP') : '...'}</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            {productionSections.map((section) => (
                                <button 
                                    key={section.title}
                                    onClick={() => handleSectionClick(section.link)} 
                                    disabled={section.disabled || !selectedDate}
                                    className="w-full"
                                >
                                    <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 disabled:bg-muted/50 disabled:cursor-not-allowed">
                                        <div className="flex items-center gap-4">
                                            <section.icon className="h-6 w-6 text-primary" />
                                            <div>
                                                <p className="font-semibold">{section.title}</p>
                                            </div>
                                        </div>
                                        <ChevronRight className="h-5 w-5 text-muted-foreground" />
                                    </div>
                                </button>
                            ))}
                        </CardContent>
                    </Card>
                    {selectedDate && <Attachments selectedDate={selectedDate} />}
                </>
            )}
        </div>
        </MainLayout>
    );
}
