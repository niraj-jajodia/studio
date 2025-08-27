
"use client";

import * as React from "react";
import { format } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Upload, FileText, Download, CheckCircle, XCircle, PowerOff, Flame, Layers, Package, ChevronRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getProductionReports, uploadProductionReport, setProductionShutdownStatus, ReportInfo } from "@/data/production-reports-data";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "next/navigation";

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
    link: "/production/plan/press-1",
    disabled: false
  },
  {
    title: "Press 2",
    icon: Layers,
    link: "/production/plan/press-2",
    disabled: false
  },
  {
    title: "Packing Machine",
    icon: Package,
    link: "#",
    disabled: true
  },
];


export default function ProductionReportPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(new Date());
  const [reports, setReports] = React.useState<Record<string, ReportInfo>>({});
  const [file, setFile] = React.useState<File | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [loadingReports, setLoadingReports] = React.useState(true);
  const [isShutdownModalOpen, setIsShutdownModalOpen] = React.useState(false);
  const [shutdownReason, setShutdownReason] = React.useState("");

  const selectedDateString = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";
  const reportForSelectedDate = reports[selectedDateString];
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      if (e.target.files[0].type !== "application/pdf") {
        toast({ title: "Invalid File", description: "Please upload a PDF file.", variant: "destructive" });
        return;
      }
      setFile(e.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file || !selectedDate) {
      toast({ title: "No File Selected", description: "Please select a PDF file to upload.", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      await uploadProductionReport(selectedDate, file);
      toast({ title: "Success", description: "Report uploaded successfully." });
      setFile(null);
      fetchReports(); // Refresh the list of reports
    } catch (error) {
      toast({ title: "Upload Failed", description: "There was a problem uploading your report.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleShutdownToggle = async (checked: boolean) => {
    if (!selectedDate) return;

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
        fetchReports();
      } catch (error: any) {
        toast({ title: "Update Failed", description: error.message, variant: "destructive" });
      } finally {
        setLoading(false);
      }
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
        fetchReports();
    } catch (error: any) {
        toast({ title: "Update Failed", description: error.message, variant: "destructive"});
    } finally {
        setLoading(false);
    }
  }

  const handleSectionClick = (link: string) => {
    if (link === "#" || !selectedDate || isShutdown) return;
    router.push(`${link}?date=${selectedDateString}`);
  }

  const datesWithReports = React.useMemo(() => {
      return Object.entries(reports)
        .filter(([, info]) => !!info.url)
        .map(([dateStr]) => new Date(new Date(dateStr).setHours(0,0,0,0)));
  }, [reports]);

  const datesWithShutdown = React.useMemo(() => {
      return Object.entries(reports)
        .filter(([, info]) => info.status === 'shutdown')
        .map(([dateStr]) => new Date(new Date(dateStr).setHours(0,0,0,0)));
  }, [reports]);

  return (
    <MainLayout>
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
        description="Upload and view daily production reports."
      />
      <div className="grid grid-cols-1 gap-4 mt-4">
        <Card>
          <CardContent className="p-0 flex justify-center">
             <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={setSelectedDate}
                disabled={(date) => date > new Date() || loadingReports || loading}
                loading={loadingReports}
                modifiers={{ hasReport: datesWithReports, hasShutdown: datesWithShutdown }}
                modifiersClassNames={{ hasReport: 'has-report', hasShutdown: 'has-shutdown' }}
                captionLayout="dropdown-nav"
                fromYear={2010}
                toYear={new Date().getFullYear()}
            />
          </CardContent>
        </Card>

        <Card>
            <CardHeader>
                <div className="flex justify-between items-start">
                    <div>
                        <CardTitle>Daily Status</CardTitle>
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
                            disabled={!selectedDate || loading || (reportForSelectedDate?.url && !isShutdown) as boolean}
                        />
                    </div>
                </div>
            </CardHeader>
            {isShutdown && (
              <CardContent>
                <div className="flex flex-col items-center justify-center text-center gap-4 p-8 rounded-lg bg-muted/50 border border-dashed">
                    <PowerOff className="h-10 w-10 text-destructive" />
                    <h3 className="font-bold">Production was Shut Down</h3>
                    {reportForSelectedDate?.shutdownReason && (
                          <p className="text-sm text-muted-foreground">Reason: <span className="font-medium text-foreground">{reportForSelectedDate.shutdownReason}</span></p>
                    )}
                    <p className="text-sm text-muted-foreground">Toggle the switch above to change this status.</p>
                </div>
              </CardContent>
            )}
        </Card>

        {!isShutdown &&
          <>
            <Card>
                <CardHeader>
                    <CardTitle>Report for {selectedDate ? format(selectedDate, 'PPP') : '...'}</CardTitle>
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

            <Card>
                <CardHeader>
                  <CardTitle>Daily Report</CardTitle>
                  <CardDescription>
                      {reportForSelectedDate ? `Report "${reportForSelectedDate.name}" is available.` : 'No report uploaded for this date.'}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                    {reportForSelectedDate ? (
                        <div className="flex flex-col gap-4">
                            <div className="flex items-center gap-3 rounded-lg border p-3 bg-muted/30">
                              <CheckCircle className="h-5 w-5 text-green-500" />
                              <p className="text-sm font-medium">Report available</p>
                            </div>
                            <div className="flex gap-2">
                              <Button asChild className="flex-1">
                                  <Link href={reportForSelectedDate.url!} target="_blank" rel="noopener noreferrer">
                                      <FileText />
                                      <span>View Report</span>
                                  </Link>
                              </Button>
                              <Button asChild variant="outline" className="flex-1">
                                  <Link href={reportForSelectedDate.url!} download={reportForSelectedDate.name}>
                                      <Download />
                                      <span>Download</span>
                                  </Link>
                              </Button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-4">
                            <div className="flex items-center gap-3 rounded-lg border p-3 bg-muted/30">
                              <XCircle className="h-5 w-5 text-red-500" />
                              <p className="text-sm font-medium">No report for this date</p>
                            </div>
                            <div className="grid w-full max-w-sm items-center gap-1.5">
                                <Label htmlFor="report-upload">Upload PDF Report</Label>
                                <Input id="report-upload" type="file" accept=".pdf" onChange={handleFileChange} disabled={loading} />
                            </div>
                            {file && <Badge variant="secondary" className="w-fit">{file.name}</Badge>}
                            <Button onClick={handleUpload} disabled={loading || !file}>
                                {loading ? <Loader2 className="animate-spin" /> : <Upload />}
                                <span>Upload Report</span>
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>
          </>
        }
      </div>
    </MainLayout>
  );
}
