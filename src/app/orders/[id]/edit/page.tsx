import { PageHeader } from "@/components/layout/page-header";
import { OrderForm } from "@/components/orders/order-form";
import { mockOrders } from "@/data/mock-data";
import { notFound } from "next/navigation";


export default function EditOrderPage({ params }: { params: { id: string } }) {
    const order = mockOrders.find(o => o.id === params.id);

    if (!order) {
        notFound();
    }

    return (
        <div className="flex flex-col gap-8">
            <PageHeader 
                title={`Edit Order ${order.id}`}
            />
             <OrderForm order={order} />
        </div>
    );
}
