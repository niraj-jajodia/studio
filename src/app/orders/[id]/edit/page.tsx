import { PageHeader } from "@/components/layout/page-header";
import { OrderForm } from "@/components/orders/order-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
                description="Update the details for this customer order." 
            />
            <Card>
                <CardHeader>
                    <CardTitle>Order Details</CardTitle>
                </CardHeader>
                <CardContent>
                    <OrderForm order={order} />
                </CardContent>
            </Card>
        </div>
    );
}
