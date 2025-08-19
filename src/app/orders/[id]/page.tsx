

"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { Order, OrderItem, OrderStatus } from "@/lib/types";
import { format } from "date-fns";
import { ArrowLeft, Calendar, Contact, Hash, Info, Pencil, Truck, FileText } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { getOrderByIdFirebase } from "@/data/firebase-data";
import { MainLayout } from "@/components/layout/main-layout";

const statusColors: Record<OrderStatus, string> = {
    active: "border-blue-500 text-blue-500",
    "on-hold": "border-yellow-500 text-yellow-500",
    completed: "border-green-500 text-green-500",
    cancelled: "border-red-500 text-red-500",
};

function InfoPill({ icon: Icon, label, value, href }: { icon: React.ElementType, label: string, value: string, href?: string }) {
    const content = (
         <div className="flex items-start gap-3 rounded-lg border p-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
            </div>
            <div>
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="text-base font-semibold truncate">{value}</p>
            </div>
        </div>
    );

    if (href) {
        return <a href={href} target="_blank" rel="noopener noreferrer" className="transition-transform duration-200 hover:-translate-y-1 block">{content}</a>
    }

    return content;
}

type GroupedItem = {
    boardType: string;
    thickness: number;
    size: string;
    totalQuantity: number;
    subItems: OrderItem[];
};

export default function OrderDetailsPage({ params }: { params: { id: string } }) {
    const [order, setOrder] = React.useState<Order | null>(null);
    const [loading, setLoading] = React.useState(true);
    
    const { id } = params;

    React.useEffect(() => {
        const fetchOrder = async () => {
            const foundOrder = await getOrderByIdFirebase(id);
            setOrder(foundOrder);
            setLoading(false);
        }
        fetchOrder();
    }, [id]);


    const groupedItems = React.useMemo(() => {
        if (!order || !order.items) return [];
        const groups: Record<string, GroupedItem> = {};
        for (const item of order.items) {
            const key = `${item.boardType}-${item.thickness}-${item.size}`;
            if (!groups[key]) {
                groups[key] = {
                    boardType: item.boardType,
                    thickness: item.thickness,
                    size: item.size,
                    totalQuantity: 0,
                    subItems: [],
                };
            }
            groups[key].totalQuantity += item.quantity;
            groups[key].subItems.push(item);
        }
        return Object.values(groups);
    }, [order]);
    
    if (loading) {
        return <div>Loading...</div>;
    }

    if (!order) {
        notFound();
    }

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <div className="flex items-start justify-between">
                    <PageHeader 
                        title={`Order ${order.id.substring(0,6)}...`}
                        description={`Details for order placed by ${order.customerName}.`}
                    />
                    <div className="flex items-center gap-2">
                         <Button asChild variant="outline">
                            <Link href="/orders">
                                <ArrowLeft />
                                <span>Back to Orders</span>
                            </Link>
                        </Button>
                        <Button asChild>
                            <Link href={`/orders/${order.id}/edit`}>
                                <Pencil />
                                <span>Edit Order</span>
                            </Link>
                        </Button>
                    </div>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>Customer & Order Info</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
                        <InfoPill icon={Hash} label="Order ID" value={`${order.id.substring(0,6)}...`} />
                        <InfoPill icon={Contact} label="Customer Name" value={order.customerName} />
                        <InfoPill icon={Truck} label="Expected Dispatch" value={format(new Date(order.expectedDispatchDate), "PPP")} />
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
                        <Accordion type="multiple" className="w-full">
                            {groupedItems.map((group, index) => (
                                <AccordionItem value={`item-${index}`} key={index}>
                                    <AccordionTrigger className="hover:no-underline">
                                        <div className="grid grid-cols-4 w-full text-left">
                                            <div className="font-medium">{group.boardType}</div>
                                            <div className="text-muted-foreground">{group.thickness}mm</div>
                                            <div className="text-muted-foreground">{group.size} ft</div>
                                            <div className="font-medium text-right pr-4">{group.totalQuantity}</div>
                                        </div>
                                    </AccordionTrigger>
                                    <AccordionContent>
                                        <div className="px-4 py-2 bg-muted/50 rounded-md">
                                            <Table>
                                                <TableHeader>
                                                    <TableRow>
                                                        <TableHead>Lamination</TableHead>
                                                        <TableHead>Finish</TableHead>
                                                        <TableHead>Design 1</TableHead>
                                                        <TableHead>Design 2</TableHead>
                                                        <TableHead>PVC</TableHead>
                                                        <TableHead className="text-right">Quantity</TableHead>
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody>
                                                    {group.subItems.map(item => (
                                                        <TableRow key={item.id}>
                                                            <TableCell>{item.lamination || '-'}</TableCell>
                                                            <TableCell>{item.laminateFinish || '-'}</TableCell>
                                                            <TableCell>{item.side1Design || '-'}</TableCell>
                                                            <TableCell>{item.side2Design || '-'}</TableCell>
                                                            <TableCell>{item.pvc || '-'}</TableCell>
                                                            <TableCell className="text-right">{item.quantity}</TableCell>
                                                        </TableRow>
                                                    ))}
                                                </TableBody>
                                            </Table>
                                        </div>
                                    </AccordionContent>
                                </AccordionItem>
                            ))}
                        </Accordion>
                    </CardContent>
                </Card>

                {(order.loadingSlipUrl || order.invoiceUrl) && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                               <FileText className="h-5 w-5 text-primary"/>
                               Documents
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
                            {order.loadingSlipUrl && (
                                <InfoPill icon={FileText} label="Loading Slip" value="View PDF" href={order.loadingSlipUrl} />
                            )}
                             {order.invoiceUrl && (
                                <InfoPill icon={FileText} label="Invoice" value="View PDF" href={order.invoiceUrl} />
                            )}
                        </CardContent>
                    </Card>
                )}

                {order.specialNotes && (
                     <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Info className="h-5 w-5 text-primary"/>
                                Special Notes
                            </Title>
                        </CardHeader>
                        <CardContent>
                           <p className="text-muted-foreground">{order.specialNotes}</p>
                        </CardContent>
                    </Card>
                )}
            </div>
        </MainLayout>
    );
}
