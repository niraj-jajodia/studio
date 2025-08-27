
"use client";

import * as React from "react";
import {
    Bar,
    BarChart,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
    ResponsiveContainer,
    Legend,
} from "recharts";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, ProductionReportEntry } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

type MachineType = 'dryer' | 'press1' | 'press2';

type ChartData = {
    name: string;
    planned: number;
    produced: number;
};

interface ProductionPlanVsReportChartProps {
    dryerPlan: DryerPlanEntry[];
    press1Plan: Press1PlanEntry[];
    press2Plan: Press2PlanEntry[];
    dryerReports: ProductionReportEntry[];
    press1Reports: ProductionReportEntry[];
    press2Reports: ProductionReportEntry[];
}

const chartConfig = {
    planned: {
        label: "Planned",
        color: "hsl(var(--chart-2))",
    },
    produced: {
        label: "Produced",
        color: "hsl(var(--chart-1))",
    },
} satisfies ChartConfig

export function ProductionPlanVsReportChart({
    dryerPlan,
    press1Plan,
    press2Plan,
    dryerReports,
    press1Reports,
    press2Reports,
}: ProductionPlanVsReportChartProps) {
    const [activeMachine, setActiveMachine] = React.useState<MachineType>('dryer');

    const chartData: ChartData[] = React.useMemo(() => {
        let plan: (DryerPlanEntry | Press1PlanEntry | Press2PlanEntry)[] = [];
        let reports: ProductionReportEntry[] = [];
        
        switch (activeMachine) {
            case 'dryer':
                plan = dryerPlan;
                reports = dryerReports;
                break;
            case 'press1':
                plan = press1Plan;
                reports = press1Reports;
                break;
            case 'press2':
                plan = press2Plan;
                reports = press2Reports;
                break;
        }

        return plan.map(planEntry => {
            const reportEntry = reports.find(r => r.planId === planEntry.id);
            const name = 'design' in planEntry ? planEntry.design : planEntry.item.side1Design;
            const plannedQty = 'quantity' in planEntry ? planEntry.quantity : planEntry.plannedQuantity;

            return {
                name: name || "Unknown",
                planned: plannedQty,
                produced: reportEntry?.producedQty || 0,
            };
        });
    }, [activeMachine, dryerPlan, press1Plan, press2Plan, dryerReports, press1Reports, press2Reports]);

    return (
        <Card>
            <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                        <CardTitle>Plan vs. Production</CardTitle>
                        <CardDescription>Comparison of planned and produced quantities for today.</CardDescription>
                    </div>
                    <div className="flex gap-2">
                        <Button variant={activeMachine === 'dryer' ? 'default' : 'outline'} size="sm" onClick={() => setActiveMachine('dryer')}>Dryer</Button>
                        <Button variant={activeMachine === 'press1' ? 'default' : 'outline'} size="sm" onClick={() => setActiveMachine('press1')}>Press 1</Button>
                        <Button variant={activeMachine === 'press2' ? 'default' : 'outline'} size="sm" onClick={() => setActiveMachine('press2')}>Press 2</Button>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <div className="h-[300px]">
                    <ChartContainer config={chartConfig} className="w-full h-full">
                        <BarChart data={chartData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis 
                                dataKey="name" 
                                tick={{ fontSize: 10 }} 
                                interval={0} 
                                angle={-30} 
                                textAnchor="end" 
                                height={60} 
                            />
                            <YAxis tick={{ fontSize: 10 }} />
                            <ChartTooltip
                                cursor={false}
                                content={<ChartTooltipContent 
                                    formatter={(value, name) => [value, (name as string).charAt(0).toUpperCase() + (name as string).slice(1)]}
                                />}
                            />
                            <Legend 
                                wrapperStyle={{ fontSize: "12px" }} 
                                formatter={(value, entry) => chartConfig[value as keyof typeof chartConfig]?.label || value}
                            />
                            <Bar dataKey="planned" fill="var(--color-planned)" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="produced" fill="var(--color-produced)" radius={[4, 4, 0, 0]} />
                        </BarChart>
                    </ChartContainer>
                </div>
            </CardContent>
        </Card>
    );
}
