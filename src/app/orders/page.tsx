

"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import Link from "next/link";
import { PlusCircle } from "lucide-react";
import { OrdersList } from "@/components/orders/orders-list";
import { getOrdersFirebase } from "@/data/firebase-data";
import { Order } from "@/lib/types";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MainLayout } from "@/components/layout/main-layout";

export default function OrdersPage() {
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [loading, setLoading] = React.useState(true);

    const fetchOrders = async () => {
        setLoading(true);
        const firebaseOrders = await getOrdersFirebase();
        setOrders(firebaseOrders);
        setLoading(false);
    };

    React.useEffect(() => {
        fetchOrders();
    }, []);

    const activeOrders = orders.filter(o => ['active', 'on-hold'].includes(o.status));

    if (loading) {
        return <div>Loading Orders...</div>;
    }

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                    <PageHeader title="Active Orders" description={`You have ${activeOrders.length} active orders.`} />
                    <Button asChild>
                        <Link href="/orders/new">
                            <PlusCircle />
                            <span>New Order</span>
                        </Link>
                    </Button>
                </div>
                <OrdersList orders={activeOrders} onOrdersChange={fetchOrders} />
            </div>
        </MainLayout>
    );
}
