
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { OrderForm } from "@/components/orders/order-form";
import { useAuth } from "@/context/auth-context";
import { Order } from "@/lib/types";

export default function NewOrderPage() {
    const { orderToDuplicate, setOrderToDuplicate } = useAuth();
    
    // Prepare the duplicated order data directly for the form
    let duplicatedOrder: Order | null = null;
    if (orderToDuplicate) {
        duplicatedOrder = {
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
    }
    
    // Clear the global state after the component has rendered with the duplicated data
    React.useEffect(() => {
        if (orderToDuplicate) {
            setOrderToDuplicate(null);
        }
    }, [orderToDuplicate, setOrderToDuplicate]);


    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title="New Order" />
                <OrderForm 
                    key={orderToDuplicate ? orderToDuplicate.id : 'new-order'}
                    order={duplicatedOrder} 
                />
            </div>
        </MainLayout>
    );
}
