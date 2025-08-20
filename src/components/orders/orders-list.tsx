
"use client";

import * as React from "react";
import type { Order, OrderStatus } from "@/lib/types";
import { format, isSameDay } from "date-fns";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "../ui/dropdown-menu";
import { Button } from "../ui/button";
import { MoreHorizontal, Play, Pause, XCircle, Eye, Trash2, Pencil, CheckCircle, Copy, Loader2, Filter } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { deleteOrderFirebase, getOrdersFirebase, updateOrderFirebase, uploadOrderFile } from "@/data/firebase-data";
import { Card, CardContent } from "../ui/card";
import { generateWhatsAppMessage, sendWhatsAppMessage } from "@/lib/utils";
import Link from "next/link";
import { CompleteOrderModal } from "./complete-order-modal";
import { OrderDetailsModal } from "./order-details-modal";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { OrderFilters, FilterValues, SortOption } from "./order-filters";

interface OrdersListProps {
  availableStatuses: OrderStatus[];
}

const statusColors: Record<OrderStatus, string> = {
    active: "border-blue-500 text-blue-500",
    "on-hold": "border-yellow-500 text-yellow-500",
    completed: "border-green-500 text-green-500",
    cancelled: "border-red-500 text-red-500",
    draft: "border-gray-500 text-gray-500",
};


export function OrdersList({ availableStatuses }: OrdersListProps) {
  const [allOrders, setAllOrders] = React.useState<Order[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [orderToDelete, setOrderToDelete] = React.useState<Order | null>(null);
  const [orderToComplete, setOrderToComplete] = React.useState<Order | null>(null);
  const [orderToView, setOrderToView] = React.useState<Order | null>(null);
  const { toast } = useToast();
  const [filters, setFilters] = React.useState<FilterValues>({
    status: 'all',
    customerName: '',
    date: null,
  });
  const [sort, setSort] = React.useState<SortOption>('createdAt_desc');
  const [isFilterModalOpen, setIsFilterModalOpen] = React.useState(false);


  const handleOrdersChange = React.useCallback(async () => {
    setLoading(true);
    const freshOrders = await getOrdersFirebase();
    const relevantOrders = freshOrders.filter(o => availableStatuses.includes(o.status));
    setAllOrders(relevantOrders);
    setLoading(false);
  }, [availableStatuses]);

  React.useEffect(() => {
    handleOrdersChange();
  }, [handleOrdersChange]);

  const filteredAndSortedOrders = React.useMemo(() => {
    let filtered = [...allOrders];

    // Apply filters
    if (filters.status !== 'all') {
      filtered = filtered.filter(order => order.status === filters.status);
    }
    if (filters.customerName) {
      filtered = filtered.filter(order => order.customerName.toLowerCase().includes(filters.customerName.toLowerCase()));
    }
    if (filters.date) {
      filtered = filtered.filter(order => isSameDay(order.createdAt, filters.date!));
    }

    // Apply sorting
    const [sortBy, sortDir] = sort.split('_');
    
    filtered.sort((a, b) => {
      let valA: any, valB: any;

      switch(sortBy) {
        case 'createdAt':
          valA = a.createdAt.getTime();
          valB = b.createdAt.getTime();
          break;
        case 'customerName':
          valA = a.customerName.toLowerCase();
          valB = b.customerName.toLowerCase();
          break;
        case 'status':
          valA = a.status;
          valB = b.status;
          break;
        case 'quantity':
          valA = a.items.reduce((sum, item) => sum + item.quantity, 0);
          valB = b.items.reduce((sum, item) => sum + item.quantity, 0);
          break;
        default:
          return 0;
      }

      if (valA < valB) {
        return sortDir === 'asc' ? -1 : 1;
      }
      if (valA > valB) {
        return sortDir === 'asc' ? 1 : -1;
      }
      return 0;
    });

    return filtered;

  }, [allOrders, filters, sort]);

  const handleUpdateStatus = async (order: Order, status: OrderStatus) => {
    try {
        if (status === 'completed') {
            setOrderToComplete(order);
            return;
        }

        await updateOrderFirebase(order.id, { status });
        await handleOrdersChange();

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
        await handleOrdersChange();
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
      
      await handleOrdersChange();
      setOrderToComplete(null);
      
      const updatedOrder = allOrders.find(o => o.id === orderId);
      if(updatedOrder) {
        const message = generateWhatsAppMessage({ ...updatedOrder, ...updates }, "Completed");
        sendWhatsAppMessage(null, message);
      }
      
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

  const handleApplyFilters = (newFilters: FilterValues, newSort: SortOption) => {
    setFilters(newFilters);
    setSort(newSort);
    setIsFilterModalOpen(false);
  };

  const handleResetFilters = () => {
    setFilters({ status: 'all', customerName: '', date: null });
    setSort('createdAt_desc');
    setIsFilterModalOpen(false);
  };


  const isPastOrders = availableStatuses.includes('completed');


  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4">
        <div className="flex justify-end">
            <Dialog open={isFilterModalOpen} onOpenChange={setIsFilterModalOpen}>
                <DialogTrigger asChild>
                    <Button variant="outline">
                        <Filter className="mr-2 h-4 w-4"/>
                        Filter / Sort
                    </Button>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Filter & Sort Orders</DialogTitle>
                    </DialogHeader>
                    <OrderFilters 
                        availableStatuses={availableStatuses}
                        initialFilters={filters}
                        initialSort={sort}
                        onApply={handleApplyFilters}
                        onReset={handleResetFilters}
                        onCancel={() => setIsFilterModalOpen(false)}
                    />
                </DialogContent>
            </Dialog>
        </div>

            {filteredAndSortedOrders.length === 0 ? (
                <div className="text-center text-muted-foreground pt-8">No orders match your criteria.</div>
            ) : (
                filteredAndSortedOrders.map((order) => {
                    const totalQuantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
                    return (
                        <Card key={order.id}>
                            <CardContent className="p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                                <div className="flex-1">
                                    <div className="flex items-center gap-2">
                                        <p className="font-semibold text-primary text-sm">{order.customerName}</p>
                                        <Badge variant="outline" className={cn("capitalize text-xs px-1.5 py-0", statusColors[order.status])}>
                                            {order.status.replace('-', ' ')}
                                        </Badge>
                                    </div>
                                    <span className="text-[10px] text-muted-foreground">
                                        {format(new Date(order.createdAt), "P, p")} • {totalQuantity} pcs
                                    </span>
                                </div>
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

                                            {order.status === 'on-hold' && (
                                                <Button variant="outline" size="icon" className="h-9 w-9 bg-blue-100 hover:bg-blue-200" onClick={() => handleUpdateStatus(order, 'active')}>
                                                    <Play className="h-4 w-4 text-blue-600"/>
                                                </Button>
                                            )}

                                            {order.status !== 'completed' && order.status !== 'cancelled' && order.status !== 'draft' && (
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
                                                    
                                                    {order.status !== 'active' && (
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
                            </CardContent>
                        </Card>
                    );
                })
            )}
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
