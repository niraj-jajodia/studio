
import * as React from "react";
import { Suspense } from "react";
import { Press1PlanClientPage } from "./press-1-plan-client-page";
import { MainLayout } from "@/components/layout/main-layout";
import { Loader2 } from "lucide-react";

function Press1PlanLoading() {
    return (
        <MainLayout>
            <div className="flex justify-center items-center h-full">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        </MainLayout>
    );
}

export default function Press1ProductionPlanPage() {
    return (
        <Suspense fallback={<Press1PlanLoading />}>
            <Press1PlanClientPage />
        </Suspense>
    );
}
