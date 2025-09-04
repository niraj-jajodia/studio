
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, PlusCircle, ChevronsUpDown, Check, Undo2 } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { Order, OrderItem, GoodsReturn } from "@/lib/types";
import { getOrdersFirebase } from "@/data/firebase-data";
import { addGoodsReturn, getGoodsReturns } from "@/data/inventory-data";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";

const getItemDisplayString = (item: OrderItem) => {
    const designs = (item.side1Design && item.side1Design === item.side2Design) 
        ? [item.side1Design] 
        : [item.side1Design, item.side2Design];
        
    const designsString = designs.filter(Boolean).join(' / ');

    return [
        item.lamination,
        designsString,
        item.laminateFinish,
        item.pvc,
    ].filter(Boolean).join(' - ');
};

export default function GoodsReturnsPage() {
  const { setIsNavigating } = useAuth();
  const { toast } = useToast();
  const [returns, setReturns] = React.useState<GoodsReturn[]>([]);
  const [loading, setLoading] = React.useState(true);

  const fetchInitialData = React.useCallback(async () => {
    setLoading(true);
    try {
      const allReturns = await getGoodsReturns();
      setReturns(allReturns);
    } catch (error) {
      toast({ title: "Error", description: "Failed to load data.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  return (
    <MainLayout>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <PageHeader
            title="Goods Returns"
            description="Manage all returned items from dispatched orders."
          />
          <div className="flex gap-2">
            <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
              <Link href="/">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Link>
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Return History</CardTitle>
            <CardDescription>List of all past goods returns.</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
            ) : returns.length === 0 ? (
                <div className="text-center p-8 text-muted-foreground flex flex-col items-center gap-4">
                    <Undo2 className="h-12 w-12 text-muted-foreground" />
                    <h3 className="font-semibold">No Returns Yet</h3>
                    <p className="text-sm">No goods return data found.</p>
                </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Return Date</TableHead>
                    <TableHead>Order</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Item Details</TableHead>
                    <TableHead className="text-right">A-Grade Qty</TableHead>
                    <TableHead className="text-right">B-Grade Qty</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {returns.map(r => {
                    const details = getItemDisplayString(r.item);

                    return (
                      <TableRow key={r.id}>
                        <TableCell>{format(new Date(r.returnDate), 'PPP')}</TableCell>
                        <TableCell>#{r.orderId.substring(0, 6)}...</TableCell>
                        <TableCell>{r.customerName}</TableCell>
                        <TableCell>
                           <div className="font-medium">{r.item.boardType} {r.item.thickness}mm {r.item.size}ft</div>
                           {details && <div className="text-xs text-muted-foreground">{details}</div>}
                        </TableCell>
                        <TableCell className="text-right font-medium">{r.aGradeQuantity || 0}</TableCell>
                        <TableCell className="text-right font-medium text-destructive">{r.bGradeQuantity || 0}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
