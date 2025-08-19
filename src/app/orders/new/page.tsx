import { PageHeader } from "@/components/layout/page-header";
import { OrderForm } from "@/components/orders/order-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function NewOrderPage() {
    return (
        <div className="flex flex-col gap-8">
            <PageHeader title="New Order" description="Fill out the form to create a new customer order." />
            <Card>
                <CardHeader>
                    <CardTitle>Order Details</CardTitle>
                </CardHeader>
                <CardContent>
                    <OrderForm />
                </CardContent>
            </Card>
        </div>
    );
}
