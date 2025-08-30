
"use client";

import * as React from "react";
import dynamic from 'next/dynamic';
import { Suspense } from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { Loader2 } from "lucide-react";

const Press1ReportClientPage = dynamic(() =>
    import('./press-1-report-client-page').then(mod => mod.Press1ReportClientPage),
    { ssr: false }
);


function Press1ReportLoading() {
    return (
        <MainLayout>
            <div className="flex justify-center items-center h-full">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        </MainLayout>
    );
}

export default function Press1ProductionReportPage() {
    return (
        <Suspense fallback={<Press1ReportLoading />}>
            <Press1ReportClientPage />
        </Suspense>
    );
}
