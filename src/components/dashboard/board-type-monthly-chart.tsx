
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
import { format, subMonths, startOfMonth } from "date-fns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const COLORS = ["#8884d8", "#82ca9d", "#ffc658", "#ff7300", "#0088FE", "#00C49F", "#FFBB28"];

type Period = 6 | 12 | 24;

export function BoardTypeMonthlyChart({ orders }: { orders: Order[] }) {
    const [period, setPeriod] = React.useState<Period>(12);

    const chartData = React.useMemo(() => {
        const data: Record<string, Record<string, number>> = {};
        const boardTypes = new Set<string>();

        const now = new Date();
        const startDate = startOfMonth(subMonths(now, period - 1));

        const relevantOrders = orders.filter(o => 
            o.createdAt && new Date(o.createdAt) >= startDate && o.status !== 'cancelled' && o.status !== 'draft'
        );

        for (let i = 0; i < period; i++) {
            const date = startOfMonth(subMonths(now, i));
            const monthKey = format(date, 'MMM-yy');
            data[monthKey] = { month: date.getTime() };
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

        const sortedData = Object.values(data)
            .sort((a, b) => a.month - b.month)
            .map(d => ({ ...d, month: format(new Date(d.month), 'MMM-yy') }));
        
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
             <Select onValueChange={(value) => setPeriod(Number(value) as Period)} defaultValue={String(period)}>
                <SelectTrigger className="w-full sm:w-[180px] mt-2 sm:mt-0">
                    <SelectValue placeholder="Select period" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="6">Last 6 Months</SelectItem>
                    <SelectItem value="12">Last 12 Months</SelectItem>
                    <SelectItem value="24">Last 24 Months</SelectItem>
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
