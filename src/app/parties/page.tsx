
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { PlusCircle, Loader2, Pencil, Trash2, Eye, ArrowLeft, Filter } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Customer, Order, OrderStatus } from "@/lib/types";
import { getCustomersFirebase, deleteCustomerFirebase, getOrdersByCustomerId } from "@/data/firebase-data";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const statusColors: Record<Order['status'], string> = {
    active: "border-blue-500 text-blue-500",
    "on-hold": "border-yellow-500 text-yellow-500",
    completed: "border-green-500 text-green-500",
    dispatched: "border-purple-500 text-purple-500",
    cancelled: "border-red-500 text-red-500",
    draft: "border-gray-500 text-gray-500",
};

interface OrdersModalProps {
    isOpen: boolean;
    onClose: () => void;
    customer: Customer | null;
    orders: Order[];
    loading: boolean;
    onViewOrder: (order: Order) => void;
}

function OrdersModal({ isOpen, onClose, customer, orders, loading, onViewOrder }: OrdersModalProps) {
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-3xl">
                <DialogHeader>
                    <DialogTitle>Orders for {customer?.name}</DialogTitle>
                </DialogHeader>
                 <div className="max-h-[60vh] overflow-y-auto pr-2">
                     {loading ? (
                         <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin" /></div>
                    ) : orders.length === 0 ? (
                        <div className="text-center p-8 text-muted-foreground">No orders found for this customer.</div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Order ID</TableHead>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Status</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {orders.map(order => (
                                    <TableRow key={order.id}>
                                        <TableCell>
                                            <Button variant="link" className="p-0 h-auto" onClick={() => onViewOrder(order)}>
                                                {order.id.substring(0,6)}...
                                            </Button>
                                        </TableCell>
                                        <TableCell>{format(new Date(order.createdAt), "PPP")}</TableCell>
                                        <TableCell><Badge variant="outline" className={statusColors[order.status]}>{order.status}</Badge></TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function CustomerOrderDetailsModal({ order, onClose }: { order: Order | null, onClose: () => void }) {
    if (!order) return null;

    return (
        <Dialog open={!!order} onOpenChange={onClose}>
            <DialogContent className="max-w-4xl">
                 <DialogHeader>
                    <DialogTitle>Order Details #{order.id.substring(0,6)}...</DialogTitle>
                    <DialogDescription>For {order.customerName} on {format(new Date(order.createdAt), "PPP")}</DialogDescription>
                </DialogHeader>
                 <div className="max-h-[60vh] overflow-y-auto pr-4">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Item Details</TableHead>
                                <TableHead>Qty</TableHead>
                                <TableHead>Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {order.items.map((item, index) => (
                                <TableRow key={item.id || index}>
                                    <TableCell>
                                        <div className="font-medium">{item.boardType} {item.thickness}mm {item.size}ft</div>
                                        <div className="text-sm text-muted-foreground">
                                            {item.lamination} {item.laminateFinish && `- ${item.laminateFinish}`}
                                        </div>
                                         <div className="text-xs text-muted-foreground">
                                            {item.side1Design}{item.side2Design && ` / ${item.side2Design}`}
                                        </div>
                                    </TableCell>
                                    <TableCell>{item.quantity.toLocaleString('en-IN')}</TableCell>
                                    <TableCell><Badge variant="secondary">{item.orderItemStatus || "N/A"}</Badge></TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                 </div>
                 <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}


export default function ManageCustomersPage() {
    const { setIsNavigating } = useAuth();
    const [customers, setCustomers] = React.useState<Customer[]>([]);
    const [loading, setLoading] = React.useState(true);
    const { toast } = useToast();
    const [customerToDelete, setCustomerToDelete] = React.useState<Customer | null>(null);
    const [customerToViewOrders, setCustomerToViewOrders] = React.useState<Customer | null>(null);
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [loadingOrders, setLoadingOrders] = React.useState(false);
    const [selectedOrderDetails, setSelectedOrderDetails] = React.useState<Order | null>(null);
    const [filterText, setFilterText] = React.useState("");
    const [isFilterVisible, setIsFilterVisible] = React.useState(false);

    const fetchCustomers = React.useCallback(async () => {
        try {
            setLoading(true);
            const data = await getCustomersFirebase();
            const filteredData = data.filter(c => c.name.toLowerCase() !== 'stock');
            const sortedData = filteredData.sort((a, b) => a.name.localeCompare(b.name));
            setCustomers(sortedData);
        } catch (error) {
            toast({
                title: "Error fetching customers",
                description: "Could not load the customer list. Please try again.",
                variant: "destructive"
            });
        } finally {
            setLoading(false);
        }
    }, [toast]);
    
    React.useEffect(() => {
        fetchCustomers();
    }, [fetchCustomers]);

    const handleToggleFilter = () => {
        const newVisibility = !isFilterVisible;
        if (!newVisibility) {
            setFilterText("");
        }
        setIsFilterVisible(newVisibility);
    };
    
    const filteredCustomers = React.useMemo(() => {
        if (!filterText) {
            return customers;
        }
        return customers.filter(customer =>
            customer.name.toLowerCase().includes(filterText.toLowerCase())
        );
    }, [customers, filterText]);


    const handleDelete = async () => {
        if (!customerToDelete) return;
        try {
            await deleteCustomerFirebase(customerToDelete.id);
            toast({ title: "Success", description: "Customer deleted successfully.", variant: "destructive" });
            fetchCustomers();
        } catch (error) {
             toast({ title: "Error", description: "Failed to delete customer.", variant: "destructive" });
        } finally {
            setCustomerToDelete(null);
        }
    };
    
    const handleViewOrders = async (customer: Customer) => {
        setCustomerToViewOrders(customer);
        setLoadingOrders(true);
        try {
            const customerOrders = await getOrdersByCustomerId(customer.id);
            setOrders(customerOrders);
        } catch (error) {
            toast({ title: "Error", description: "Could not fetch orders for this customer.", variant: "destructive" });
        } finally {
            setLoadingOrders(false);
        }
    };
    
    const handleViewOrderDetails = (order: Order) => {
        setSelectedOrderDetails(order);
    };

    return (
        <MainLayout>
            <AlertDialog open={!!customerToDelete} onOpenChange={setCustomerToDelete}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete the customer "{customerToDelete?.name}". This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            
            <OrdersModal 
                isOpen={!!customerToViewOrders}
                onClose={() => setCustomerToViewOrders(null)}
                customer={customerToViewOrders}
                orders={orders}
                loading={loadingOrders}
                onViewOrder={handleViewOrderDetails}
            />

            <CustomerOrderDetailsModal 
                order={selectedOrderDetails}
                onClose={() => setSelectedOrderDetails(null)}
            />

            <div className="flex flex-col gap-4">
                 <div className="flex items-center justify-between">
                    <PageHeader
                        title="Manage Parties"
                        description={`You have ${customers.length} customers.`}
                    />
                    <div className="flex gap-2">
                        <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href="/">
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back to Home
                            </Link>
                        </Button>
                         <Button 
                            variant="outline" 
                            size="icon" 
                            onClick={handleToggleFilter}
                            className={cn(isFilterVisible && "bg-accent text-accent-foreground")}
                         >
                            <Filter className="h-4 w-4" />
                        </Button>
                        <Button asChild onClick={() => setIsNavigating(true)}>
                            <Link href="/parties/new">
                                <PlusCircle className="mr-2 h-4 w-4" />
                                New Customer
                            </Link>
                        </Button>
                    </div>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center p-8">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : (
                    <Card>
                        <CardHeader>
                            <CardTitle>Customer List</CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                             {isFilterVisible && (
                                <div className="px-4 pb-4 border-b">
                                    <Input
                                        placeholder="Filter by party name..."
                                        value={filterText}
                                        onChange={(e) => setFilterText(e.target.value)}
                                    />
                                </div>
                            )}
                             {filteredCustomers.length > 0 ? (
                                <div className="space-y-2 p-4">
                                    {filteredCustomers.map(customer => (
                                        <div key={customer.id} className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50">
                                            <div>
                                                <p className="font-semibold">{customer.name}</p>
                                                <p className="text-sm text-muted-foreground">{customer.contactNumber}</p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <Button variant="ghost" size="icon" onClick={() => handleViewOrders(customer)}><Eye className="h-4 w-4" /></Button>
                                                <Button variant="ghost" size="icon" asChild><Link href={`/parties/${customer.id}/edit`} onClick={() => setIsNavigating(true)}><Pencil className="h-4 w-4" /></Link></Button>
                                                <Button variant="ghost" size="icon" onClick={() => setCustomerToDelete(customer)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                             ) : (
                                <div className="text-center p-8 text-muted-foreground">
                                    {filterText ? "No customers match your filter." : 'No customers found. Click "New Customer" to get started.'}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                )}
            </div>
        </MainLayout>
    );
}
