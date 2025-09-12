
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, Trash2, FileSpreadsheet, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { Order, OrderItem, PackingPlanEntry, ProductConfig } from "@/lib/types";
import { getOrdersFirebase, getProductConfig } from "@/data/firebase-data";
import { addPackingPlanEntry, getPackingPlanEntries, deletePackingPlanEntry, getPress1PlanEntries, getPress2PlanEntries } from "@/data/production-plan-data";
import { getProductionReports } from "@/data/production-reports-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format, parseISO } from "date-fns";
import { useSearchParams, useRouter } from "next/navigation";
import { ItemSelectionCard as PressItemSelectionCard } from "@/components/production/press/item-selection-card"; // Reuse for item selection logic
import { PackingItemSelectionCard } from "@/components/production/packing/packing-item-selection-card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

function ErrorDetailModal({ error, onClose }: { error: string | null; onClose: () => void }) {
    if (!error) return null;
    return (
        <Dialog open={!!error} onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <AlertTriangle className="text-destructive" />
                        An Error Occurred
                    </DialogTitle>
                    <DialogDescription>
                        There was an issue loading the data for the packing plan. Please see the technical details below.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 my-4 bg-muted text-muted-foreground p-4 rounded-lg text-sm font-mono overflow-y-auto max-h-60">
                    <p className="font-bold text-foreground">Error Details:</p>
                    <p>{error}</p>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export default function PackingPlanClientPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const router = useRouter();
    const searchParams = useSearchParams();

    const [loading, setLoading] = React.useState(true);
    const [error, setError] = React.useState<string | null>(null);
    const [isFrozen, setIsFrozen] = React.useState(false);
    const [plannedItems, setPlannedItems] = React.useState<PackingPlanEntry[]>([]);
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const fetchInitialData = React.useCallback(async () => {
        if (!dateParam) {
            toast({ title: "Error", description: "Date not specified.", variant: "destructive" });
            router.push("/production/plan");
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const [allOrders, allReports, pConfig, packingItems, press1ItemsData, press2ItemsData] = await Promise.all([
                getOrdersFirebase(),
                getProductionReports(),
                getProductConfig(),
                getPackingPlanEntries(dateParam),
                getPress1PlanEntries(dateParam),
                getPress2PlanEntries(dateParam),
            ]);

            setIsFrozen(!!allReports[dateParam]?.isFrozen);
            setPlannedItems(packingItems);
            setProductConfig(pConfig);

            const allPressItems = [...Object.values(press1ItemsData), ...Object.values(press2ItemsData)];
            const allPlannedItems = [...allPressItems, ...packingItems];
            
            const plannedQtyMap = allPlannedItems.reduce((acc, entry) => {
                acc[entry.item.id] = (acc[entry.item.id] || 0) + entry.plannedQuantity;
                return acc;
            }, {} as Record<string, number>);

            const activeOrders = allOrders
                .filter(o => o.status === 'active' || o.status === 'completed')
                .map(order => ({
                    ...order,
                    items: order.items.map(item => ({
                        ...item,
                        remainingqty: item.quantity - (plannedQtyMap[item.id] || 0)
                    }))
                }));
            
            setOrders(activeOrders);

        } catch (error: any) {
            console.error("Failed to load data.", error);
            setError(error.message || "An unknown error occurred while loading data.");
        } finally {
            setLoading(false);
        }
    }, [toast, router, dateParam]);

    React.useEffect(() => {
        fetchInitialData();
    }, [fetchInitialData]);

    const handleAddItemToPlan = async (data: any) => {
        if (!dateParam) return;
        try {
            await addPackingPlanEntry(dateParam, data);
            toast({ title: "Item Added", description: "Item added to the packing plan." });
            fetchInitialData();
        } catch (e: any) {
            setError(e.message || "Failed to add item.");
        }
    };
    
    const handleDeleteEntry = async (entryId: string) => {
        if (!dateParam) return;
        try {
            await deletePackingPlanEntry(dateParam, entryId);
            toast({ title: "Entry Deleted", description: "The item has been removed from the plan." });
            fetchInitialData();
        } catch (error: any) {
            setError(error.message || "Could not delete plan entry.");
        }
    };
    
    const handleGeneratePdf = () => {
        const doc = new jsPDF({ orientation: "landscape" });
        doc.setFontSize(16);
        doc.text("Packing Production Plan", 14, 15);
        doc.setFontSize(10);
        doc.text(`Date: ${format(selectedDate, 'PPP')}`, 14, 22);

        const tableColumn = ["Customer Name", "Order Date", "Item", "Side 1 PVC", "Side 2 PVC", "Planned Qty"];
        const tableRows: any[][] = [];
        let totalQuantity = 0;

        plannedItems.forEach(entry => {
            totalQuantity += entry.plannedQuantity;
            const itemDescription = `${entry.item.boardType} ${entry.item.thickness}mm ${entry.item.size}ft`;

            tableRows.push([
                entry.customerName,
                format(new Date(entry.order?.createdAt || Date.now()), 'PP'),
                itemDescription,
                entry.side1Pvc || 'N/A',
                entry.side2Pvc || 'N/A',
                { content: entry.plannedQuantity.toLocaleString(), styles: { halign: 'right' } }
            ]);
        });
        
        autoTable(doc, {
            head: [tableColumn],
            body: tableRows,
            startY: 30,
            foot: [['Total', '', '', '', '', { content: totalQuantity.toLocaleString(), styles: { halign: 'right' } }]],
            footStyles: { fontStyle: 'bold', fillColor: [230, 230, 230], textColor: 20 },
            headStyles: { fillColor: [41, 128, 185] },
        });

        doc.save(`Packing_Plan_${dateParam}.pdf`);
    };

  return (
    <MainLayout>
        <ErrorDetailModal error={error} onClose={() => setError(null)} />

      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <PageHeader
            title="Packing Production Plan"
            description={`Manage items planned for packing on ${format(selectedDate, 'PPP')}.`}
          />
          <div className="flex gap-2">
            <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
              <Link href={`/production/plan?date=${dateParam}`}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Link>
            </Button>
            <Button size="sm" variant="outline" onClick={handleGeneratePdf} disabled={plannedItems.length === 0}>
                <FileSpreadsheet className="mr-2 h-4 w-4" />
                Generate PDF
            </Button>
          </div>
        </div>

        <PackingItemSelectionCard
            orders={orders}
            productConfig={productConfig}
            onAddItem={handleAddItemToPlan}
            disabled={loading || isFrozen}
        />

        <Card>
            <CardHeader>
                <CardTitle>Planned for Today</CardTitle>
                <CardDescription>Items already scheduled for Packing on {format(selectedDate, 'PPP')}.</CardDescription>
            </CardHeader>
            <CardContent>
               {loading ? (
                     <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                ) : plannedItems.length > 0 ? (
                     <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Customer</TableHead>
                                <TableHead>Item Details</TableHead>
                                <TableHead>Side 1 PVC</TableHead>
                                <TableHead>Side 2 PVC</TableHead>
                                <TableHead className="text-right">Planned Qty</TableHead>
                                {!isFrozen && <TableHead className="w-[50px]"></TableHead>}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {plannedItems.map(entry => (
                                <TableRow key={entry.id}>
                                    <TableCell className="font-medium">{entry.customerName}</TableCell>
                                    <TableCell>
                                        <div className="font-medium">{entry.item.boardType} {entry.item.thickness}mm {entry.item.size}ft</div>
                                        <div className="text-muted-foreground text-xs">{entry.item.lamination} - {entry.item.side1Design}{entry.item.side2Design && ` / ${entry.item.side2Design}`}</div>
                                    </TableCell>
                                    <TableCell>{entry.side1Pvc || 'N/A'}</TableCell>
                                    <TableCell>{entry.side2Pvc || 'N/A'}</TableCell>
                                    <TableCell className="text-right font-bold">{entry.plannedQuantity.toLocaleString()}</TableCell>
                                    {!isFrozen && (
                                    <TableCell>
                                         <Button variant="ghost" size="icon" onClick={() => handleDeleteEntry(entry.id)}>
                                            <Trash2 className="h-4 w-4 text-destructive" />
                                        </Button>
                                    </TableCell>
                                    )}
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                ) : (
                     <div className="text-center text-muted-foreground py-8">No items planned for Packing on this date.</div>
                )}
            </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
