
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, FileText } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { RawBoardSupply } from "@/lib/types";
import { getGreenpanelInvoices } from "@/data/inventory-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format, parseISO } from "date-fns";

export default function GreenpanelInvoicesPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const [invoices, setInvoices] = React.useState<RawBoardSupply[]>([]);
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        const fetchInvoices = async () => {
            setLoading(true);
            try {
                const data = await getGreenpanelInvoices();
                setInvoices(data);
            } catch (error) {
                toast({ title: "Error", description: "Failed to load Greenpanel invoices.", variant: "destructive" });
            } finally {
                setLoading(false);
            }
        };
        fetchInvoices();
    }, [toast]);

    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Greenpanel Invoices"
                        description="List of all incoming raw board supplies from Greenpanel."
                    />
                    <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                        <Link href="/accounts/dashboard">
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Accounts
                        </Link>
                    </Button>
                </div>
                <Card>
                    <CardHeader>
                        <CardTitle>Invoice History</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {loading ? (
                            <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                        ) : invoices.length === 0 ? (
                            <div className="text-center p-8 text-muted-foreground">No Greenpanel invoices found.</div>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Receiving Date</TableHead>
                                        <TableHead>Invoice Number</TableHead>
                                        <TableHead>Invoice Date</TableHead>
                                        <TableHead>Vehicle Number</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {invoices.map((invoice) => (
                                        <TableRow key={invoice.id}>
                                            <TableCell>{format(parseISO(invoice.receivingDate), 'PPP')}</TableCell>
                                            <TableCell className="font-medium">{invoice.supplierInvoiceNumber}</TableCell>
                                            <TableCell>{format(parseISO(invoice.supplierInvoiceDate), 'PPP')}</TableCell>
                                            <TableCell>{invoice.vehicleNumber}</TableCell>
                                            <TableCell className="text-right">
                                                {invoice.reportUrl && (
                                                    <Button asChild variant="ghost" size="icon">
                                                        <a href={invoice.reportUrl} target="_blank" rel="noopener noreferrer">
                                                            <FileText className="h-4 w-4" />
                                                        </a>
                                                    </Button>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
