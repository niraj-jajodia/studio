import { PageHeader } from "@/components/layout/page-header";
import { OrderForm } from "@/components/orders/order-form";

export default function NewOrderPage() {
    return (
        <div className="flex flex-col gap-8">
            <PageHeader title="New Order" />
            <OrderForm />
        </div>
    );
}

    