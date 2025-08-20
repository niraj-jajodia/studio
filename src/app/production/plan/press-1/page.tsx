
"use client";

import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ChevronsUpDown, Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Order, OrderItem } from "@/lib/types";
import { getOrdersFirebase } from "@/data/firebase-data";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { ItemSelectionCard } from "@/components/production/press1/item-selection-card";

export default function Press1PlanPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { toast } = useToast();
    
    const dateParam = searchParams.get('date');
    const selectedDate = dateParam ? parseISO(dateParam) : new Date();

    const [loading, setLoading] = React.useState(true);
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
    const [isOrderPopoverOpen, setOrderPopoverOpen] = React.useState(false);
    const [selectedItems, setSelectedItems] = React.useState<Record<string, number | undefined>>({});

    React.useEffect(() => {
        const fetchOrders = async () => {
            setLoading(true);
            try {
                const allOrders = await getOrdersFirebase();
                const activeOrders = allOrders.filter(o => o.status === 'active');
                setOrders(activeOrders);
            } catch (error) {
                toast({ title: "Error", description: "Could not load active orders.", variant: "destructive" });
            } finally {
                setLoading(false);
            }
        };
        fetchOrders();
    }, [toast]);
    
    const handleItemQuantityChange = (itemId: string, quantity: number | undefined) => {
        setSelectedItems(prev => ({
            ...prev,
            [itemId]: quantity
        }));
    }

    const handleSavePlan = () => {
        // TODO: Implement saving logic
        console.log("Saving Press 1 Plan for", dateParam, {
            orderId: selectedOrder?.id,
            items: selectedItems
        });
        toast({ title: "Plan Saved", description: "Press 1 production plan has been saved." });
        router.push(`/production/plan?date=${dateParam}`);
    };

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                    <PageHeader 
                        title="Press 1 Production Plan"
                        description={`Planning for ${format(selectedDate, 'PPP')}`}
                    />
                    <Button asChild variant="outline">
                        <Link href={`/production/plan?date=${dateParam}`}>
                            <ArrowLeft />
                            <span>Back to Plan</span>
                        </Link>
                    </Button>
                </div>
                
                <Card>
                    <CardHeader>
                        <CardTitle>Select an Order</CardTitle>
                        <CardDescription>Choose an active order to plan for production.</CardDescription>
                    </CardHeader>
                    <CardContent>
                         {loading ? (
                            <div className="flex items-center justify-center p-8">
                                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                            </div>
                        ) : (
                             <Popover open={isOrderPopoverOpen} onOpenChange={setOrderPopoverOpen}>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" role="combobox" className={cn("w-full justify-between", !selectedOrder && "text-muted-foreground")}>
                                        {selectedOrder ? `Order #${selectedOrder.id.substring(0,6)}... (${selectedOrder.customerName})` : "Select an order"}
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <Command>
                                        <CommandInput placeholder="Search by Order ID or Customer..." />
                                        <CommandList>
                                            <CommandEmpty>No active orders found.</CommandEmpty>
                                            <CommandGroup>
                                                {orders.map((order) => (
                                                    <CommandItem value={`${order.id} ${order.customerName}`} key={order.id} onSelect={() => {
                                                        setSelectedOrder(order);
                                                        setSelectedItems({});
                                                        setOrderPopoverOpen(false);
                                                    }}>
                                                        <Check className={cn("mr-2 h-4 w-4", order.id === selectedOrder?.id ? "opacity-100" : "opacity-0")} />
                                                        <span>#{order.id.substring(0,6)}... - <strong>{order.customerName}</strong></span>
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                        )}
                    </CardContent>
                </Card>

                {selectedOrder && (
                    <Card>
                        <CardHeader>
                            <CardTitle>Select Items for Production</CardTitle>
                            <CardDescription>Choose items from order #{selectedOrder.id.substring(0,6)}... and specify the quantity to produce.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {selectedOrder.items.map((item) => (
                                <ItemSelectionCard 
                                    key={item.id}
                                    item={item}
                                    onQuantityChange={handleItemQuantityChange}
                                />
                            ))}
                        </CardContent>
                         <div className="p-6 pt-0 flex justify-end">
                            <Button onClick={handleSavePlan}>
                                Save Press 1 Plan
                            </Button>
                        </div>
                    </Card>
                )}
            </div>
        </MainLayout>
    );
}
