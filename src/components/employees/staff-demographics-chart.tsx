
"use client";

import * as React from "react";
import { Pie, PieChart, Sector } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Employee } from "@/lib/types";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { cn } from "@/lib/utils";

type ChartDataType = { name: string; value: number; fill: string };
type FilterType = "gender" | "locale" | "employmentType" | "jobTitle";

const COLORS = ["#8884d8", "#82ca9d", "#ffc658", "#ff7300", "#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#00C49F", "#FFBB28"];

export function StaffDemographicsChart({ employees }: { employees: Employee[] }) {
  const [activeFilter, setActiveFilter] = React.useState<FilterType>("gender");
  const [activeIndex, setActiveIndex] = React.useState(0);

  const { chartData, chartConfig } = React.useMemo(() => {
    if (!employees || employees.length === 0) {
      return { chartData: [], chartConfig: {} };
    }

    const activeEmployees = employees.filter(e => e.employeeStatus === 'Active');

    const groupedData = activeEmployees.reduce((acc, employee) => {
      const key = employee[activeFilter] as string | undefined;
      if (key) {
        acc[key] = (acc[key] || 0) + 1;
      }
      return acc;
    }, {} as Record<string, number>);

    const data: ChartDataType[] = Object.entries(groupedData).map(([name, value], index) => ({
      name,
      value,
      fill: COLORS[index % COLORS.length],
    })).sort((a,b) => b.value - a.value);

    const config: ChartConfig = data.reduce((acc, item, index) => {
        acc[item.name] = {
            label: item.name,
            color: item.fill,
        };
        return acc;
    }, {} as ChartConfig);

    return { chartData: data, chartConfig: config };
  }, [employees, activeFilter]);

  const onPieEnter = React.useCallback((_: any, index: number) => {
      setActiveIndex(index);
    },
    [setActiveIndex]
  );
  
  const activeSegment = chartData[activeIndex];
  const totalValue = React.useMemo(() => chartData.reduce((acc, curr) => acc + curr.value, 0), [chartData]);


  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
            <div>
                 <CardTitle>Staff Demographics</CardTitle>
                 <CardDescription>Breakdown of active employees.</CardDescription>
            </div>
             <Tabs defaultValue="gender" onValueChange={(value) => setActiveFilter(value as FilterType)} className="mt-4 sm:mt-0">
                <TabsList>
                    <TabsTrigger value="gender">Gender</TabsTrigger>
                    <TabsTrigger value="locale">Locale</TabsTrigger>
                    <TabsTrigger value="employmentType">Type</TabsTrigger>
                    <TabsTrigger value="jobTitle">Job Title</TabsTrigger>
                </TabsList>
            </Tabs>
        </div>
      </CardHeader>
      <CardContent>
        {chartData.length > 0 ? (
          <ChartContainer
            config={chartConfig}
            className="mx-auto aspect-square max-h-[250px]"
          >
            <PieChart>
                 <ChartTooltip
                    cursor={false}
                    content={<ChartTooltipContent 
                        formatter={(value, name) => [`${value.toLocaleString()} employee(s)`, name]}
                        nameKey="name" 
                        hideLabel 
                    />}
                />
              <Pie
                  activeIndex={activeIndex}
                  activeShape={({ outerRadius = 0, ...props }) => (
                      <g>
                          <Sector {...props} outerRadius={outerRadius + 8} />
                      </g>
                  )}
                  onMouseEnter={onPieEnter}
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  dataKey="value"
                  nameKey="name"
              >
                  {chartData.map((entry) => (
                      <Sector key={entry.name} fill={entry.fill} name={entry.name} />
                  ))}
              </Pie>
            </PieChart>
          </ChartContainer>
        ) : (
            <div className="flex items-center justify-center aspect-square max-h-[250px] text-muted-foreground">
                No active employee data to display.
            </div>
        )}
      </CardContent>
    </Card>
  );
}
