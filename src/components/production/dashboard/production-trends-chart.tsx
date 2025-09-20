
"use client";

import * as React from "react";
import { Line, LineChart, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from "recharts";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { format, subMonths, startOfMonth, differenceInMonths, getYear, getMonth, endOfMonth } from "date-fns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ReportInfo } from "@/data/production-reports-data";
import { ProductionReportEntry } from "@/lib/types";

const COLORS = ["#8884d8", "#82ca9d", "#ffc658", "#ff7300", "#0088FE", "#00C49F", "#FFBB28"];

type Period = 3 | 6 | 12 | 24 | 'all' | 'currentFY' | 'lastFY';

const startOfFY = (date: Date) => {
    const year = getYear(date);
    const month = getMonth(date);
    const startYear = month >= 3 ? year : year - 1;
    return new Date(startYear, 3, 1);
};

const endOfFY = (date: Date) => {
    const year = getYear(date);
    const month = getMonth(date);
    const endYear = month >= 3 ? year + 1 : year;
    return new Date(endYear, 2, 31, 23, 59, 59, 999);
};

export function ProductionTrendsChart({ reports }: { reports: Record<string, ReportInfo> }) {
    const [period, setPeriod] = React.useState<Period>(12);

    const chartData = React.useMemo(() => {
        const data: Record<string, any> = {};
        
        if (!reports || Object.keys(reports).length === 0) {
            return [];
        }
        
        const now = new Date();
        let startDate: Date;
        let endDate: Date;

        switch (period) {
            case 'all':
                const firstReportDate = Object.keys(reports).reduce((earliest, dateStr) => {
                    const reportDate = new Date(dateStr);
                    return reportDate < earliest ? reportDate : earliest;
                }, new Date());
                startDate = startOfMonth(firstReportDate);
                endDate = endOfMonth(now);
                break;
            case 'currentFY':
                startDate = startOfFY(now);
                endDate = endOfMonth(now);
                break;
            case 'lastFY':
                const lastYear = new Date(now);
                lastYear.setFullYear(now.getFullYear() - 1);
                startDate = startOfFY(lastYear);
                endDate = endOfFY(lastYear);
                break;
            default:
                startDate = startOfMonth(subMonths(now, period - 1));
                endDate = endOfMonth(now);
        }

        const totalMonths = differenceInMonths(endDate, startDate);

        for (let i = 0; i <= totalMonths; i++) {
            const date = startOfMonth(subMonths(endDate, i));
             if (date >= startDate) {
                const monthKey = format(date, 'MMM-yy');
                data[monthKey] = { 
                    monthDate: date,
                    dryerProduction: 0,
                    press1Production: 0,
                    press2Production: 0,
                    totalPressProduction: 0,
                    bGradeProduction: 0,
                    paperWastage: 0,
                };
            }
        }
        
        Object.entries(reports).forEach(([dateStr, dailyReport]) => {
            const reportDate = new Date(dateStr);
            if (reportDate >= startDate && reportDate <= endDate) {
                const monthKey = format(startOfMonth(reportDate), 'MMM-yy');
                if (data[monthKey]) {
                    const dryerEntries = Object.values(dailyReport.dryer || {}) as ProductionReportEntry[];
                    const press1Entries = Object.values(dailyReport.press1 || {}) as ProductionReportEntry[];
                    const press2Entries = Object.values(dailyReport.press2 || {}) as ProductionReportEntry[];

                    data[monthKey].dryerProduction += dryerEntries.reduce((sum, e) => sum + (e.producedQty || 0), 0);
                    data[monthKey].press1Production += press1Entries.reduce((sum, e) => sum + (e.producedQty || 0), 0);
                    data[monthKey].press2Production += press2Entries.reduce((sum, e) => sum + (e.producedQty || 0), 0);
                    data[monthKey].totalPressProduction = data[monthKey].press1Production + data[monthKey].press2Production;
                    data[monthKey].bGradeProduction += [...press1Entries, ...press2Entries].reduce((sum, e) => sum + (e.bGradeQty || 0), 0);
                    data[monthKey].paperWastage += dryerEntries.reduce((sum, e) => sum + (e.paperWastage || 0), 0);
                }
            }
        });

        return Object.entries(data)
            .map(([monthKey, values]) => ({ ...values, month: monthKey }))
            .sort((a, b) => a.monthDate.getTime() - b.monthDate.getTime());

    }, [reports, period]);

    const metrics = [
        { name: "Dryer Production", dataKey: "dryerProduction", color: COLORS[0] },
        { name: "Press 1 Production", dataKey: "press1Production", color: COLORS[1] },
        { name: "Press 2 Production", dataKey: "press2Production", color: COLORS[2] },
        { name: "Total Press Production", dataKey: "totalPressProduction", color: COLORS[3] },
        { name: "B-Grade Production", dataKey: "bGradeProduction", color: COLORS[4] },
        { name: "Paper Wastage (kg)", dataKey: "paperWastage", color: COLORS[5] },
    ];
    
    const tooltipFormatter = (value: number, name: string) => {
        if (name === "Paper Wastage (kg)") {
            return `${value.toFixed(2)} kg`;
        }
        return `${value.toLocaleString()} pcs`;
    };

  return (
    <>
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
            <div>
                 <CardTitle>Monthly Production Trends</CardTitle>
            </div>
             <Select onValueChange={(value) => setPeriod(value as Period)} defaultValue={String(period)}>
                <SelectTrigger className="w-full sm:w-[180px] mt-2 sm:mt-0">
                    <SelectValue placeholder="Select period" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="3">Last 3 Months</SelectItem>
                    <SelectItem value="6">Last 6 Months</SelectItem>
                    <SelectItem value="12">Last 12 Months</SelectItem>
                    <SelectItem value="24">Last 24 Months</SelectItem>
                    <SelectItem value="currentFY">Current FY</SelectItem>
                    <SelectItem value="lastFY">Last FY</SelectItem>
                    <SelectItem value="all">All Time</SelectItem>
                </SelectContent>
            </Select>
        </div>
      </CardHeader>
      <CardContent>
         <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
                <LineChart
                    data={chartData}
                    margin={{ top: 5, right: 20, left: -10, bottom: 5 }}
                >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip 
                        contentStyle={{
                            background: "hsl(var(--background))",
                            borderColor: "hsl(var(--border))",
                            fontSize: "12px"
                        }}
                        formatter={tooltipFormatter}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    {metrics.map(metric => (
                        <Line
                            key={metric.dataKey}
                            name={metric.name}
                            type="monotone"
                            dataKey={metric.dataKey}
                            stroke={metric.color}
                            strokeWidth={2}
                            dot={{ r: 2 }}
                            activeDot={{ r: 4 }}
                        />
                    ))}
                </LineChart>
            </ResponsiveContainer>
         </div>
      </CardContent>
    </>
  );
}
