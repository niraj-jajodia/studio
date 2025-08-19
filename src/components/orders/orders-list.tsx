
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
import { MoreHorizontal, Play, Pause, XCircle, Eye, Trash2, Pencil } from "lucide-react";
import { cn, generateWhatsAppMessage, sendWhatsAppMessage } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { getOrders, saveOrders } from "@/data/mock-data";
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

interface OrdersListProps {
  orders: Order[];
}

const statusColors: Record<Order["status"], string> = {
    active: "bg-blue-500 hover:bg-blue-600",
    "on-hold": "bg-yellow-500 hover:bg-yellow-600",
    completed: "bg-green-500 hover:bg-green-600",
    cancelled: "bg-red-500 hover:bg-red-600",
};


export function OrdersList({ orders: initialOrders }: OrdersListProps) {
  const [orders, setOrders] = React.useState(initialOrders);
  const [orderToDelete, setOrderToDelete] = React.useState<Order | null>(null);
  const { toast } = useToast();
  const router = useRouter();

  React.useEffect(() => {
    setOrders(getOrders());
  }, []);

  const handleUpdateStatus = (orderId: string, status: OrderStatus) => {
    const currentOrders = getOrders();
    let updatedOrder: Order | undefined;
    const updatedOrders = currentOrders.map((o) => {
      if (o.id === orderId) {
        updatedOrder = { ...o, status, updatedAt: new Date() };
        return updatedOrder;
      }
      return o;
    });
    
    saveOrders(updatedOrders);
    setOrders(updatedOrders);
    
    if (updatedOrder) {
        let actionText: string = status.charAt(0).toUpperCase() + status.slice(1);
        if (status === 'active') actionText = 'Resumed';
        if (status === 'on-hold') actionText = 'On Hold';
        const message = generateWhatsAppMessage(updatedOrder, actionText);
        sendWhatsAppMessage(null, message);
    }

    toast({
      title: "Order Updated",
      description: `Order ${orderId} has been moved to '${status}'.`,
    });
  };
  
  const handleDeleteOrder = () => {
    if (!orderToDelete) return;

    const currentOrders = getOrders();
    const updatedOrders = currentOrders.filter((o) => o.id !== orderToDelete.id);
    saveOrders(updatedOrders);
    setOrders(updatedOrders);

    toast({
      title: "Order Deleted",
      description: `Order ${orderToDelete.id} has been deleted.`,
      variant: "destructive",
    });
    setOrderToDelete(null);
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
                <TableCell className="font-medium">{order.id}</TableCell>
                <TableCell>{order.customerName}</TableCell>
                <TableCell>
                  <Badge className={cn("capitalize text-white", statusColors[order.status])}>
                      {order.status.replace('-', ' ')}
                  </Badge>
                </TableCell>
                <TableCell>
                  {format(order.expectedDispatchDate, "PPP")}
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  {formatDistanceToNow(order.updatedAt, { addSuffix: true })}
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
                          <Eye />
                          <span>View Order</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push(`/orders/${order.id}/edit`)}>
                          <Pencil />
                          <span>Edit Order</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {order.status === 'active' && (
                          <DropdownMenuItem onClick={() => handleUpdateStatus(order.id, 'on-hold')}>
                              <Pause />
                              <span>Hold Order</span>
                          </DropdownMenuItem>
                      )}
                      {order.status === 'on-hold' && (
                          <DropdownMenuItem onClick={() => handleUpdateStatus(order.id, 'active')}>
                              <Play />
                              <span>Resume Order</span>
                          </DropdownMenuItem>
                      )}
                      {['active', 'on-hold'].includes(order.status) && (
                          <DropdownMenuItem onClick={() => handleUpdateStatus(order.id, 'cancelled')}>
                              <XCircle />
                              <span>Cancel Order</span>
                          </DropdownMenuItem>
                      )}
                       {order.status === 'completed' && (
                          <DropdownMenuItem onClick={() => handleUpdateStatus(order.id, 'active')}>
                              <Play />
                              <span>Re-activate</span>
                          </DropdownMenuItem>
                      )}
                      {['completed', 'cancelled'].includes(order.status) && !['completed'].includes(order.status) && <DropdownMenuItem disabled>No status actions</DropdownMenuItem>}
                      <DropdownMenuSeparator />
                       <DropdownMenuItem className="text-destructive" onClick={() => setOrderToDelete(order)}>
                            <Trash2 />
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
              for <span className="font-semibold">{orderToDelete?.customerName}</span> (ID: {orderToDelete?.id}).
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
