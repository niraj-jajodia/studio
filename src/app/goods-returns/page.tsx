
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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";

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
    const [isModalOpen, setIsModalOpen] = React.useState(false);

    // State for the modal
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [dispatchedOrders, setDispatchedOrders] = React.useState<Order[]>([]);
    const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
    const [selectedItemIndex, setSelectedItemIndex] = React.useState<number | null>(null);
    const [aGradeQuantity, setAGradeQuantity] = React.useState<number | string>('');
    const [bGradeQuantity, setBGradeQuantity] = React.useState<number | string>('');
    const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
    
    const [isOrderPopoverOpen, setOrderPopoverOpen] = React.useState(false);


    const fetchInitialData = React.useCallback(async () => {
        setLoading(true);
        try {
            const [allReturns, allOrders] = await Promise.all([
                getGoodsReturns(),
                getOrdersFirebase(),
            ]);
            setReturns(allReturns);
            const dispatched = allOrders.filter(o => o.status === 'dispatched');
            setDispatchedOrders(dispatched);
        } catch (error) {
            toast({ title: "Error", description: "Failed to load data.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        fetchInitialData();
    }, [fetchInitialData]);
    
    const selectedItem = selectedItemIndex !== null && selectedOrder ? selectedOrder.items[selectedItemIndex] : null;

    React.useEffect(() => {
        if (!selectedItem) {
            setErrorMessage(null);
            return;
        }

        const aGradeNum = Number(aGradeQuantity) || 0;
        const bGradeNum = Number(bGradeQuantity) || 0;
        const totalReturned = aGradeNum + bGradeNum;

        if (totalReturned > selectedItem.quantity) {
            setErrorMessage(`Total returned quantity (${totalReturned}) cannot exceed the dispatched quantity (${selectedItem.quantity}).`);
        } else {
            setErrorMessage(null);
        }
    }, [aGradeQuantity, bGradeQuantity, selectedItem]);


    const resetModalState = () => {
        setSelectedOrder(null);
        setSelectedItemIndex(null);
        setAGradeQuantity('');
        setBGradeQuantity('');
        setErrorMessage(null);
        setIsSubmitting(false);
    };

    const handleOpenModal = () => {
        resetModalState();
        setIsModalOpen(true);
    };
    
    const handleOrderSelect = (orderId: string) => {
        const order = dispatchedOrders.find(o => o.id === orderId) || null;
        setSelectedOrder(order);
        setSelectedItemIndex(null); 
        setAGradeQuantity('');
        setBGradeQuantity('');
        setErrorMessage(null);
        setOrderPopoverOpen(false);
    }
    
    const handleItemSelect = (indexStr: string) => {
        const index = Number(indexStr);
        if (selectedOrder && index >= 0 && index < selectedOrder.items.length) {
            setSelectedItemIndex(index);
        } else {
            setSelectedItemIndex(null);
        }
         setAGradeQuantity('');
         setBGradeQuantity('');
         setErrorMessage(null);
    }

    const handleRecordReturn = async () => {
        if (!selectedOrder || selectedItemIndex === null) {
            setErrorMessage("Please select an order and an item.");
            return;
        }
        
        const itemToReturn = selectedOrder.items[selectedItemIndex];
        if (!itemToReturn) {
             setErrorMessage("Could not find the selected item.");
            return;
        }

        const aGradeNum = Number(aGradeQuantity) || 0;
        const bGradeNum = Number(bGradeQuantity) || 0;

        if (aGradeNum < 0 || bGradeNum < 0) {
            setErrorMessage("Quantities cannot be negative.");
            return;
        }

        if (aGradeNum === 0 && bGradeNum === 0) {
            setErrorMessage("Please enter a quantity for at least one grade.");
            return;
        }
        
        if ((aGradeNum + bGradeNum) > itemToReturn.quantity) {
             setErrorMessage(`Total returned quantity cannot exceed the dispatched quantity (${itemToReturn.quantity}).`);
            return;
        }
        
        setErrorMessage(null);
        setIsSubmitting(true);
        try {
            await addGoodsReturn({
                orderId: selectedOrder.id,
                customerName: selectedOrder.customerName,
                item: itemToReturn,
                returnDate: new Date().toISOString(),
                aGradeQuantity: aGradeNum,
                bGradeQuantity: bGradeNum,
            });
            toast({ title: "Success", description: "Goods return has been recorded." });
            fetchInitialData();
            setIsModalOpen(false);
        } catch (error) {
            console.error(error);
            toast({ title: "Error", description: "Failed to record goods return.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    

  return (
    <MainLayout>
        <Dialog open={isModalOpen} onOpenChange={(isOpen) => { if (!isOpen) resetModalState(); setIsModalOpen(isOpen);}}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Add Goods Return</DialogTitle>
                    <DialogDescription>Select an order and item to record a return.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                    <div className="grid gap-2">
                        <Label>Select Order</Label>
                        <Popover open={isOrderPopoverOpen} onOpenChange={setOrderPopoverOpen}>
                            <PopoverTrigger asChild>
                                <Button variant="outline" role="combobox" className={cn("w-full justify-between", !selectedOrder && "text-muted-foreground")}>
                                    {selectedOrder ? `#${selectedOrder.id.substring(0,6)}... (${selectedOrder.customerName})` : "Select a dispatched order"}
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                <Command><CommandInput placeholder="Search order..." /><CommandList><CommandEmpty>No order found.</CommandEmpty><CommandGroup>
                                    {dispatchedOrders.map(order => (
                                        <CommandItem value={`${order.id} ${order.customerName}`} key={order.id} onSelect={() => handleOrderSelect(order.id)}>
                                            <Check className={cn("mr-2 h-4 w-4", order.id === selectedOrder?.id ? "opacity-100" : "opacity-0")} />
                                            #{order.id.substring(0,6)}... - {order.customerName}
                                        </CommandItem>
                                    ))}
                                </CommandGroup></CommandList></Command>
                            </PopoverContent>
                        </Popover>
                    </div>

                    {selectedOrder && (
                        <div className="grid gap-2">
                            <Label>Select Item</Label>
                            <Select 
                                onValueChange={handleItemSelect}
                                value={selectedItemIndex !== null ? String(selectedItemIndex) : ""}
                                disabled={!selectedOrder}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Select an item from the order" />
                                </SelectTrigger>
                                <SelectContent>
                                    {selectedOrder.items.map((item, index) => (
                                        <SelectItem key={item.id} value={String(index)}>
                                            {item.boardType} {item.thickness}mm {item.size}ft ({item.quantity}pcs) - {getItemDisplayString(item)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}

                    {selectedItem && (
                         <>
                            <div className="p-2 rounded-md bg-muted text-muted-foreground text-sm font-semibold">
                                Dispatched Quantity: {selectedItem.quantity.toLocaleString()} pcs
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="a-grade">A-Grade Quantity</Label>
                                    <Input id="a-grade" type="number" placeholder="0" value={aGradeQuantity} onChange={(e) => setAGradeQuantity(e.target.value)} />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="b-grade">B-Grade Quantity</Label>
                                    <Input id="b-grade" type="number" placeholder="0" value={bGradeQuantity} onChange={(e) => setBGradeQuantity(e.target.value)} />
                                </div>
                            </div>
                         </>
                    )}
                    
                     {errorMessage && (
                        <Alert variant="destructive">
                            <AlertDescription>{errorMessage}</AlertDescription>
                        </Alert>
                    )}
                </div>
                 <DialogFooter>
                    <Button variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                    <Button onClick={handleRecordReturn} disabled={isSubmitting || selectedItemIndex === null || !!errorMessage}>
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
