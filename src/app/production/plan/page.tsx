
"use client";

import * as React from "react";
import { format, isAfter, startOfTomorrow } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Flame, Layers, Package, ChevronRight, PowerOff, Loader2, Beaker, Snowflake, ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { getProductionReports, ReportInfo, setProductionShutdownStatus } from "@/data/production-reports-data";
import { getProductionPlanDates, freezeDay, unfreezeDay } from "@/data/production-plan-data";
import { useToast } from "@/hooks/use-toast";
import { Attachments } from "@/components/production/attachments";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/auth-context";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Input } from "@/components/ui/input";
import Link from "next/link";

const productionSections = [
  {
    title: "Dryer",
    icon: Flame,
    link: "/production/plan/dryer",
    disabled: false,
    isModal: false,
  },
  {
    title: "Press 1",
    icon: Layers,
    link: "/production/plan/press-1",
    disabled: false,
    isModal: false,
  },
  {
    title: "Press 2",
    icon: Layers,
    link: "/production/plan/press-2",
    disabled: false,
    isModal: false
  },
   {
    title: "Kettle",
    icon: Beaker,
    link: "/production/plan/kettle",
    disabled: false,
    isModal: false,
  },
  {
    title: "Packing Machine",
    icon: Package,
    link: "/production/plan/packing",
    disabled: false,
    isModal: false,
  },
];


export default function ProductionPlanPage() {
    const router = useRouter();
    const { toast } = useToast();
    const { userDetails, setIsNavigating } = useAuth();
    const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(new Date());
    const [reports, setReports] = React.useState<Record<string, ReportInfo>>({});
    const [planDates, setPlanDates] = React.useState<Record<string, boolean>>({});
    const [loadingReports, setLoadingReports] = React.useState(true);
    const [isShutdownModalOpen, setIsShutdownModalOpen] = React.useState(false);
    const [isFreezeAlertOpen, setIsFreezeAlertOpen] = React.useState(false);
    const [isUnfreezeAlertOpen, setIsUnfreezeAlertOpen] = React.useState(false);
    const [shutdownReason, setShutdownReason] = React.useState("");
    const [loading, setLoading] = React.useState(false);

    const isAdmin = userDetails?.role === 'Admin';
    const dateString = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";
    const reportForSelectedDate = reports[dateString];
    const isShutdown = reportForSelectedDate?.status === 'shutdown';
    const isFrozen = !!reportForSelectedDate?.isFrozen;


    const fetchReportsAndPlans = React.useCallback(async () => {
        setLoadingReports(true);
        try {
            const [fetchedReports, fetchedPlanDates] = await Promise.all([
                getProductionReports(),
                getProductionPlanDates()
            ]);
            setReports(fetchedReports);
            setPlanDates(fetchedPlanDates);
        } catch (error) {
            toast({ title: "Error", description: "Could not load report and plan data.", variant: "destructive" });
        } finally {
            setLoadingReports(false);
        }
    }, [toast]);

    React.useEffect(() => {
        fetchReportsAndPlans();
    }, [fetchReportsAndPlans]);

    const handleDateSelect = (date: Date | undefined) => {
        setSelectedDate(date);
    }
    
    const handleSectionClick = (link: string, isModal: boolean) => {
        if (isShutdown && !isFrozen) return; // Allow navigation if frozen but not if just shutdown
        if (isModal) {
            // Placeholder for future modal sections
        } else if (link !== "#" && selectedDate) {
            setIsNavigating(true);
            router.push(`${link}?date=${dateString}`);
        }
    }

    const datesWithPlan = React.useMemo(() => {
        return Object.keys(planDates).map(dateStr => new Date(new Date(dateStr).setHours(0, 0, 0, 0)));
    }, [planDates]);

    const datesWithReports = React.useMemo(() => {
        return Object.entries(reports)
            .filter(([, info]) => (info.attachments && Object.keys(info.attachments).length > 0) || info.url)
            .map(([dateStr]) => new Date(new Date(dateStr).setHours(0,0,0,0)));
    }, [reports]);

    const datesWithShutdown = React.useMemo(() => {
        return Object.entries(reports)
            .filter(([, info]) => info.status === 'shutdown')
            .map(([dateStr]) => new Date(new Date(dateStr).setHours(0,0,0,0)));
    }, [reports]);

    const handleShutdownToggle = async (checked: boolean) => {
        if (!selectedDate || isFrozen) return;

        if (checked) {
            // Open modal to get reason
            setShutdownReason("");
            setIsShutdownModalOpen(true);
        } else {
            // Un-checking shutdown
            setLoading(true);
            try {
                await setProductionShutdownStatus(selectedDate, false);
                toast({
                title: "Production status updated",
                description: "Date marked as active.",
                });
                fetchReportsAndPlans();
            } catch (error: any) {
                toast({ title: "Update Failed", description: error.message, variant: "destructive" });
            } finally {
                setLoading(false);
            }
        }
    };
    
    const handleFreezeToggle = (checked: boolean) => {
        if (checked) {
            setIsFreezeAlertOpen(true);
        } else {
            setIsUnfreezeAlertOpen(true);
        }
    };
    
    const handleConfirmFreeze = async () => {
        if (!dateString) return;
        setLoading(true);
        setIsFreezeAlertOpen(false);
        try {
            await freezeDay(dateString);
            toast({ title: "Day Frozen", description: "The production plan and reports for this day are now locked."});
            fetchReportsAndPlans();
        } catch (error: any) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const handleConfirmUnfreeze = async () => {
        if (!dateString) return;
        setLoading(true);
        setIsUnfreezeAlertOpen(false);
        try {
            await unfreezeDay(dateString);
            toast({ title: "Day Unfrozen", description: "Records for this day are now editable." });
            fetchReportsAndPlans();
        } catch (error: any) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const handleConfirmShutdown = async () => {
        if (!selectedDate) return;
        setLoading(true);
        setIsShutdownModalOpen(false);
        try {
            await setProductionShutdownStatus(selectedDate, true, shutdownReason);
            toast({
                title: `Production status updated`,
                description: `Date marked as shut down.`,
            });
            fetchReportsAndPlans();
        } catch (error: any) {
            toast({ title: "Update Failed", description: error.message, variant: "destructive"});
        } finally {
            setLoading(false);
        }
    }


    return (
        <MainLayout>
             <AlertDialog open={isFreezeAlertOpen} onOpenChange={setIsFreezeAlertOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure you want to freeze this day?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will lock all production plans and reports for {selectedDate ? format(selectedDate, 'PPP') : ''}. You will not be able to make any more changes. This action will also release any unused blocked stock back into the inventory. This cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleConfirmFreeze} className="bg-destructive hover:bg-destructive/90">Freeze Day</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <AlertDialog open={isUnfreezeAlertOpen} onOpenChange={setIsUnfreezeAlertOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure you want to unfreeze this day?</AlertDialogTitle>
                        <AlertDialogDescription>
                           This will unlock all records for {selectedDate ? format(selectedDate, 'PPP') : ''}, allowing edits. This action will NOT revert any inventory changes made during the freeze process.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleConfirmUnfreeze}>Unfreeze</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
             <Dialog open={isShutdownModalOpen} onOpenChange={setIsShutdownModalOpen}>
                <DialogContent>
                <DialogHeader>
                    <DialogTitle>Reason for Shutdown</DialogTitle>
                    <DialogDescription>
                    Please provide a reason why production is shut down for {selectedDate ? format(selectedDate, 'PPP') : ''}.
                    </DialogDescription>
                </DialogHeader>
                <Textarea 
                    placeholder="e.g. Machine maintenance, holiday, etc."
                    value={shutdownReason}
                    onChange={(e) => setShutdownReason(e.target.value)}
                />
                <DialogFooter>
                    <Button variant="outline" onClick={() => setIsShutdownModalOpen(false)}>Cancel</Button>
                    <Button onClick={handleConfirmShutdown}>Save Reason</Button>
                </DialogFooter>
                </DialogContent>
            </Dialog>
            <div className="flex items-center justify-between">
                <PageHeader
                    title="Production Plan"
                    description="Select a date and a section to view or create a production plan."
                />
                 <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                    <Link href="/production/dashboard">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to Dashboard
                    </Link>
                </Button>
            </div>
            <div className="flex flex-col gap-4 mt-4">
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                    <div className="space-y-4">
                        <Card>
                            <CardContent className="p-0 flex justify-center">
                                <Calendar
                                    mode="single"
                                    selected={selectedDate}
                                    onSelect={handleDateSelect}
                                    disabled={(date) => isAfter(date, startOfTomorrow()) || loadingReports || loading}
                                    loading={loadingReports}
                                    modifiers={{ hasPlan: datesWithPlan, hasReport: datesWithReports, hasShutdown: datesWithShutdown }}
                                    modifiersClassNames={{ hasPlan: 'has-plan', hasReport: 'has-report', hasShutdown: 'has-shutdown' }}
                                    captionLayout="dropdown"
                                    fromYear={2010}
                                    toYear={new Date().getFullYear() + 1}
                                />
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between">
                                <div>
                                    <CardTitle>Production Status</CardTitle>
                                    <CardDescription>
                                        {selectedDate ? format(selectedDate, 'PPP') : '...'}
                                    </CardDescription>
                                </div>
                                <div className="flex items-center space-x-2">
                                    <Label htmlFor="shutdown-switch" className="text-sm font-medium text-destructive">
                                        Shut Down
                                    </Label>
                                    <Switch
                                        id="shutdown-switch"
                                        checked={isShutdown}
                                        onCheckedChange={handleShutdownToggle}
                                        disabled={!selectedDate || loading || isFrozen}
                                    />
                                </div>
                            </CardHeader>
                            {isShutdown && !isFrozen && (
                            <CardContent>
                                <div className="flex flex-col items-center justify-center text-center gap-4 p-8 rounded-lg bg-muted/50 border border-dashed">
                                    <PowerOff className="h-10 w-10 text-destructive" />
                                    <h3 className="font-bold">Production was Shut Down</h3>
                                    {reportForSelectedDate?.shutdownReason && (
                                        <p className="text-sm text-muted-foreground">Reason: <span className="font-medium text-foreground">{reportForSelectedDate.shutdownReason}</span></p>
                                    )}
                                </div>
                            </CardContent>
                            )}
                        </Card>
                         {isAdmin && selectedDate && (
                            <Card>
                                <CardHeader className="flex flex-row items-center justify-between">
                                    <CardTitle>Admin Actions</CardTitle>
                                    <div className="flex items-center space-x-2">
                                        <Label htmlFor="freeze-switch" className={isFrozen ? "text-blue-600" : "text-destructive"}>
                                            {isFrozen ? "Day is Frozen" : "Freeze Day"}
                                        </Label>
                                        <Switch
                                            id="freeze-switch"
                                            checked={isFrozen}
                                            onCheckedChange={handleFreezeToggle}
                                            disabled={loading}
                                        />
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <p className="text-xs text-muted-foreground">
                                        {isFrozen
                                            ? "Unfreeze to allow edits. This will not revert inventory changes."
                                            : "Freezing locks all plans and reports for this day and releases unused stock."}
                                    </p>
                                </CardContent>
                            </Card>
                        )}
                    </div>

                    <div className="space-y-4">
                        <div className="space-y-4">
                            <Card>
                                <CardHeader>
                                    <CardTitle>Plan for {selectedDate ? format(selectedDate, 'PPP') : '...'}</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-2">
                                    {productionSections.map((section) => (
                                        <button 
                                            key={section.title}
                                            onClick={() => handleSectionClick(section.link, !!section.isModal)} 
                                            disabled={section.disabled || !selectedDate || (isShutdown && !isFrozen)}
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
                            {selectedDate && <Attachments selectedDate={selectedDate} type="plan" isFrozen={isFrozen} />}
                        </div>
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
