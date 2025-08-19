"use client";

import * as React from "react";
import { Pie, PieChart, Cell } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { mockOrders } from "@/data/mock-data";
import type { Order, OrderItem } from "@/lib/types";
import { Button } from "../ui/button";
import { ChevronRight, Home } from "lucide-react";

type BreakdownLevel = "boardType" | "thickness" | "size";
type DrilldownState = {
  level: BreakdownLevel;
  filter: Partial<Pick<OrderItem, "boardType" | "thickness">>;
};

const chartConfig = {
  quantity: {
    label: "Quantity",
  },
} satisfies ChartConfig;

// Helper to get colors for consistent chart segments
const colorCache: Record<string, string> = {};
let colorIndex = 0;
const chartColors = ["#306BAC", "#AC306B", "#5A9A4D", "#D48C2C", "#8A56E2"]; // Primary, Accent, and others
function getColor(key: string) {
  if (!colorCache[key]) {
    colorCache[key] = chartColors[colorIndex % chartColors.length];
    colorIndex++;
  }
  return colorCache[key];
}

export function BreakdownChart() {
  const [drilldownPath, setDrilldownPath] = React.useState<DrilldownState[]>([
    { level: "boardType", filter: {} },
  ]);

  const activeDrilldown = drilldownPath[drilldownPath.length - 1];

  const getChartData = React.useMemo(() => {
    let allItems = mockOrders
      .filter((o) => o.status === "active")
      .flatMap((o) => o.items);

    if (activeDrilldown.filter.boardType) {
      allItems = allItems.filter(
        (item) => item.boardType === activeDrilldown.filter.boardType
      );
    }
    if (activeDrilldown.filter.thickness) {
      allItems = allItems.filter(
        (item) => item.thickness === activeDrilldown.filter.thickness
      );
    }

    const groupedData = allItems.reduce((acc, item) => {
      const key = item[activeDrilldown.level];
      if (key === undefined) return acc;
      
      const keyStr = String(key);
      if (!acc[keyStr]) {
        acc[keyStr] = { name: keyStr, value: 0 };
      }
      acc[keyStr].value += item.quantity;
      return acc;
    }, {} as Record<string, { name: string; value: number }>);
    
    return Object.values(groupedData).map(d => ({
        ...d,
        fill: getColor(d.name)
    })).sort((a,b) => b.value - a.value);
  }, [activeDrilldown]);

  const handleDrilldown = (name: string) => {
    if (activeDrilldown.level === "boardType") {
      setDrilldownPath([
        ...drilldownPath,
        {
          level: "thickness",
          filter: { boardType: name },
        },
      ]);
    } else if (activeDrilldown.level === "thickness") {
      setDrilldownPath([
        ...drilldownPath,
        {
          level: "size",
          filter: { ...activeDrilldown.filter, thickness: Number(name) },
        },
      ]);
    }
  };

  const handleBreadcrumbClick = (index: number) => {
    setDrilldownPath(drilldownPath.slice(0, index + 1));
  };
  
  const levelTitles: Record<BreakdownLevel, string> = {
    boardType: "by Board Type",
    thickness: "by Thickness (mm)",
    size: "by Size (ft)",
  }

  return (
    <Card className="flex flex-col">
      <CardHeader className="items-start pb-0">
        <div className="w-full">
            <CardTitle>Active Orders Breakdown</CardTitle>
            <CardDescription>{levelTitles[activeDrilldown.level]}</CardDescription>
        </div>
        <div className="flex items-center text-sm text-muted-foreground">
          <button onClick={() => handleBreadcrumbClick(0)} className="hover:text-primary"><Home className="h-4 w-4"/></button>
          {drilldownPath.slice(1).map((path, index) => (
            <React.Fragment key={index}>
              <ChevronRight className="h-4 w-4" />
              <button onClick={() => handleBreadcrumbClick(index + 1)} className="hover:text-primary">
                {path.filter.boardType}
                {path.filter.thickness && ` / ${path.filter.thickness}mm`}
              </button>
            </React.Fragment>
          ))}
        </div>
      </CardHeader>
      <CardContent className="flex-1 pb-0">
        <ChartContainer
          config={chartConfig}
          className="mx-auto aspect-square max-h-[300px]"
        >
          <PieChart>
            <ChartTooltip
              cursor={false}
              content={<ChartTooltipContent hideLabel />}
            />
            <Pie
              data={getChartData}
              dataKey="value"
              nameKey="name"
              innerRadius={60}
              strokeWidth={2}
              onClick={(data) => handleDrilldown(data.name)}
              className="cursor-pointer"
            >
            {getChartData.map((entry) => (
                <Cell key={`cell-${entry.name}`} fill={entry.fill} />
            ))}
            </Pie>
          </PieChart>
        </ChartContainer>
      </CardContent>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 p-4 text-sm text-muted-foreground">
        {getChartData.map((entry) => (
            <div key={entry.name} className="flex items-center gap-2">
                <div className="h-2.5 w-2.5 rounded-full" style={{backgroundColor: entry.fill}}/>
                <span>{entry.name}</span>
            </div>
        ))}
      </div>
    </Card>
  );
}
