
"use client";

import * as React from "react";
import dynamic from 'next/dynamic';
import { Suspense } from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { Loader2 } from "lucide-react";

const Press2PlanClientPage = dynamic(() =>
    import('./press-2-plan-client-page').then(mod => mod.Press2PlanClientPage),
    { ssr: false }
);


function Press2PlanLoading() {
    return (
        <MainLayout>
            <div className="flex justify-center items-center h-full">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        </MainLayout>
    );
}

export default function Press2ProductionPlanPage() {
    return (
        <Suspense fallback={<Press2PlanLoading />}>
            <Press2PlanClientPage />
        </Suspense>
    );
}
