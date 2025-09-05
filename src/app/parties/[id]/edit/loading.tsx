
"use client";

import { MainLayout } from "@/components/layout/main-layout";
import { Loader2 } from "lucide-react";

export default function EditCustomerLoading() {
    return (
        <MainLayout>
            <div className="flex justify-center items-center h-full">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        </MainLayout>
    );
}
