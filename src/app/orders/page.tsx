
import * as React from "react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import Link from "next/link";
import { PlusCircle } from "lucide-react";
import { OrdersList } from "@/components/orders/orders-list";
import { getOrdersFirebase } from "@/data/firebase-data";
import { MainLayout } from "@/components/layout/main-layout";

export default async function OrdersPage() {
    const orders = await getOrdersFirebase();
    const activeOrders = orders.filter(o => ['active', 'on-hold'].includes(o.status));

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
                <OrdersList initialOrders={activeOrders} />
            </div>
        </MainLayout>
    );
}
