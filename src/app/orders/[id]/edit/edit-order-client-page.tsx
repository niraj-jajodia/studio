
"use client";
import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { OrderForm } from "@/components/orders/order-form";
import { getOrderByIdFirebase } from "@/data/firebase-data";
import { MainLayout } from "@/components/layout/main-layout";
import { Order } from "@/lib/types";
import { Loader2 } from "lucide-react";


export function EditOrderClientPage({ id }: { id: string }) {
    const [order, setOrder] = React.useState<Order | null>(null);
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
      if (!id) return;
      const fetchOrder = async () => {
        const fetchedOrder = await getOrderByIdFirebase(id);
        setOrder(fetchedOrder);
        setLoading(false);
      }
      fetchOrder();
    }, [id]);


    if (loading) {
      return <MainLayout><div className="flex justify-center items-center h-full"><Loader2 className="h-8 w-8 animate-spin" /></div></MainLayout>;
    }
    
    if (!order) {
        return <MainLayout><div>Order not found.</div></MainLayout>
    }

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader 
                    title={`Edit Order ${order.id.substring(0,6)}...`}
                />
                 <OrderForm order={order} />
            </div>
        </MainLayout>
    );
}
