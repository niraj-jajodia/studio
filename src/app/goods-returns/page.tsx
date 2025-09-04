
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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";
import { Label } from "@/components/ui/label";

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
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [returns, setReturns] = React.useState<GoodsReturn[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  
  // Modal-specific state
  const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
  const [returnQuantities, setReturnQuantities] = React.useState<Record<string, number>>({});
  const [isOrderPopoverOpen, setOrderPopoverOpen] = React.useState(false);


  const fetchInitialData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [dispatchedOrders, allReturns] = await Promise.all([
        getOrdersFirebase(),
        getGoodsReturns()
      ]);
      setOrders(dispatchedOrders.filter(o => o.status === 'dispatched'));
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
  
  const handleOpenModal = () => {
    // Reset modal state when opening
    setSelectedOrder(null);
    setReturnQuantities({});
    setIsModalOpen(true);
  }

  const handleReturnQuantityChange = (itemId: string, quantity: string) => {
    const numQuantity = Number(quantity);
    setReturnQuantities(prev => ({
        ...prev,
        [itemId]: isNaN(numQuantity) ? 0 : numQuantity,
    }));
  };

  const handleRecordReturns = async () => {
    if (!selectedOrder) return;
    
    const returnsToProcess = Object.entries(returnQuantities)
        .filter(([, qty]) => qty > 0)
        .map(([itemId, qty]) => {
            const item = selectedOrder.items.find(i => i.id === itemId);
            if (!item) return null;
            if (qty > item.quantity) {
                toast({ title: "Invalid Quantity", description: `Return quantity for ${item.boardType} cannot exceed dispatched quantity of ${item.quantity}.`, variant: "destructive" });
                return 'error';
            }
            return { item, qty };
        });

    if (returnsToProcess.some(r => r === 'error')) {
        return; // Stop if any item has invalid quantity
    }
        
    const validReturns = returnsToProcess.filter(Boolean) as { item: OrderItem; qty: number }[];

    if (validReturns.length === 0) {
        toast({ title: "No quantity entered", description: "Please enter a return quantity for at least one item.", variant: "destructive" });
        return;
    }
    
    setIsSubmitting(true);
    try {
      for (const { item, qty } of validReturns) {
        await addGoodsReturn({
            orderId: selectedOrder.id,
            customerName: selectedOrder.customerName,
            item: item,
            returnQuantity: qty,
            returnDate: new Date().toISOString(),
        });
      }
      
      toast({ title: "Success", description: "Goods returns have been recorded." });
      setIsModalOpen(false); // Close modal on success
      fetchInitialData(); // Refresh history
      
    } catch (error) {
        toast({ title: "Error", description: "Failed to record goods returns.", variant: "destructive" });
    } finally {
        setIsSubmitting(false);
    }
  };


  return (
    <MainLayout>
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add Goods Return</DialogTitle>
            <DialogDescription>Select an order and enter the quantity of returned items.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
             <Popover open={isOrderPopoverOpen} onOpenChange={setOrderPopoverOpen}>
              <PopoverTrigger asChild>
                  <Button variant="outline" role="combobox" className={cn("w-full justify-between", !selectedOrder && "text-muted-foreground")}>
                    {selectedOrder ? `#${selectedOrder.id.substring(0,6)}... (${selectedOrder.customerName})` : "Select a dispatched order"}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                <Command><CommandInput placeholder="Search order..." /><CommandList><CommandEmpty>No order found.</CommandEmpty><CommandGroup>
                  {orders.map(order => (
                    <CommandItem value={order.id} key={order.id} onSelect={() => { 
                        setSelectedOrder(order); 
                        setReturnQuantities({}); 
                        setOrderPopoverOpen(false); 
                    }}>
                      <Check className={cn("mr-2 h-4 w-4", order.id === selectedOrder?.id ? "opacity-100" : "opacity-0")} />
                      #{order.id.substring(0,6)}... - {order.customerName}
                    </CommandItem>
                  ))}
                </CommandGroup></CommandList></Command>
              </PopoverContent>
            </Popover>

            {selectedOrder && (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-2">
                     {selectedOrder.items.map(item => (
                        <div key={item.id} className="p-3 border rounded-lg flex items-center justify-between gap-4">
                             <div className="flex-1">
                                <p className="font-semibold">{item.boardType} {item.thickness}mm {item.size}ft</p>
                                <p className="text-sm text-muted-foreground">{getItemDisplayString(item)}</p>
                                <p className="text-xs text-muted-foreground">Dispatched Qty: {item.quantity}</p>
                            </div>
                            <div className="grid gap-1.5 w-32">
                                <Label htmlFor={`return-${item.id}`} className="text-xs">Return Qty</Label>
                                <Input
                                    id={`return-${item.id}`}
                                    type="number"
                                    placeholder="0"
                                    value={returnQuantities[item.id] || ''}
                                    onChange={e => handleReturnQuantityChange(item.id, e.target.value)}
                                    max={item.quantity}
                                />
                            </div>
                        </div>
                     ))}
                </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button onClick={handleRecordReturns} disabled={isSubmitting || !selectedOrder}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Record Returns
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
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
            <Button onClick={handleOpenModal}>
              <PlusCircle className="mr-2 h-4 w-4" />
              Add Return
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
                    <p className="text-sm">Click 'Add Return' to log a returned item.</p>
                </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Return Date</TableHead>
                    <TableHead>Order</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Item Details</TableHead>
                    <TableHead className="text-right">Returned Qty</TableHead>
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
                        <TableCell className="text-right font-medium">{r.returnQuantity}</TableCell>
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
