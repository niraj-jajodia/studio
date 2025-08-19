
"use client";

import * as React from "react";
import type { Order, OrderStatus } from "@/lib/types";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { format, formatDistanceToNow } from "date-fns";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "../ui/dropdown-menu";
import { Button } from "../ui/button";
import { MoreHorizontal, Play, Pause, XCircle, Eye, Trash2, Pencil, CheckCircle } from "lucide-react";
import { cn, generateWhatsAppMessage, sendWhatsAppMessage } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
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
import { deleteOrderFirebase, updateOrderFirebase } from "@/data/firebase-data";

interface OrdersListProps {
  orders: Order[];
  onOrdersChange: () => void;
}

const statusColors: Record<Order["status"], string> = {
    active: "border-blue-500 text-blue-500",
    "on-hold": "border-yellow-500 text-yellow-500",
    completed: "border-green-500 text-green-500",
    cancelled: "border-red-500 text-red-500",
};


export function OrdersList({ orders, onOrdersChange }: OrdersListProps) {
  const [orderToDelete, setOrderToDelete] = React.useState<Order | null>(null);
  const { toast } = useToast();
  const router = useRouter();

  const handleUpdateStatus = async (orderId: string, status: OrderStatus) => {
    try {
        const orderToUpdate = orders.find(o => o.id === orderId);
        if (!orderToUpdate) return;
        
        await updateOrderFirebase(orderId, { status });
        onOrdersChange();

        let actionText: string = status.charAt(0).toUpperCase() + status.slice(1);
        if (status === 'active') actionText = 'Resumed';
        if (status === 'on-hold') actionText = 'On Hold';
        
        const message = generateWhatsAppMessage({...orderToUpdate, status}, actionText);
        sendWhatsAppMessage(null, message);
        
        toast({
          title: "Order Updated",
          description: `Order ${orderId.substring(0,6)}... has been moved to '${status}'.`,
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

  return (
    <>
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order ID</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Dispatch Due</TableHead>
              <TableHead className="hidden md:table-cell">Last Updated</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.map((order) => (
              <TableRow key={order.id}>
                <TableCell className="font-medium">{order.id.substring(0,6)}...</TableCell>
                <TableCell>{order.customerName}</TableCell>
                <TableCell>
                  <Badge variant="outline" className={cn("capitalize", statusColors[order.status])}>
                      {order.status.replace('-', ' ')}
                  </Badge>
                </TableCell>
                <TableCell>
                  {format(new Date(order.expectedDispatchDate), "PPP")}
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  {formatDistanceToNow(new Date(order.updatedAt), { addSuffix: true })}
                </TableCell>
                <TableCell className="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon">
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                       <DropdownMenuItem onClick={() => router.push(`/orders/${order.id}`)}>
                          <Eye className="mr-2 h-4 w-4" />
                          <span>View Order</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push(`/orders/${order.id}/edit`)}>
                          <Pencil className="mr-2 h-4 w-4" />
                          <span>Edit Order</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {order.status === 'active' && (
                          <DropdownMenuItem onClick={() => handleUpdateStatus(order.id, 'on-hold')}>
                              <Pause className="mr-2 h-4 w-4" />
                              <span>Hold Order</span>
                          </DropdownMenuItem>
                      )}
                       {order.status === 'on-hold' && (
                          <DropdownMenuItem onClick={() => handleUpdateStatus(order.id, 'active')}>
                              <Play className="mr-2 h-4 w-4" />
                              <span>Resume Order</span>
                          </DropdownMenuItem>
                      )}
                      {['active', 'on-hold'].includes(order.status) && (
                           <DropdownMenuItem onClick={() => handleUpdateStatus(order.id, 'completed')}>
                                <CheckCircle className="mr-2 h-4 w-4" />
                                <span>Mark as Completed</span>
                           </DropdownMenuItem>
                      )}
                      {['active', 'on-hold'].includes(order.status) && (
                          <DropdownMenuItem onClick={() => handleUpdateStatus(order.id, 'cancelled')}>
                              <XCircle className="mr-2 h-4 w-4" />
                              <span>Cancel Order</span>
                          </DropdownMenuItem>
                      )}
                       {order.status === 'completed' && (
                          <DropdownMenuItem onClick={() => handleUpdateStatus(order.id, 'active')}>
                              <Play className="mr-2 h-4 w-4" />
                              <span>Re-activate</span>
                          </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                       <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive" onClick={() => setOrderToDelete(order)}>
                            <Trash2 className="mr-2 h-4 w-4" />
                            <span>Delete Order</span>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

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
    </>
  );
}
