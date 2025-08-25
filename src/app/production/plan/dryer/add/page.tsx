
"use client";

import * as React from "react";
import { Suspense } from "react";
import { AddDryerDesignClientPage } from "./add-dryer-client-page";
import { MainLayout } from "@/components/layout/main-layout";
import { Loader2 } from "lucide-react";

function AddDryerDesignLoading() {
    return (
        <MainLayout>
            <div className="flex justify-center items-center h-full">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        </MainLayout>
    );
}

export default function AddDryerDesignPage() {
    return (
        <Suspense fallback={<AddDryerDesignLoading />}>
            <AddDryerDesignClientPage />
        </Suspense>
    );
}
