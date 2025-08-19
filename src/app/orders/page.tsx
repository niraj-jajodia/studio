
"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import Link from "next/link";
import { PlusCircle } from "lucide-react";
import { OrdersList } from "@/components/orders/orders-list";
import { getOrders } from "@/data/mock-data";

export default function OrdersPage() {
    // Reading from localStorage on client-side
    const [orders, setOrders] = React.useState(getOrders());

    React.useEffect(() => {
        setOrders(getOrders());
    }, []);

    return (
        <div className="flex flex-col gap-8">
            <div className="flex items-center justify-between">
                <PageHeader title="Orders" description={`You have ${orders.length} total orders.`} />
                <Button asChild>
                    <Link href="/orders/new">
                        <PlusCircle />
                        <span>New Order</span>
                    </Link>
                </Button>
            </div>
            <OrdersList orders={orders} />
        </div>
    );
}
