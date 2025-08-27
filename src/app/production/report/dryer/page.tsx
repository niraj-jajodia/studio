
import * as React from "react";
import { Suspense } from "react";
import { DryerReportClientPage } from "./dryer-report-client-page";
import { MainLayout } from "@/components/layout/main-layout";
import { Loader2 } from "lucide-react";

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
