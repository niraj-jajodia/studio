
"use client";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { CustomerForm } from "../customer-form";

export default function NewCustomerPage() {
    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title="New Customer" description="Add a new customer to your records." />
                <CustomerForm />
            </div>
        </MainLayout>
    )
}
