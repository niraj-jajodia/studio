
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { DispatchForm } from "@/components/dispatch/dispatch-form";
import { useSearchParams, useParams } from "next/navigation";
import { getDispatchPlanById } from "@/data/dispatch-data";
import { DispatchPlan } from "@/lib/types";
import { Loader2 } from "lucide-react";

export default function EditDispatchPage() {
    const params = useParams();
    const searchParams = useSearchParams();
    const id = params.id as string;
    const date = searchParams.get('date');
    const [plan, setPlan] = React.useState<DispatchPlan | null>(null);
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        if (!id || !date) return;
        const fetchPlan = async () => {
            const fetchedPlan = await getDispatchPlanById(date, id);
            setPlan(fetchedPlan);
            setLoading(false);
        }
        fetchPlan();
    }, [id, date]);


    if (loading) {
      return <MainLayout><div className="flex justify-center items-center h-full"><Loader2 className="h-8 w-8 animate-spin" /></div></MainLayout>;
    }

    if (!plan) {
        return <MainLayout><div>Dispatch plan not found.</div></MainLayout>
    }

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title={`Edit Dispatch Plan ${plan.id.substring(0, 6)}...`} description="Update the details of this dispatch plan." />
                <DispatchForm plan={plan} />
            </div>
        </MainLayout>
    );
}
