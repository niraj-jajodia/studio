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
} from "../ui/dropdown-menu";
import { Button } from "../ui/button";
import { MoreHorizontal, Play, Pause, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { mockOrders } from "@/data/mock-data";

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
  const { toast } = useToast();

  const handleUpdateStatus = (orderId: string, status: OrderStatus) => {
    // In a real app, you'd make an API call here.
    // For now, we'll just update the mock data in state.
    const updatedOrders = orders.map((o) =>
      o.id === orderId ? { ...o, status, updatedAt: new Date() } : o
    );
    setOrders(updatedOrders);
    
    // Also update the "master" mock data so changes persist across navigations
    const mockOrderIndex = mockOrders.findIndex(o => o.id === orderId);
    if(mockOrderIndex !== -1) {
        mockOrders[mockOrderIndex].status = status;
        mockOrders[mockOrderIndex].updatedAt = new Date();
    }

    toast({
      title: "Order Updated",
      description: `Order ${orderId} has been moved to '${status}'.`,
    });
  };

  return (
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
                        <DropdownMenuItem className="text-destructive" onClick={() => handleUpdateStatus(order.id, 'cancelled')}>
                            <XCircle />
                            <span>Cancel Order</span>
                        </DropdownMenuItem>
                    )}
                     {order.status === 'completed' && <DropdownMenuItem disabled>No actions available</DropdownMenuItem>}
                     {order.status === 'cancelled' && <DropdownMenuItem disabled>No actions available</DropdownMenuItem>}
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
