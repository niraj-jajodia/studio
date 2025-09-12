
"use client";

import * as React from "react";
import { Suspense } from "react";
import dynamic from 'next/dynamic';
import { MainLayout } from "@/components/layout/main-layout";
import { Loader2 } from "lucide-react";

const Press2ReportClientPage = dynamic(() => import('./press-2-report-client-page').then(mod => mod.Press2ReportClientPage), { ssr: false });

function Press2ReportLoading() {
    return (
        <MainLayout>
            <div className="flex justify-center items-center h-full">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        </MainLayout>
    );
}

export default function Press2ProductionReportPage() {
    return (
        <Suspense fallback={<Press2ReportLoading />}>
            <Press2ReportClientPage />
        </Suspense>
    );
}
