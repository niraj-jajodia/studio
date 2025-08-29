
"use client";

import * as React from "react";
import type { Order, OrderStatus } from "@/lib/types";
import { format } from "date-fns";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "../ui/dropdown-menu";
import { Button } from "../ui/button";
import { MoreHorizontal, Play, Pause, XCircle, Eye, Trash2, Pencil, CheckCircle, Copy, Weight, Truck, Share2, FileText } from "lucide-react";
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
import { Badge } from "../ui/badge";
import { cn } from "@/lib/utils";
import { Accordion, AccordionContent, AccordionItem, AccordionHeader, AccordionTrigger } from "../ui/accordion";
import { updateRawBoardStockForOrderEdit, revertReadyBoardStockQuantity } from "@/data/inventory-data";
import { useAuth } from "@/context/auth-context";
import { useRouter } from "next/navigation";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import jsPDF from "jspdf";
import 'jspdf-autotable';


interface OrdersListProps {
  orders: Order[];
  onOrdersChange: () => void;
  isPastOrders: boolean;
}

const statusColors: Record<OrderStatus, string> = {
    active: "border-blue-500 text-blue-500",
    "on-hold": "border-yellow-500 text-yellow-500",
    completed: "border-green-500 text-green-500",
    dispatched: "border-purple-500 text-purple-500",
    cancelled: "border-red-500 text-red-500",
    draft: "border-gray-500 text-gray-500",
};


export function OrdersList({ orders, onOrdersChange, isPastOrders }: OrdersListProps) {
  const [orderToDelete, setOrderToDelete] = React.useState<Order | null>(null);
  const [orderToComplete, setOrderToComplete] = React.useState<Order | null>(null);
  const [orderToView, setOrderToView] = React.useState<Order | null>(null);
  const { toast } = useToast();
  const { setIsNavigating, setOrderToDuplicate } = useAuth();
  const router = useRouter();

  const handleUpdateStatus = async (order: Order, status: OrderStatus) => {
    try {
        if (status === 'completed' && order.status !== 'completed') {
            setOrderToComplete(order);
            return;
        }
        
        let updates: Partial<Order> = { status };
        
        if (status === 'cancelled') {
            await updateRawBoardStockForOrderEdit(order.items, []);
            for (const item of order.items) {
                if (item.isFulfilledFromStock) {
                    await revertReadyBoardStockQuantity(order.id, item.id);
                }
            }
            
             const updatedItems = order.items.map(item => ({...item, orderItemStatus: 'Cancelled'}));
             updates.items = updatedItems;
        }

        await updateOrderFirebase(order.id, updates, order);
        onOrdersChange();

        let actionText: string = status.charAt(0).toUpperCase() + status.slice(1);
        if (status === 'active') actionText = 'Resumed';
        if (status === 'on-hold') actionText = 'On Hold';
        
        const updatedOrderForMessage = { ...order, ...updates } as Order;

        toast({
          title: "Order Updated",
          description: `Order ${order.id.substring(0,6)}... has been moved to '${status}'.`,
          action: (
             <Button variant="outline" size="sm" onClick={() => {
                const message = generateWhatsAppMessage(updatedOrderForMessage, actionText);
                sendWhatsAppMessage(null, message);
             }}>
                <Share2 className="mr-2 h-4 w-4" />
                Share
            </Button>
          )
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
          description: `Order ${orderToDelete?.id.substring(0,6)}... has been deleted.`,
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
        toast({
            title: "Order Completed",
            description: `Order has been successfully marked as completed.`,
            action: (
                 <Button variant="outline" size="sm" onClick={() => {
                    const message = generateWhatsAppMessage({ ...completedOrder, ...updates } as Order, "Completed");
                    sendWhatsAppMessage(null, message);
                 }}>
                    <Share2 className="mr-2 h-4 w-4" />
                    Share
                </Button>
            )
        });
      }
      setOrderToComplete(null);
      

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

  const handleDuplicateOrder = (order: Order) => {
    setOrderToDuplicate(order);
    setIsNavigating(true);
    router.push('/orders/new');
  }

  const handleGeneratePdf = (order: Order) => {
    const doc = new jsPDF({ compress: true });

    doc.setFontSize(18);
    doc.text(`Order: ${order.customerName}`, 14, 22);

    doc.setFontSize(11);
    doc.text(`Created At: ${format(new Date(order.createdAt), 'P, p')}`, 14, 32);
    doc.text(`Contact: ${order.contactNumber || 'N/A'}`, 14, 38);
    doc.text(`Expected Dispatch: ${format(new Date(order.expectedDispatchDate), 'PPP')}`, 14, 44);
    

    const tableColumn = ["Item Description", "Order Qty", "Rem. Qty", "Status", "Weight (kgs)"];
    const tableRows: any[][] = [];

    const totalQty = order.items.reduce((sum, item) => sum + (item.quantity || 0), 0);
    const totalRemainingQty = order.items.reduce((sum, item) => sum + (item.remainingqty ?? item.quantity), 0);
    const totalWeight = order.items.reduce((sum, item) => sum + (item.weight || 0), 0);

    order.items.forEach(item => {
        const designString = [
            item.side1Design,
            (item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design)) ? item.side2Design : null
        ].filter(Boolean).join(' / ');

        const itemDescription = [
            `${item.boardType} ${item.thickness}mm ${item.size}ft`,
            `${item.lamination}`,
            item.laminateFinish,
            designString,
            item.pvc && item.pvc !== 'No PVC' ? item.pvc : null
        ].filter(Boolean).join(' | ');

        const itemRow = [
            itemDescription,
            item.quantity,
            item.remainingqty ?? item.quantity,
            item.orderItemStatus || 'N/A',
            item.weight ? item.weight.toFixed(2) : '0.00'
        ];
        tableRows.push(itemRow);
    });

    (doc as any).autoTable({
        head: [tableColumn],
        body: tableRows,
        startY: 54,
        foot: [['Total', 
            { content: totalQty.toLocaleString(), styles: { halign: 'right' } },
            { content: totalRemainingQty.toLocaleString(), styles: { halign: 'right' } }, 
            '', 
            { content: totalWeight.toFixed(2), styles: { halign: 'right' } }
        ]],
        showFoot: 'lastPage',
        footStyles: { fontStyle: 'bold', fillColor: [230, 230, 230], textColor: 20 },
        columnStyles: {
            0: { cellWidth: 80 }, // Description
            1: { cellWidth: 20, halign: 'right' }, // Order Qty
            2: { cellWidth: 20, halign: 'right' }, // Rem. Qty
            3: { cellWidth: 25 }, // Status
            4: { cellWidth: 25, halign: 'right' }, // Weight
        },
        headStyles: { fillColor: [48, 107, 172] },
    });

    doc.save(`order_${order.id.substring(0, 6)}.pdf`);
    toast({ title: "PDF Generated", description: "Order PDF has been downloaded."});
  };

  return (
    <>
      <Accordion type="multiple" className="space-y-4">
        {orders.length === 0 ? (
            <div className="text-center text-muted-foreground pt-8">No orders match your criteria.</div>
        ) : (
            orders.map((order) => {
                const totalQuantity = order.items.reduce((sum, item) => sum + item.quantity, 0);

                return (
                    <AccordionItem value={order.id} key={order.id} className="border-b-0">
                         <Card>
                            <AccordionHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 w-full p-4">
                                <AccordionTrigger className="p-0 flex-1 hover:no-underline [&[data-state=open]>svg]:-rotate-180">
                                    <div className="flex-1 text-left">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <p className="font-semibold text-primary text-sm">{order.customerName}</p>
                                            <Badge variant="outline" className={cn("capitalize text-xs px-1.5 py-0", statusColors[order.status])}>
                                                {order.status.replace('-', ' ')}
                                            </Badge>
                                             {typeof order.totalWeight === 'number' && (
                                                <Badge variant="secondary">
                                                    <Weight className="mr-1 h-3 w-3" />
                                                    ~{order.totalWeight.toFixed(2)} kgs
                                                </Badge>
                                            )}
                                        </div>
                                        <span className="text-[10px] text-muted-foreground">
                                            {order.createdAt ? format(new Date(order.createdAt), "P, p") : 'Date not set'} • {totalQuantity} pcs
                                        </span>
                                    </div>
                                </AccordionTrigger>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon">
                                            <MoreHorizontal />
                                        </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            <DropdownMenuItem onClick={() => setOrderToView(order)}>
                                                <Eye className="mr-2 h-4 w-4" />
                                                <span>View Details</span>
                                            </DropdownMenuItem>
                                             <DropdownMenuItem onClick={() => copyOrderDetails(order)}>
                                                <Copy className="mr-2 h-4 w-4" />
                                                <span>Copy Details</span>
                                            </DropdownMenuItem>
                                            <DropdownMenuItem onClick={() => handleDuplicateOrder(order)}>
                                                <Copy className="mr-2 h-4 w-4"/>
                                                <span>Duplicate Order</span>
                                            </DropdownMenuItem>
                                             <DropdownMenuItem onClick={() => handleGeneratePdf(order)}>
                                                <FileText className="mr-2 h-4 w-4"/>
                                                <span>Generate PDF</span>
                                            </DropdownMenuItem>
                                            {!isPastOrders && (
                                                <>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem asChild>
                                                        <Link href={`/orders/${order.id}/edit`} onClick={() => setIsNavigating(true)}>
                                                            <Pencil className="mr-2 h-4 w-4"/>
                                                            <span>Edit</span>
                                                        </Link>
                                                    </DropdownMenuItem>
                                                    {order.status === 'active' && (
                                                        <DropdownMenuItem onClick={() => handleUpdateStatus(order, 'on-hold')}>
                                                            <Pause className="mr-2 h-4 w-4"/>
                                                            <span>Hold</span>
                                                        </DropdownMenuItem>
                                                    )}
                                                    {order.status === 'on-hold' && (
                                                         <DropdownMenuItem onClick={() => handleUpdateStatus(order, 'active')}>
                                                            <Play className="mr-2 h-4 w-4"/>
                                                            <span>Resume / Activate</span>
                                                        </DropdownMenuItem>
                                                    )}
                                                     {order.status === 'active' && (
                                                        <>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem onClick={() => handleUpdateStatus(order, 'completed')} className="text-green-600 focus:text-green-700">
                                                                <CheckCircle className="mr-2 h-4 w-4"/>
                                                                <span>Mark as Completed</span>
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => handleUpdateStatus(order, 'cancelled')} className="text-destructive focus:text-destructive">
                                                                <XCircle className="mr-2 h-4 w-4"/>
                                                                <span>Cancel</span>
                                                            </DropdownMenuItem>
                                                        </>
                                                     )}
                                                     {order.status === 'completed' && (
                                                        <DropdownMenuItem onClick={() => handleUpdateStatus(order, 'dispatched')} className="text-purple-600 focus:text-purple-700">
                                                            <Truck className="mr-2 h-4 w-4"/>
                                                            <span>Dispatch</span>
                                                        </DropdownMenuItem>
                                                     )}
                                                    {(order.status === 'draft' || order.status === 'cancelled' || order.status === 'on-hold') && (
                                                        <>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive" onClick={() => setOrderToDelete(order)}>
                                                                <Trash2 className="mr-2 h-4 w-4" />
                                                                <span>Delete Order</span>
                                                            </DropdownMenuItem>
                                                        </>
                                                    )}
                                                </>
                                            )}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </AccordionHeader>
                             <AccordionContent>
                                <div className="p-4 pt-0">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Item Details</TableHead>
                                                <TableHead className="text-right">Qty</TableHead>
                                                <TableHead className="text-right">Remaining</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {order.items.map((item, index) => {
                                                const designString = [
                                                    item.side1Design,
                                                    (item.side2Design && !(item.lamination === 'BSL' && item.side1Design === item.side2Design)) ? item.side2Design : null
                                                ].filter(Boolean).join(' / ');

                                                const details = [
                                                    item.lamination,
                                                    designString,
                                                    item.laminateFinish,
                                                    item.pvc,
                                                ].filter(Boolean).join(' - ');

                                                return (
                                                    <TableRow key={`${item.id}-${index}`}>
                                                        <TableCell>
                                                            <div className="font-medium flex items-center gap-2 flex-wrap">
                                                                <span>{item.boardType} {item.thickness}mm {item.size}ft</span>
                                                                {typeof item.weight === 'number' && (
                                                                    <Badge variant="outline">
                                                                        <Weight className="mr-1 h-3 w-3" />
                                                                        ~{item.weight.toFixed(2)} kgs
                                                                    </Badge>
                                                                )}
                                                                {item.orderItemStatus && <Badge variant="secondary">{item.orderItemStatus}</Badge>}
                                                            </div>
                                                            <div className="text-muted-foreground text-xs">{details}</div>
                                                        </TableCell>
                                                        <TableCell className="text-right">
                                                            {item.quantity}
                                                        </TableCell>
                                                        <TableCell className="text-right">
                                                           {item.remainingqty ?? item.quantity}
                                                        </TableCell>
                                                    </TableRow>
                                                )
                                            })}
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

    
