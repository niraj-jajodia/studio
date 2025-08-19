
import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { OrdersList } from "@/components/orders/orders-list";
import { getOrdersFirebase } from "@/data/firebase-data";
import { MainLayout } from "@/components/layout/main-layout";

export default async function PastOrdersPage() {
    const orders = await getOrdersFirebase();
    const pastOrders = orders.filter(o => ['completed', 'cancelled'].includes(o.status));

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                    <PageHeader title="Past Orders" description={`You have ${pastOrders.length} past orders.`} />
                </div>
                <OrdersList initialOrders={pastOrders} />
            </div>
        </MainLayout>
    );
}
