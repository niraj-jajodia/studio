
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function AddDryerDesignPage() {
    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                 <div className="flex items-center justify-between">
                    <PageHeader 
                        title="Add Design to Dryer Plan"
                        description="Select a design and quantity to add to the dryer schedule."
                    />
                    <Button asChild variant="outline">
                        <Link href="/production/plan">
                            <ArrowLeft />
                            <span>Back to Plan</span>
                        </Link>
                    </Button>
                </div>
                <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm mt-4 min-h-[400px]">
                    <div className="flex flex-col items-center gap-1 text-center">
                    <h3 className="text-2xl font-bold tracking-tight">
                        Form Coming Soon
                    </h3>
                    <p className="text-sm text-muted-foreground">
                        The form to add designs will be available here.
                    </p>
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
