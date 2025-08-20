
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Flame, Layers, Package } from "lucide-react";

const productionSections = [
  {
    title: "Dryer",
    icon: Flame,
  },
  {
    title: "Press 1",
    icon: Layers,
  },
  {
    title: "Press 2",
    icon: Layers,
  },
  {
    title: "Packing Machine",
    icon: Package,
  },
];


export default function ProductionPlanPage() {
  return (
    <MainLayout>
      <PageHeader
        title="Production Plan"
        description="Plan and schedule production orders."
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
        {productionSections.map(section => (
            <Card key={section.title}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">{section.title}</CardTitle>
                    <section.icon className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                     <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm mt-4 min-h-[200px]">
                        <div className="flex flex-col items-center gap-1 text-center">
                            <h3 className="text-lg font-bold tracking-tight">
                                Coming Soon
                            </h3>
                            <p className="text-xs text-muted-foreground">
                                Planning for {section.title} will be available here.
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>
        ))}
      </div>
    </MainLayout>
  );
}
