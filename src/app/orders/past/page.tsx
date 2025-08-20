
"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { OrdersList } from "@/components/orders/orders-list";
import { MainLayout } from "@/components/layout/main-layout";
import { getOrdersFirebase } from "@/data/firebase-data";
import { OrderStatus } from "@/lib/types";

const relevantStatuses: OrderStatus[] = ['completed', 'cancelled'];

export default function PastOrdersPage() {
    const [pastOrderCount, setPastOrderCount] = React.useState(0);
    const [loading, setLoading] = React.useState(true);
    
    React.useEffect(() => {
        const fetchCount = async () => {
            setLoading(true);
            const orders = await getOrdersFirebase();
            const pastOrders = orders.filter(o => relevantStatuses.includes(o.status));
            setPastOrderCount(pastOrders.length);
            setLoading(false);
        };
        fetchCount();
    }, []);

    const description = loading ? "Loading orders..." : `You have ${pastOrderCount} past orders.`;


    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                    <PageHeader title="Past Orders" description={description} />
                </div>
                <OrdersList availableStatuses={relevantStatuses} />
            </div>
        </MainLayout>
    );
}

    
