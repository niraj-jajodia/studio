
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
import { Loader2, Upload, FileText, Download, CheckCircle, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getProductionReports, uploadProductionReport } from "@/data/production-reports-data";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";

type ReportInfo = {
  date: string;
  url: string;
  name: string;
};

export default function ProductionReportPage() {
  const { toast } = useToast();
  const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(new Date());
  const [reports, setReports] = React.useState<Record<string, ReportInfo>>({});
  const [file, setFile] = React.useState<File | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [loadingReports, setLoadingReports] = React.useState(true);

  const selectedDateString = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";
  const reportForSelectedDate = reports[selectedDateString];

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

  const DayWithDot = ({ date, children }: { date: Date, children: React.ReactNode }) => {
    const dateString = format(date, "yyyy-MM-dd");
    const hasReport = !!reports[dateString];
    return (
      <div className="relative">
        {children}
        {hasReport && <div className="absolute bottom-1 left-1/2 transform -translate-x-1/2 w-1.5 h-1.5 bg-primary rounded-full" />}
      </div>
    );
  };

  return (
    <MainLayout>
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
                className="w-full max-w-sm"
                disabled={loadingReports}
                components={{
                    Day: ({ date, ...props }) => {
                       const dateString = format(date, "yyyy-MM-dd");
                       const hasReport = !!reports[dateString];
                       return (
                           <div className="relative">
                               {props.children}
                               {hasReport && <div className="absolute bottom-1.5 left-1/2 transform -translate-x-1/2 w-1.5 h-1.5 bg-primary rounded-full" />}
                           </div>
                       )
                   }
                }}
            />
          </CardContent>
        </Card>
        <Card>
            <CardHeader>
                <CardTitle>Report for {selectedDate ? format(selectedDate, 'PPP') : '...'}</CardTitle>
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
                               <Link href={reportForSelectedDate.url} target="_blank" rel="noopener noreferrer">
                                   <FileText />
                                   <span>View Report</span>
                               </Link>
                           </Button>
                           <Button asChild variant="outline" className="flex-1">
                               <Link href={reportForSelectedDate.url} download={reportForSelectedDate.name}>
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
      </div>
    </MainLayout>
  );
}
