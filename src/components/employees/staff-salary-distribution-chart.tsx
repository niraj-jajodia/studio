
"use client";

import * as React from "react";
import { Bar, BarChart, XAxis, YAxis, ResponsiveContainer } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Employee } from "@/lib/types";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

const chartConfig = {
  employees: {
    label: "Employees",
    color: "#8884d8",
  },
} satisfies ChartConfig;


export function StaffSalaryDistributionChart({ employees }: { employees: Employee[] }) {

  const chartData = React.useMemo(() => {
    if (!employees || employees.length === 0) {
      return [];
    }
    const activeEmployees = employees.filter(e => e.employeeStatus === 'Active' && e.salary && e.salary > 0);
    const maxSalary = Math.max(...activeEmployees.map(e => e.salary || 0));
    
    if(maxSalary === 0) return [];

    const ranges: Record<string, number> = {};
    const binSize = 5000;
    
    // Initialize salary bins from 5k up to the max salary
    for (let i = 5000; i < maxSalary + binSize; i += binSize) {
        const rangeStart = i;
        const rangeEnd = i + binSize -1;
        const rangeKey = `${(rangeStart / 1000)}k-${(rangeEnd / 1000)}k`;
        ranges[rangeKey] = 0;
    }
    
    activeEmployees.forEach(employee => {
        const salary = employee.salary || 0;
        if(salary < 5000) return;

        // Correctly calculate the starting point of the bin.
        // A salary of 10000 should fall into the bin starting at 10000.
        // Math.floor((10000 - 5000) / 5000) * 5000 + 5000 = 1 * 5000 + 5000 = 10000.
        const binStart = Math.floor((salary - 5000) / binSize) * binSize + 5000;
        const rangeEnd = binStart + binSize - 1;
        const rangeKey = `${(binStart / 1000)}k-${(rangeEnd / 1000)}k`;

        if (ranges[rangeKey] !== undefined) {
             ranges[rangeKey]++;
        }
    });

    return Object.entries(ranges).map(([name, count]) => ({
      name,
      employees: count,
    }));
  }, [employees]);


  return (
    <Card>
      <CardHeader>
        <CardTitle>Salary Distribution</CardTitle>
        <CardDescription>Number of active employees by salary range.</CardDescription>
      </CardHeader>
      <CardContent>
        {chartData.length > 0 ? (
           <ChartContainer config={chartConfig} className="mx-auto aspect-square max-h-[250px]">
                <BarChart data={chartData} margin={{ top: 0, right: 0, left: -10, bottom: 0 }}>
                    <XAxis 
                        dataKey="name"
                        tickLine={false}
                        axisLine={false}
                        tickMargin={8}
                        tick={{ fontSize: 10 }}
                    />
                     <YAxis 
                        tickLine={false}
                        axisLine={false}
                        tickMargin={8}
                        tick={{ fontSize: 10 }}
                        allowDecimals={false}
                     />
                     <ChartTooltip
                        cursor={false}
                        content={<ChartTooltipContent 
                            formatter={(value, name) => [`${value} employee(s)`, "Employees"]}
                            nameKey="employees"
                        />}
                    />
                    <Bar dataKey="employees" fill="var(--color-employees)" radius={4} />
                </BarChart>
           </ChartContainer>
        ) : (
            <div className="flex items-center justify-center aspect-square max-h-[250px] text-muted-foreground">
                No salary data available.
            </div>
        )}
      </CardContent>
    </Card>
  );
}
