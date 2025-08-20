

"use client";

import * as React from "react";
import type { Order, OrderStatus, RawBoardWeightConfig } from "@/lib/types";
import { format } from "date-fns";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "../ui/dropdown-menu";
import { Button } from "../ui/button";
import { MoreHorizontal, Play, Pause, XCircle, Eye, Trash2, Pencil, CheckCircle, Copy } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { deleteOrderFirebase, updateOrderFirebase, uploadOrderFile } from "@/data/firebase-data";
import { Card } from "../ui/card";
import { generateWhatsAppMessage, sendWhatsAppMessage } from "@/lib/utils";
import Link from "next/link";
import { CompleteOrderModal } from "./complete-order-modal";
import { OrderDetailsModal } from "./order-details-modal";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger, AccordionHeader } from "../ui/accordion";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";


interface OrdersListProps {
  orders: Order[];
  onOrdersChange: () => void;
  isPastOrders: boolean;
  weightConfig: RawBoardWeightConfig;
}

const statusColors: Record<OrderStatus, string> = {
    active: "border-blue-500 text-blue-500",
    "on-hold": "border-yellow-500 text-yellow-500",
    completed: "border-green-500 text-green-500",
    cancelled: "border-red-500 text-red-500",
    draft: "border-gray-500 text-gray-500",
};


export function OrdersList({ orders, onOrdersChange, isPastOrders, weightConfig }: OrdersListProps) {
  const [orderToDelete, setOrderToDelete] = React.useState<Order | null>(null);
  const [orderToComplete, setOrderToComplete] = React.useState<Order | null>(null);
  const [orderToView, setOrderToView] = React.useState<Order | null>(null);
  const { toast } = useToast();

  const handleUpdateStatus = async (order: Order, status: OrderStatus) => {
    try {
        if (status === 'completed') {
            setOrderToComplete(order);
            return;
        }

        await updateOrderFirebase(order.id, { status });
        onOrdersChange();

        let actionText: string = status.charAt(0).toUpperCase() + status.slice(1);
        if (status === 'active') actionText = 'Resumed';
        if (status === 'on-hold') actionText = 'On Hold';
        
        const message = generateWhatsAppMessage({...order, status}, actionText);
        sendWhatsAppMessage(null, message);
        
        toast({
          title: "Order Updated",
          description: `Order ${order.id.substring(0,6)}... has been moved to '${status}'.`,
        });
    } catch (error) {
        console.error("Failed to update status", error);
        toast({
          title: "Error",
          description: "Failed to update order status.",
          variant: "destructive",
        });
    }
  };
  
  const handleDeleteOrder = async () => {
    if (!orderToDelete) return;
    try {
        await deleteOrderFirebase(orderToDelete.id);
        onOrdersChange();
        toast({
          title: "Order Deleted",
          description: `Order ${orderToDelete.id.substring(0,6)}... has been deleted.`,
          variant: "destructive",
        });
    } catch (error) {
         console.error("Failed to delete order", error);
         toast({
          title: "Error",
          description: "Failed to delete order.",
          variant: "destructive",
        });
    } finally {
        setOrderToDelete(null);
    }
  };

  const handleCompleteOrder = async (orderId: string, loadingSlip: File | null, invoice: File | null) => {
    try {
      const updates: Partial<Order> = { status: 'completed' };
      if (loadingSlip) {
        updates.loadingSlipUrl = await uploadOrderFile(orderId, loadingSlip, 'loadingSlip');
      }
      if (invoice) {
        updates.invoiceUrl = await uploadOrderFile(orderId, invoice, 'invoice');
      }

      await updateOrderFirebase(orderId, updates);
      
      onOrdersChange();
      const completedOrder = orders.find(o => o.id === orderId);
      if(completedOrder) {
        const message = generateWhatsAppMessage({ ...completedOrder, ...updates } as Order, "Completed");
        sendWhatsAppMessage(null, message);
      }
      setOrderToComplete(null);
      
      toast({
        title: "Order Completed",
        description: `Order has been successfully marked as completed.`,
      });

    } catch (error) {
       console.error("Failed to complete order", error);
       toast({
        title: "Error",
        description: "Failed to complete order.",
        variant: "destructive",
      });
    }
  };

  const copyOrderDetails = (order: Order) => {
    const message = generateWhatsAppMessage(order, "Created");
    navigator.clipboard.writeText(message);
    toast({
      title: "Order Copied",
      description: "Order details copied to clipboard.",
    });
  }

  return (
    <>
      <Accordion type="multiple" className="space-y-4">
        {orders.length === 0 ? (
            <div className="text-center text-muted-foreground pt-8">No orders match your criteria.</div>
        ) : (
            orders.map((order) => {
                const totalQuantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
                const totalWeight = order.items.reduce((sum, item) => {
                    const weightKey = `${item.boardType}-${String(item.thickness).replace('.', '_')}-${item.size}`;
                    const itemWeight = weightConfig[weightKey] || 0;
                    return sum + (itemWeight * item.quantity);
                }, 0);

                return (
                    <AccordionItem value={order.id} key={order.id} className="border-b-0">
                         <Card>
                            <AccordionHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 w-full p-4">
                                <AccordionTrigger className="p-0 flex-1 hover:no-underline [&[data-state=open]>svg]:-rotate-180">
                                    <div className="flex-1 text-left">
                                        <div className="flex items-center gap-2">
                                            <p className="font-semibold text-primary text-sm">{order.customerName}</p>
                                            <Badge variant="outline" className={cn("capitalize text-xs px-1.5 py-0", statusColors[order.status])}>
                                                {order.status.replace('-', ' ')}
                                            </Badge>
                                        </div>
                                        <span className="text-[10px] text-muted-foreground">
                                            {order.createdAt ? format(new Date(order.createdAt), "P, p") : 'Date not set'} • {totalQuantity} pcs
                                            {totalWeight > 0 && ` • ~${totalWeight.toFixed(2)} kgs`}
                                        </span>
                                    </div>
                                </AccordionTrigger>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => setOrderToView(order)}>
                                        <Eye className="h-4 w-4"/>
                                    </Button>
                                    {!isPastOrders && (
                                        <>
                                            <Button asChild variant="outline" size="icon" className="h-9 w-9">
                                                <Link href={`/orders/${order.id}/edit`}>
                                                <Pencil className="h-4 w-4"/>
                                                </Link>
                                            </Button>

                                            {order.status === 'active' && (
                                                <Button variant="outline" size="icon" className="h-9 w-9 bg-yellow-100 hover:bg-yellow-200" onClick={() => handleUpdateStatus(order, 'on-hold')}>
                                                    <Pause className="h-4 w-4 text-yellow-600"/>
                                                </Button>
                                            )}

                                            {(order.status === 'on-hold' || order.status === 'draft') && (
                                                <Button variant="outline" size="icon" className="h-9 w-9 bg-blue-100 hover:bg-blue-200" onClick={() => handleUpdateStatus(order, 'active')}>
                                                    <Play className="h-4 w-4 text-blue-600"/>
                                                </Button>
                                            )}

                                            {order.status !== 'completed' && order.status !== 'cancelled' && (
                                                <>
                                                    <Button variant="outline" size="icon" className="h-9 w-9 bg-red-100 hover:bg-red-200" onClick={() => handleUpdateStatus(order, 'cancelled')}>
                                                        <XCircle className="h-4 w-4 text-red-600"/>
                                                    </Button>
                                                    <Button variant="outline" size="icon" className="h-9 w-9 bg-green-100 hover:bg-green-200" onClick={() => handleUpdateStatus(order, 'completed')}>
                                                        <CheckCircle className="h-4 w-4 text-green-600"/>
                                                    </Button>
                                                </>
                                            )}

                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-9 w-9">
                                                    <MoreHorizontal />
                                                </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuItem onClick={() => copyOrderDetails(order)}>
                                                        <Copy className="mr-2 h-4 w-4" />
                                                        <span>Copy Details</span>
                                                    </DropdownMenuItem>
                                                    
                                                    {(order.status === 'draft' || order.status === 'cancelled' || order.status === 'on-hold') && (
                                                        <>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive" onClick={() => setOrderToDelete(order)}>
                                                                <Trash2 className="mr-2 h-4 w-4" />
                                                                <span>Delete Order</span>
                                                            </DropdownMenuItem>
                                                        </>
                                                    )}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </>
                                    )}
                                </div>
                            </AccordionHeader>
                             <AccordionContent>
                                <div className="p-4 pt-0">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Item Details</TableHead>
                                                <TableHead className="text-right">Qty</TableHead>
                                                <TableHead>Status</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {order.items.map(item => (
                                                <TableRow key={item.id}>
                                                    <TableCell>
                                                        <div className="font-medium">{item.boardType} {item.thickness}mm {item.size}ft</div>
                                                        <div className="text-muted-foreground text-xs">{item.lamination}{item.lamination !== 'Plain' ? ` - ${item.side1Design}${item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design) ? ` / ${item.side2Design}` : ''}` : ''}</div>
                                                    </TableCell>
                                                    <TableCell className="text-right">{item.quantity}</TableCell>
                                                    <TableCell>
                                                        {item.orderItemStatus && <Badge variant="secondary">{item.orderItemStatus}</Badge>}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            </AccordionContent>
                        </Card>
                    </AccordionItem>
                );
            })
        )}
      </Accordion>

      <AlertDialog open={!!orderToDelete} onOpenChange={(open) => !open && setOrderToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the order
              for <span className="font-semibold">{orderToDelete?.customerName}</span> (ID: {orderToDelete?.id.substring(0,6)}...).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteOrder}
              className="bg-destructive hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {orderToComplete && (
        <CompleteOrderModal
          order={orderToComplete}
          isOpen={!!orderToComplete}
          onClose={() => setOrderToComplete(null)}
          onComplete={handleCompleteOrder}
        />
      )}
      
      {orderToView && (
        <OrderDetailsModal 
            order={orderToView}
            isOpen={!!orderToView}
            onClose={() => setOrderToView(null)}
        />
      )}
    </>
  );
}


    
