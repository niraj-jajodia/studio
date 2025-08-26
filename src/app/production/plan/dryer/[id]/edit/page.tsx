"use client";

import * as React from "react";
import { Suspense } from "react";
import { EditDryerDesignClientPage } from "./edit-dryer-client-page";
import { MainLayout } from "@/components/layout/main-layout";
import { Loader2 } from "lucide-react";

function EditDryerDesignLoading() {
    return (
        <MainLayout>
            <div className="flex justify-center items-center h-full">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        </MainLayout>
    );
}

export default function EditDryerDesignPage() {
    return (
        <Suspense fallback={<EditDryerDesignLoading />}>
            <EditDryerDesignClientPage />
        </Suspense>
    );
}
