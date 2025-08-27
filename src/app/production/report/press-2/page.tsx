
import * as React from "react";
import { Suspense } from "react";
import { Press2ReportClientPage } from "./press-2-report-client-page";
import { MainLayout } from "@/components/layout/main-layout";
import { Loader2 } from "lucide-react";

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
