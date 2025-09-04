
"use client";

import * as React from "react";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";

const returnSchema = z.object({
  orderId: z.string().min(1, "Order is required"),
  itemId: z.string().min(1, "Item is required"),
  returnQuantity: z.coerce.number().min(1, "Return quantity must be at least 1"),
});

type ReturnFormValues = z.infer<typeof returnSchema>;

export default function GoodsReturnsPage() {
  const { setIsNavigating } = useAuth();
  const { toast } = useToast();
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [returns, setReturns] = React.useState<GoodsReturn[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [isOrderPopoverOpen, setOrderPopoverOpen] = React.useState(false);
  const [isItemPopoverOpen, setItemPopoverOpen] = React.useState(false);

  const form = useForm<ReturnFormValues>({
    resolver: zodResolver(returnSchema),
  });

  const { watch, setValue, reset } = form;
  const watchedOrderId = watch("orderId");
  const selectedOrder = orders.find(o => o.id === watchedOrderId);
  
  React.useEffect(() => {
    setValue("itemId", ""); // Reset item when order changes
  }, [watchedOrderId, setValue]);
  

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

  const onSubmit = async (data: ReturnFormValues) => {
    const order = orders.find(o => o.id === data.orderId);
    const item = order?.items.find(i => i.id === data.itemId);
    
    if (!order || !item) {
        toast({ title: "Error", description: "Could not find the selected order or item.", variant: "destructive" });
        return;
    }
    
    if (data.returnQuantity > item.quantity) {
        form.setError("returnQuantity", { message: "Return quantity cannot exceed dispatched quantity." });
        return;
    }

    setIsSubmitting(true);
    try {
      await addGoodsReturn({
        orderId: order.id,
        customerName: order.customerName,
        item: item,
        returnQuantity: data.returnQuantity,
        returnDate: new Date().toISOString(),
      });
      toast({ title: "Success", description: "Goods return has been recorded." });
      setIsModalOpen(false);
      reset();
      fetchInitialData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to record goods return.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };
  
  const getItemDisplayString = (item: OrderItem) => {
    const details = [
        item.lamination,
        item.laminateFinish,
        item.pvc,
        item.side1Design,
        item.side2Design,
    ].filter(Boolean).join(' | ');
    return `${item.boardType} ${item.thickness}mm ${item.size}ft | ${details}`;
  };

  return (
    <MainLayout>
      <Dialog open={isModalOpen} onOpenChange={(isOpen) => { if (!isOpen) reset(); setIsModalOpen(isOpen); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Goods Return</DialogTitle>
            <DialogDescription>Select the order and item being returned.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="orderId"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Order</FormLabel>
                    <Popover open={isOrderPopoverOpen} onOpenChange={setOrderPopoverOpen}>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button variant="outline" role="combobox" className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
                            {field.value ? `#${orders.find(o => o.id === field.value)?.id.substring(0,6)}... (${orders.find(o => o.id === field.value)?.customerName})` : "Select an order"}
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                        <Command><CommandInput placeholder="Search order..." /><CommandList><CommandEmpty>No order found.</CommandEmpty><CommandGroup>
                          {orders.map(order => (
                            <CommandItem value={`${order.id} ${order.customerName}`} key={order.id} onSelect={() => { form.setValue("orderId", order.id); setOrderPopoverOpen(false); }}>
                              <Check className={cn("mr-2 h-4 w-4", order.id === field.value ? "opacity-100" : "opacity-0")} />
                              #{order.id.substring(0,6)}... - {order.customerName}
                            </CommandItem>
                          ))}
                        </CommandGroup></CommandList></Command>
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {watchedOrderId && (
                <FormField
                  control={form.control}
                  name="itemId"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>Item</FormLabel>
                      <Popover open={isItemPopoverOpen} onOpenChange={setItemPopoverOpen}>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button variant="outline" role="combobox" className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
                              {field.value ? `${selectedOrder?.items.find(i => i.id === field.value)?.boardType} ${selectedOrder?.items.find(i => i.id === field.value)?.thickness}mm...` : "Select an item"}
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                          <Command><CommandInput placeholder="Search item..." /><CommandList><CommandEmpty>No item found.</CommandEmpty><CommandGroup>
                            {selectedOrder?.items.map(item => {
                                const details = [
                                    item.lamination,
                                    item.laminateFinish,
                                    item.pvc,
                                    item.side1Design,
                                    item.side2Design,
                                ].filter(Boolean).join(' | ');

                                return (
                                  <CommandItem value={item.id} key={item.id} onSelect={() => { form.setValue("itemId", item.id); setItemPopoverOpen(false); }}>
                                    <Check className={cn("mr-2 h-4 w-4", item.id === field.value ? "opacity-100" : "opacity-0")} />
                                    <div>
                                        <p className="font-medium">{item.boardType} {item.thickness}mm {item.size}ft</p>
                                        <p className="text-xs text-muted-foreground">
                                             {details} (Qty: {item.quantity})
                                        </p>
                                    </div>
                                  </CommandItem>
                                )
                            })}
                          </CommandGroup></CommandList></Command>
                        </PopoverContent>
                      </Popover>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
               <FormField
                control={form.control}
                name="returnQuantity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Return Quantity</FormLabel>
                    <FormControl><Input type="number" placeholder="0" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Add Return
                </Button>
              </DialogFooter>
            </form>
          </Form>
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
            <Button onClick={() => setIsModalOpen(true)}>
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
                    const details = [
                      r.item.lamination,
                      r.item.laminateFinish,
                      r.item.pvc,
                      r.item.side1Design,
                      r.item.side2Design,
                    ].filter(Boolean).join(' | ');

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
