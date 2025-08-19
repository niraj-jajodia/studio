
"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { OrdersList } from "@/components/orders/orders-list";
import { getOrdersFirebase } from "@/data/firebase-data";
import { Order } from "@/lib/types";
import { MainLayout } from "@/components/layout/main-layout";

export default function PastOrdersPage() {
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

    const pastOrders = orders.filter(o => ['completed', 'cancelled'].includes(o.status));

     if (loading) {
        return <MainLayout><div>Loading Past Orders...</div></MainLayout>;
    }

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                    <PageHeader title="Past Orders" description={`You have ${pastOrders.length} past orders.`} />
                </div>
                <OrdersList orders={pastOrders} onOrdersChange={fetchOrders} />
            </div>
        </MainLayout>
    );
}
