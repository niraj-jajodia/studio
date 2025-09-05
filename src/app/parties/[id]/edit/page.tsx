
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { CustomerForm } from "../../customer-form";
import { getCustomerByIdFirebase } from "@/data/firebase-data";
import { Customer } from "@/lib/types";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";


export default function EditCustomerPage({ params }: { params: { id: string }}) {
    const { id } = params;
    const { toast } = useToast();
    const router = useRouter();
    const [customer, setCustomer] = React.useState<Customer | null>(null);
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        if(!id) return;
        const fetchCustomer = async () => {
            const data = await getCustomerByIdFirebase(id);
            if(data) {
                setCustomer(data);
            } else {
                toast({ title: "Error", description: "Customer not found.", variant: "destructive" });
                router.push("/parties");
            }
            setLoading(false);
        }
        fetchCustomer();
    }, [id, toast, router]);

    if (loading) {
        return <MainLayout><div className="flex justify-center items-center h-full"><Loader2 className="h-8 w-8 animate-spin" /></div></MainLayout>;
    }
    
    if(!customer) {
        return <MainLayout><div>Customer not found.</div></MainLayout>
    }

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title={`Edit ${customer.name}`} description="Update customer details below." />
                <CustomerForm customer={customer} />
            </div>
        </MainLayout>
    )
}
