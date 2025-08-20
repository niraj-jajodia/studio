
"use client";

import * as React from "react";
import { format } from "date-fns";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Flame, Layers, Package, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";


const productionSections = [
  {
    title: "Dryer",
    icon: Flame,
    link: "/production/plan/dryer"
  },
  {
    title: "Press 1",
    icon: Layers,
    link: "#",
    disabled: true
  },
  {
    title: "Press 2",
    icon: Layers,
    link: "#",
    disabled: true
  },
  {
    title: "Packing Machine",
    icon: Package,
    link: "#",
    disabled: true
  },
];


export default function ProductionPlanPage() {
    const router = useRouter();
    const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(new Date());
    const dateString = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";

    const handleDateSelect = (date: Date | undefined) => {
        setSelectedDate(date);
    }
    
    const handleSectionClick = (link: string) => {
        if (link === "#" || !selectedDate) return;
        router.push(`${link}?date=${dateString}`);
    }

  return (
    <MainLayout>
      <PageHeader
        title="Production Plan"
        description="Select a date and a section to view or create a production plan."
      />
      <div className="grid grid-cols-1 gap-4 mt-4">
        <Card>
            <CardContent className="p-0">
                <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={handleDateSelect}
                    className="w-full"
                />
            </CardContent>
        </Card>

        <Card>
            <CardHeader>
                <CardTitle>Plan for {selectedDate ? format(selectedDate, 'PPP') : '...'}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
                {productionSections.map((section) => (
                    <button 
                        key={section.title}
                        onClick={() => handleSectionClick(section.link)} 
                        disabled={section.disabled || !selectedDate}
                        className="w-full"
                    >
                        <div className="flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 disabled:bg-muted/50 disabled:cursor-not-allowed">
                            <div className="flex items-center gap-4">
                                <section.icon className="h-6 w-6 text-primary" />
                                <div>
                                    <p className="font-semibold">{section.title}</p>
                                </div>
                            </div>
                            <ChevronRight className="h-5 w-5 text-muted-foreground" />
                        </div>
                    </button>
                ))}
            </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}

