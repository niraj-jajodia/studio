
"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { OrderForm } from "@/components/orders/order-form";
import { getOrders } from "@/data/mock-data";
import { notFound } from "next/navigation";
import { Order } from "@/lib/types";


export default function EditOrderPage({ params }: { params: { id: string } }) {
    const [order, setOrder] = React.useState<Order | undefined>(undefined);
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        const allOrders = getOrders();
        const foundOrder = allOrders.find(o => o.id === params.id);
        setOrder(foundOrder);
        setLoading(false);
    }, [params.id]);


    if (loading) {
        return <div>Loading...</div>;
    }

    if (!order) {
        notFound();
    }

    return (
        <div className="flex flex-col gap-8">
            <PageHeader 
                title={`Edit Order ${order.id}`}
            />
             <OrderForm order={order} />
        </div>
    );
}
