

"use client";

import * as React from "react";
import { Suspense } from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { DispatchForm } from "@/components/dispatch/dispatch-form";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

function NewDispatchContent() {
    const searchParams = useSearchParams();
    const dateParam = searchParams.get('date');

    const defaultDate = dateParam ? new Date(dateParam) : new Date();

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title="New Dispatch Plan" description="Create a new plan for vehicle dispatch." />
                <DispatchForm defaultDate={defaultDate} />
            </div>
        </MainLayout>
    );
}

export default function NewDispatchPage() {
    return (
        <Suspense fallback={<MainLayout><div className="flex justify-center items-center h-full"><Loader2 className="h-8 w-8 animate-spin" /></div></MainLayout>}>
            <NewDispatchContent />
        </Suspense>
    );
}
