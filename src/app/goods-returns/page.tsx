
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
  const [selectedItemId, setSelectedItemId] = React.useState<string | null>(null);
  const [aGradeQuantity, setAGradeQuantity] = React.useState<number | string>("");
  const [bGradeQuantity, setBGradeQuantity] = React.useState<number | string>("");
  const [isOrderPopoverOpen, setOrderPopoverOpen] = React.useState(false);


  const fetchInitialData = React.useCallback(async () => {
    setLoading(true);
    try {
      const dispatchedOrders = await getOrdersFirebase();
      const allReturns = await getGoodsReturns();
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
    setSelectedOrder(null);
    setSelectedItemId(null);
    setAGradeQuantity("");
    setBGradeQuantity("");
    setIsModalOpen(true);
  }
  
  const handleRecordReturns = async () => {
    if (!selectedOrder || !selectedItemId) {
      toast({ title: "Selection Missing", description: "Please select an order and an item to return.", variant: "destructive" });
      return;
    }

    const itemToReturn = selectedOrder.items.find(i => i.id === selectedItemId);
    if (!itemToReturn) {
      toast({ title: "Error", description: "Could not find the selected item.", variant: "destructive" });
      return;
    }

    const aGradeQty = Number(aGradeQuantity) || 0;
    const bGradeQty = Number(bGradeQuantity) || 0;
    const totalReturnQty = aGradeQty + bGradeQty;

    if (totalReturnQty <= 0) {
      toast({ title: "No Quantity Entered", description: "Please enter a quantity for A-Grade or B-Grade returns.", variant: "destructive" });
      return;
    }

    if (totalReturnQty > itemToReturn.quantity) {
      toast({ title: "Invalid Quantity", description: `Total return quantity (${totalReturnQty}) cannot exceed dispatched quantity of ${itemToReturn.quantity}.`, variant: "destructive" });
      return;
    }
    
    setIsSubmitting(true);
    try {
      await addGoodsReturn({
          orderId: selectedOrder.id,
          customerName: selectedOrder.customerName,
          item: itemToReturn,
          returnDate: new Date().toISOString(),
          aGradeQuantity: aGradeQty,
          bGradeQuantity: bGradeQty,
      });
      
      toast({ title: "Success", description: "Goods return has been recorded." });
      setIsModalOpen(false);
      fetchInitialData();
      
    } catch (error) {
        toast({ title: "Error", description: "Failed to record goods return.", variant: "destructive" });
    } finally {
        setIsSubmitting(false);
    }
  };
  
  const handleItemSelection = (itemId: string) => {
    setSelectedItemId(itemId);
  };


  return (
    <MainLayout>
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add Goods Return</DialogTitle>
            <DialogDescription>Select an order and the item that was returned.</DialogDescription>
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
                        setSelectedItemId(null); // Reset item selection when order changes
                        setAGradeQuantity("");
                        setBGradeQuantity("");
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
                        <Card key={item.id} className={cn(selectedItemId === item.id && "border-primary bg-muted")}>
                            <CardContent className="p-3 flex items-center justify-between gap-4">
                                <div className="flex-1">
                                    <p className="font-semibold">{item.boardType} {item.thickness}mm {item.size}ft</p>
                                    <p className="text-sm text-muted-foreground">{getItemDisplayString(item)}</p>
                                    <p className="text-xs text-muted-foreground">Dispatched Qty: {item.quantity}</p>
                                </div>
                                <Button 
                                    size="sm" 
                                    variant={selectedItemId === item.id ? "default" : "outline"}
                                    onClick={() => handleItemSelection(item.id)}
                                >
                                    {selectedItemId === item.id ? <Check className="mr-2 h-4 w-4"/> : null}
                                    Select
                                </Button>
                            </CardContent>
                        </Card>
                     ))}
                </div>
            )}

            {selectedItemId && (
              <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                  <div className="grid gap-1.5">
                      <Label htmlFor="a-grade-qty">A-Grade Quantity (Usable)</Label>
                      <Input
                        id="a-grade-qty"
                        type="number"
                        placeholder="0"
                        value={aGradeQuantity}
                        onChange={(e) => setAGradeQuantity(e.target.value)}
                        max={selectedOrder?.items.find(i => i.id === selectedItemId)?.quantity}
                      />
                  </div>
                  <div className="grid gap-1.5">
                      <Label htmlFor="b-grade-qty">B-Grade Quantity (Damaged)</Label>
                      <Input
                        id="b-grade-qty"
                        type="number"
                        placeholder="0"
                        value={bGradeQuantity}
                        onChange={(e) => setBGradeQuantity(e.target.value)}
                        max={selectedOrder?.items.find(i => i.id === selectedItemId)?.quantity}
                      />
                  </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button onClick={handleRecordReturns} disabled={isSubmitting || !selectedItemId}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Record Return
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
