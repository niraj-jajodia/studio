
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { DispatchForm } from "@/components/dispatch/dispatch-form";

export default function NewDispatchPage() {
    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title="New Dispatch Plan" description="Create a new plan for vehicle dispatch." />
                <DispatchForm />
            </div>
        </MainLayout>
    );
}
