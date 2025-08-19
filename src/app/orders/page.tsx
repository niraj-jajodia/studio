import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import Link from "next/link";
import { PlusCircle } from "lucide-react";
import { OrdersList } from "@/components/orders/orders-list";
import { mockOrders } from "@/data/mock-data";

export default function OrdersPage() {
    const orders = mockOrders; // In a real app, you'd fetch this from a database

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
