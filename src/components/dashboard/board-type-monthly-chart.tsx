
"use client"

import * as React from "react";
import { Line, LineChart, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Order } from "@/lib/types";
import { format, subMonths, startOfMonth, differenceInMonths, getYear, getMonth, startOfISOWeek, endOfMonth } from "date-fns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const COLORS = ["#8884d8", "#82ca9d", "#ffc658", "#ff7300", "#0088FE", "#00C49F", "#FFBB28"];

type Period = 3 | 6 | 12 | 24 | 'all' | 'currentFY' | 'lastFY';

const startOfFY = (date: Date) => {
    const year = getYear(date);
    const month = getMonth(date);
    // FY starts in April (month 3). If current month is before April, FY started last year.
    const startYear = month >= 3 ? year : year - 1;
    return new Date(startYear, 3, 1);
};

const endOfFY = (date: Date) => {
    const year = getYear(date);
    const month = getMonth(date);
    // FY ends in March. If current month is before April, FY ends this year.
    const endYear = month >= 3 ? year + 1 : year;
    return new Date(endYear, 2, 31, 23, 59, 59, 999);
};


export function BoardTypeMonthlyChart({ orders }: { orders: Order[] }) {
    const [period, setPeriod] = React.useState<Period>(12);

    const chartData = React.useMemo(() => {
        const data: Record<string, Record<string, number | Date>> = {};
        const boardTypes = new Set<string>();

        if (!orders || orders.length === 0) {
            return { data: [], boardTypes: [] };
        }
        
        const now = new Date();
        let startDate: Date;
        let endDate: Date;

        switch (period) {
            case 'all':
                const firstOrderDate = orders.reduce((earliest, order) => {
                    const orderDate = new Date(order.createdAt!);
                    return orderDate < earliest ? orderDate : earliest;
                }, new Date());
                startDate = startOfMonth(firstOrderDate);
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


        const relevantOrders = orders.filter(o => 
            o.createdAt && new Date(o.createdAt) >= startDate && o.status !== 'cancelled' && o.status !== 'draft'
        );
        
        const totalMonths = differenceInMonths(endDate, startDate);

        for (let i = 0; i <= totalMonths; i++) {
            const date = startOfMonth(subMonths(endDate, i));
             if (date >= startDate) {
                const monthKey = format(date, 'MMM-yy');
                data[monthKey] = { monthDate: date };
            }
        }
        
        relevantOrders.forEach(order => {
            const orderDate = new Date(order.createdAt!);
            if (orderDate >= startDate) {
                 const monthKey = format(startOfMonth(orderDate), 'MMM-yy');
                if (data[monthKey]) {
                    order.items.forEach(item => {
                        boardTypes.add(item.boardType);
                        if (!data[monthKey][item.boardType]) {
                            data[monthKey][item.boardType] = 0;
                        }
                        data[monthKey][item.boardType] += item.quantity;
                    });
                }
            }
        });

        const sortedData = Object.entries(data)
            .map(([monthKey, values]) => ({ ...values, month: monthKey }))
            .sort((a, b) => (a.monthDate as Date).getTime() - (b.monthDate as Date).getTime());
        
        return {
            data: sortedData,
            boardTypes: Array.from(boardTypes)
        };

    }, [orders, period]);


  return (
    <>
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
            <div>
                 <CardTitle>Monthly Order Quantity</CardTitle>
                 <CardDescription>Total quantity by board type over time.</CardDescription>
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
         <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
                <LineChart
                    data={chartData.data}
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
                    />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    {chartData.boardTypes.map((boardType, index) => (
                        <Line
                            key={boardType}
                            type="monotone"
                            dataKey={boardType}
                            stroke={COLORS[index % COLORS.length]}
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
