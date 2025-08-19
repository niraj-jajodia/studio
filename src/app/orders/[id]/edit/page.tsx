

"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { OrderForm } from "@/components/orders/order-form";
import { notFound } from "next/navigation";
import { Order } from "@/lib/types";
import { getOrderByIdFirebase } from "@/data/firebase-data";
import { MainLayout } from "@/components/layout/main-layout";


export default function EditOrderPage({ params }: { params: { id: string } }) {
    const id = React.use(params).id;
    const [order, setOrder] = React.useState<Order | null>(null);
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
       const fetchOrder = async () => {
            const foundOrder = await getOrderByIdFirebase(id);
            setOrder(foundOrder);
            setLoading(false);
        }
        fetchOrder();
    }, [id]);


    if (loading) {
        return <div>Loading...</div>;
    }

    if (!order) {
        notFound();
    }

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader 
                    title={`Edit Order ${order.id.substring(0,6)}...`}
                />
                 <OrderForm order={order} />
            </div>
        </MainLayout>
    );
}
