

"use client";

import * as React from "react";
import { format, isAfter, startOfTomorrow } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, PowerOff, Flame, Layers, Package, ChevronRight, Beaker, Snowflake } from "lucide-react";
import { useRouter } from "next/navigation";
import { getProductionReports, ReportInfo, setProductionShutdownStatus } from "@/data/production-reports-data";
import { getProductionPlanDates, freezeDay } from "@/data/production-plan-data";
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

const productionSections = [
  {
    title: "Dryer",
    icon: Flame,
    link: "/production/report/dryer",
  },
  {
    title: "Press 1",
    icon: Layers,
    link: "/production/report/press-1",
  },
  {
    title: "Press 2",
    icon: Layers,
    link: "/production/report/press-2",
  },
   {
    title: "Kettle",
    icon: Beaker,
    link: "/production/report/kettle",
  },
  {
    title: "Packing Machine",
    icon: Package,
    link: "/production/report/packing",
  },
];


export default function ProductionReportPage() {
  const { toast } = useToast();
  const router = useRouter();
  const { userDetails, setIsNavigating } = useAuth();
  const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(new Date());
  const [reports, setReports] = React.useState<Record<string, ReportInfo>>({});
  const [loading, setLoading] = React.useState(false);
  const [loadingReports, setLoadingReports] = React.useState(true);
  const [isShutdownModalOpen, setIsShutdownModalOpen] = React.useState(false);
  const [isFreezeAlertOpen, setIsFreezeAlertOpen] = React.useState(false);
  const [shutdownReason, setShutdownReason] = React.useState("");
  
  const isAdmin = userDetails?.role === 'Admin';
  const dateString = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";
  const reportForSelectedDate = reports[dateString];
  const isShutdown = reportForSelectedDate?.status === 'shutdown';
  const isFrozen = !!reportForSelectedDate?.isFrozen;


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
      if (!selectedDate || isShutdown || isFrozen) return;
      setIsNavigating(true);
      router.push(`${link}?date=${dateString}`);
  }
    
    const handleShutdownToggle = async (checked: boolean) => {
        if (!selectedDate) return;

        if (checked) {
            setShutdownReason("");
            setIsShutdownModalOpen(true);
        } else {
            setLoading(true);
            try {
                await setProductionShutdownStatus(selectedDate, false);
                toast({
                title: "Production status updated",
                description: "Date marked as active.",
                });
                fetchReports();
            } catch (error: any) {
                toast({ title: "Update Failed", description: error.message, variant: "destructive" });
            } finally {
                setLoading(false);
            }
        }
    };
    
    const handleFreezeDay = async () => {
        if (!dateString) return;
        setLoading(true);
        setIsFreezeAlertOpen(false);
        try {
            await freezeDay(dateString);
            toast({ title: "Day Frozen", description: "The production plan and reports for this day are now locked."});
            fetchReports();
        } catch (error: any) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }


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
            fetchReports();
        } catch (error: any) {
            toast({ title: "Update Failed", description: error.message, variant: "destructive"});
        } finally {
            setLoading(false);
        }
    }


  const datesWithReports = React.useMemo(() => {
      return Object.entries(reports)
        .filter(([, info]) => !!info.url || Object.values(info).some(machine => typeof machine === 'object' && machine !== null && Object.keys(machine).length > 0))
        .map(([dateStr]) => new Date(new Date(dateStr).setHours(0,0,0,0)));
  }, [reports]);

  const datesWithShutdown = React.useMemo(() => {
      return Object.entries(reports)
        .filter(([, info]) => info.status === 'shutdown')
        .map(([dateStr]) => new Date(new Date(dateStr).setHours(0,0,0,0)));
  }, [reports]);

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
                        <AlertDialogAction onClick={handleFreezeDay} className="bg-destructive hover:bg-destructive/90">Freeze Day</AlertDialogAction>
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

      <PageHeader
        title="Production Reports"
        description="Select a date and a section to view or add production reports."
      />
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
                      modifiers={{ hasReport: datesWithReports, hasShutdown: datesWithShutdown }}
                      modifiersClassNames={{ hasReport: 'has-report', hasShutdown: 'has-shutdown' }}
                      captionLayout="dropdown"
                      fromYear={2010}
                      toYear={new Date().getFullYear() + 1}
                  />
                </CardContent>
              </Card>
              <Card>
                    <CardHeader>
                        <div className="flex justify-between items-start">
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
                        </div>
                    </CardHeader>
                    {(isShutdown || isFrozen) && (
                    <CardContent>
                        {isFrozen ? (
                             <div className="flex flex-col items-center justify-center text-center gap-4 p-8 rounded-lg bg-blue-500/10 border border-dashed border-blue-500/30">
                                <Snowflake className="h-10 w-10 text-blue-500" />
                                <h3 className="font-bold">Day is Frozen</h3>
                                <p className="text-sm text-muted-foreground">No further changes can be made to the plan or reports for this day.</p>
                            </div>
                        ) : isShutdown ? (
                            <div className="flex flex-col items-center justify-center text-center gap-4 p-8 rounded-lg bg-muted/50 border border-dashed">
                                <PowerOff className="h-10 w-10 text-destructive" />
                                <h3 className="font-bold">Production was Shut Down</h3>
                                {reportForSelectedDate?.shutdownReason && (
                                    <p className="text-sm text-muted-foreground">Reason: <span className="font-medium text-foreground">{reportForSelectedDate.shutdownReason}</span></p>
                                )}
                                <p className="text-sm text-muted-foreground">Toggle the switch above to change this status.</p>
                            </div>
                        ) : null}
                    </CardContent>
                    )}
                </Card>
            </div>

            <div className="space-y-4">
                {!(isShutdown || isFrozen) && (
                    <div className="space-y-4">
                        <Card>
                            <CardHeader>
                                <CardTitle>Log Report for {selectedDate ? format(selectedDate, 'PPP') : '...'}</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-2">
                                {productionSections.map((section) => (
                                    <button 
                                        key={section.title}
                                        onClick={() => handleSectionClick(section.link)} 
                                        disabled={!selectedDate || isFrozen}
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
                        {selectedDate && <Attachments selectedDate={selectedDate} type="report" />}
                    </div>
                )}
                 {isAdmin && !isFrozen && selectedDate && (
                     <Card>
                        <CardHeader>
                            <CardTitle>Admin Actions</CardTitle>
                        </CardHeader>
                        <CardContent>
                             <Button size="sm" variant="destructive" onClick={() => setIsFreezeAlertOpen(true)} disabled={loading || isFrozen}>
                                <Snowflake className="mr-2 h-4 w-4" />
                                Freeze Day
                            </Button>
                        </CardContent>
                    </Card>
                )}
            </div>
        </div>
      </div>
    </MainLayout>
  );
}
