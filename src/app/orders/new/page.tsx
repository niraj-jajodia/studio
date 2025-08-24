
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { OrderForm } from "@/components/orders/order-form";
import { useAuth } from "@/context/auth-context";
import { Order } from "@/lib/types";

export default function NewOrderPage() {
    const { orderToDuplicate, setOrderToDuplicate } = useAuth();
    const [duplicatedOrder, setDuplicatedOrder] = React.useState<Order | null>(null);

    React.useEffect(() => {
        if (orderToDuplicate) {
            // Create a mutable copy and reset key fields for the new draft
            const newDraftOrder: Order = {
                ...orderToDuplicate,
                id: '', // New ID will be generated on save
                status: 'draft',
                createdAt: new Date(),
                updatedAt: new Date(),
                expectedDispatchDate: undefined as any, // User must set a new date
                loadingSlipUrl: '',
                invoiceUrl: '',
                totalWeight: 0,
                items: orderToDuplicate.items.map(item => ({
                    ...item,
                    id: `new-${Date.now()}-${Math.random()}`, // Ensure new unique ID for each item
                    orderItemStatus: '',
                    remainingqty: item.quantity,
                    isFulfilledFromStock: false,
                })),
            };
            setDuplicatedOrder(newDraftOrder);
            // Clear the global state so it's not reused accidentally
            setOrderToDuplicate(null);
        }
    }, [orderToDuplicate, setOrderToDuplicate]);

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title="New Order" />
                <OrderForm order={duplicatedOrder} />
            </div>
        </MainLayout>
    );
}
