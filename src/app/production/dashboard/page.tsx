

import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";

export default function ProductionDashboardPage() {
  return (
    <MainLayout>
       <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
           <h2 className="text-xl font-bold tracking-tight">Production Dashboard</h2>
        </div>
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm min-h-[400px]">
          <div className="flex flex-col items-center gap-1 text-center">
            <h3 className="text-2xl font-bold tracking-tight">
              Production Dashboard Coming Soon
            </h3>
            <p className="text-sm text-muted-foreground">
              This section is under construction.
            </p>
          </div>
        </div>
       </div>
    </MainLayout>
  );
}
