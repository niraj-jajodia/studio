import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mockOrders } from "@/data/mock-data";
import { cn } from "@/lib/utils";
import { Order, OrderStatus } from "@/lib/types";
import { format } from "date-fns";
import { Calendar, Contact, Hash, Info, Pencil, Truck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

const statusColors: Record<OrderStatus, string> = {
    active: "border-blue-500 text-blue-500",
    "on-hold": "border-yellow-500 text-yellow-500",
    completed: "border-green-500 text-green-500",
    cancelled: "border-red-500 text-red-500",
};

function InfoPill({ icon: Icon, label, value }: { icon: React.ElementType, label: string, value: string }) {
    return (
        <div className="flex items-start gap-3 rounded-lg border p-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
            </div>
            <div>
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="text-base font-semibold">{value}</p>
            </div>
        </div>
    )
}

export default function OrderDetailsPage({ params }: { params: { id: string } }) {
    const order = mockOrders.find(o => o.id === params.id);

    if (!order) {
        notFound();
    }

    return (
        <div className="flex flex-col gap-8">
            <div className="flex items-start justify-between">
                <PageHeader 
                    title={`Order ${order.id}`}
                    description={`Details for order placed by ${order.customerName}.`}
                />
                 <Button asChild>
                    <Link href={`/orders/${order.id}/edit`}>
                        <Pencil />
                        <span>Edit Order</span>
                    </Link>
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Customer & Order Info</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
                    <InfoPill icon={Hash} label="Order ID" value={order.id} />
                    <InfoPill icon={Contact} label="Customer Name" value={order.customerName} />
                    <InfoPill icon={Truck} label="Expected Dispatch" value={format(order.expectedDispatchDate, "PPP")} />
                    <div className="flex items-start gap-3 rounded-lg border p-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <Calendar className="h-5 w-5" />
                        </div>
                        <div>
                            <p className="text-sm text-muted-foreground">Status</p>
                            <Badge variant="outline" className={cn("capitalize text-base", statusColors[order.status])}>
                                {order.status.replace('-', ' ')}
                            </Badge>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Order Items</CardTitle>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Board Type</TableHead>
                                <TableHead>Thickness</TableHead>
                                <TableHead>Size</TableHead>
                                <TableHead>Lamination</TableHead>
                                <TableHead className="text-right">Quantity</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {order.items.map(item => (
                                <TableRow key={item.id}>
                                    <TableCell>{item.boardType}</TableCell>
                                    <TableCell>{item.thickness}mm</TableCell>
                                    <TableCell>{item.size} ft</TableCell>
                                    <TableCell>{item.lamination}</TableCell>
                                    <TableCell className="text-right">{item.quantity}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            {order.specialNotes && (
                 <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Info className="h-5 w-5 text-primary"/>
                            Special Notes
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                       <p className="text-muted-foreground">{order.specialNotes}</p>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
