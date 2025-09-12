
"use client";

import * as React from "react";
import { Suspense } from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { Loader2 } from "lucide-react";
import dynamic from 'next/dynamic';

const PackingPlanClientPage = dynamic(() => import('./packing-plan-client-page'), { ssr: false });


function PackingPlanLoading() {
    return (
        <MainLayout>
            <div className="flex justify-center items-center h-full">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        </MainLayout>
    );
}

export default function PackingProductionPlanPage() {
    return (
        <Suspense fallback={<PackingPlanLoading />}>
            <PackingPlanClientPage />
        </Suspense>
    );
}
