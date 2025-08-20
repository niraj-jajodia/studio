
"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import Link from "next/link";
import { PlusCircle } from "lucide-react";
import { OrdersList } from "@/components/orders/orders-list";
import { MainLayout } from "@/components/layout/main-layout";
import { getOrdersFirebase } from "@/data/firebase-data";
import { OrderStatus } from "@/lib/types";

const relevantStatuses: OrderStatus[] = ['active', 'on-hold', 'draft'];

export default function OrdersPage() {
    const [activeOrderCount, setActiveOrderCount] = React.useState(0);
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        const fetchCount = async () => {
            setLoading(true);
            const orders = await getOrdersFirebase();
            const activeOrders = orders.filter(o => relevantStatuses.includes(o.status));
            setActiveOrderCount(activeOrders.length);
            setLoading(false);
        };
        fetchCount();
    }, []);

    const description = loading ? "Loading orders..." : `You have ${activeOrderCount} active orders.`;

    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader title="Active Orders" description={description} />
                    <Button asChild>
                        <Link href="/orders/new">
                            <PlusCircle />
                            <span>New Order</span>
                        </Link>
                    </Button>
                </div>
                <OrdersList availableStatuses={relevantStatuses} />
            </div>
        </MainLayout>
    );
}

    
