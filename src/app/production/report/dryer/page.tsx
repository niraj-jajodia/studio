
"use client";

import * as React from "react";
import { Suspense } from "react";
import dynamic from 'next/dynamic';
import { MainLayout } from "@/components/layout/main-layout";
import { Loader2 } from "lucide-react";

const DryerReportClientPage = dynamic(() => import('./dryer-report-client-page').then(mod => mod.DryerReportClientPage), { ssr: false });

function DryerReportLoading() {
    return (
        <MainLayout>
            <div className="flex justify-center items-center h-full">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        </MainLayout>
    );
}

export default function DryerProductionReportPage() {
    return (
        <Suspense fallback={<DryerReportLoading />}>
            <DryerReportClientPage />
        </Suspense>
    );
}
