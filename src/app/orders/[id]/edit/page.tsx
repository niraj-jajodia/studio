
import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { OrderForm } from "@/components/orders/order-form";
import { notFound } from "next/navigation";
import { getOrderByIdFirebase } from "@/data/firebase-data";
import { MainLayout } from "@/components/layout/main-layout";


export default async function EditOrderPage({ params }: { params: { id: string } }) {
    const { id } = params;
    const order = await getOrderByIdFirebase(id);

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
