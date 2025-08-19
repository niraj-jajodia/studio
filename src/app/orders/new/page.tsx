
"use client";

import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { OrderForm } from "@/components/orders/order-form";

export default function NewOrderPage() {
    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title="New Order" />
                <OrderForm />
            </div>
        </MainLayout>
    );
}
