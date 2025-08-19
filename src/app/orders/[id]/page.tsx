
import * as React from "react";
import { notFound } from "next/navigation";
import { getOrderByIdFirebase } from "@/data/firebase-data";
import { MainLayout } from "@/components/layout/main-layout";
import { OrderDetailsClientPage } from "./order-details-client-page";


export default async function OrderDetailsPage({ params }: { params: { id: string } }) {
    const { id } = params;
    const order = await getOrderByIdFirebase(id);

    if (!order) {
        notFound();
    }

    return (
        <MainLayout>
            <OrderDetailsClientPage order={order} />
        </MainLayout>
    );
}
