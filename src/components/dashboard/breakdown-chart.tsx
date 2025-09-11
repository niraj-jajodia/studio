
"use client";

import * as React from "react";
import { Pie, PieChart, Sector, Cell } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Order, OrderItem } from "@/lib/types";
import { ChevronRight, Home } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { startOfMonth, endOfMonth, startOfYear, endOfYear, isWithinInterval, getYear, getMonth, setYear, setMonth, addYears, subYears } from "date-fns";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { cn } from "@/lib/utils";

type BreakdownLevel = "boardType" | "thickness" | "size";
type FilterType = "active" | "completedMonth" | "completedYear" | "completedFY" | "allTime";

type DrilldownState = {
  level: BreakdownLevel;
  filter: Partial<Pick<OrderItem, "boardType" | "thickness">>;
};

const filterTitles: Record<FilterType, string> = {
    active: "Active Orders",
    completedMonth: "Completed This Month",
    completedYear: "Completed This Year",
    completedFY: "Current Financial Year",
    allTime: "All Time Orders"
};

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

const COLORS = [
    '#8884d8', '#82ca9d', '#ffc658', '#ff7300', '#0088FE', '#00C49F', '#FFBB28', '#FF8042',
    '#A020F0', '#FF6347', '#4682B4', '#32CD32', '#FFD700', '#6A5ACD', '#D2691E', '#2E8B57', 
    '#DC143C', '#1E90FF', '#DAA520', '#ADFF2F', '#FF69B4', '#4169E1', '#8A2BE2', '#7FFF00',
    '#E6194B', '#3cb44b', '#ffe119', '#4363d8', '#f58231', '#911eb4', '#42d4f4', '#f032e6',
    '#bfef45', '#fabed4', '#469990', '#dcbeff', '#9A6324', '#fffac8', '#800000', '#aaffc3',
    '#808000', '#ffd8b1', '#000075', '#a9a9a9', '#000000', '#ff5733', '#33ff57', '#3357ff',
];

const sanitizeForCssVar = (name: string) => {
  return name.replace(/[^a-zA-Z0-9-]/g, '-');
}

export function BreakdownChart({ orders }: { orders: Order[] }) {
  const [activeFilter, setActiveFilter] = React.useState<FilterType>("active");
  const [drilldownPath, setDrilldownPath] = React.useState<DrilldownState[]>([
    { level: "boardType", filter: {} },
  ]);
  const [activeIndex, setActiveIndex] = React.useState(0);

  React.useEffect(() => {
    // Reset drilldown when filter changes
    setDrilldownPath([{ level: "boardType", filter: {} }]);
    setActiveIndex(0);
  }, [activeFilter]);

  const activeDrilldown = drilldownPath[drilldownPath.length - 1];

  const { chartData, chartConfig } = React.useMemo(() => {
    const now = new Date();
    let allItems: OrderItem[] = [];

    if(!orders) return { chartData: [], chartConfig: {} };
    
    const parsedOrders = orders.map(o => ({
      ...o,
      createdAt: o.createdAt ? new Date(o.createdAt) : null
    }));

    switch (activeFilter) {
        case "active":
            allItems = parsedOrders.filter((o) => o.status === "active" || o.status === "completed").flatMap((o) => o.items);
            break;
        case "completedMonth":
            allItems = parsedOrders
                .filter(o => o.status === 'dispatched' && o.createdAt && isWithinInterval(o.createdAt, { start: startOfMonth(now), end: endOfMonth(now) }))
                .flatMap((o) => o.items);
            break;
        case "completedYear":
             allItems = parsedOrders
                .filter(o => o.status === 'dispatched' && o.createdAt && isWithinInterval(o.createdAt, { start: startOfYear(now), end: endOfYear(now) }))
                .flatMap((o) => o.items);
            break;
        case "completedFY": {
            allItems = parsedOrders
                .filter(o => o.status === 'dispatched' && o.createdAt && isWithinInterval(o.createdAt, { start: startOfFY(now), end: endOfFY(now) }))
                .flatMap(o => o.items);
            break;
        }
        case "allTime":
            allItems = parsedOrders.filter(o => o.status !== 'cancelled' && o.status !== 'draft').flatMap(o => o.items);
            break;
    }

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
    
    const data = Object.values(groupedData).sort((a,b) => b.value - a.value);
    
    const config: ChartConfig = data.reduce((acc, item, index) => {
        let label = item.name;
        if(activeDrilldown.level === 'thickness') label = `${item.name}mm`;
        if(activeDrilldown.level === 'size') label = `${item.name}ft`;
        
        acc[sanitizeForCssVar(item.name)] = {
            label,
            color: COLORS[index % COLORS.length]
        };
        return acc;
    }, {} as ChartConfig);

    return { chartData: data, chartConfig: config };

  }, [activeFilter, activeDrilldown, orders]);

  const handleDrilldown = (data: any) => {
    const name = data.name;
    if (activeDrilldown.level === "size" || chartData.length <= 1) return;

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
    setActiveIndex(0);
  };

  const handleBreadcrumbClick = (index: number) => {
    setDrilldownPath(drilldownPath.slice(0, index + 1));
    setActiveIndex(0);
  };
  
  const levelTitles: Record<BreakdownLevel, string> = {
    boardType: "by Board Type",
    thickness: "by Thickness (mm)",
    size: "by Size (ft)",
  }

  return (
    <>
      <CardHeader className="items-start pb-0">
        <div className="w-full flex flex-col sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-baseline gap-2">
            <CardTitle>{filterTitles[activeFilter]}</CardTitle>
            <CardDescription className="hidden sm:block">{levelTitles[activeDrilldown.level]}</CardDescription>
          </div>
          <Tabs defaultValue="active" onValueChange={(value) => setActiveFilter(value as FilterType)} className="mt-4 sm:mt-0">
            <TabsList>
              <TabsTrigger value="active">Active</TabsTrigger>
              <TabsTrigger value="completedMonth">Month</TabsTrigger>
              <TabsTrigger value="completedYear">Year</TabsTrigger>
              <TabsTrigger value="completedFY">FY</TabsTrigger>
              <TabsTrigger value="allTime">All Time</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <div className="flex items-center text-[10px] text-muted-foreground pt-2 flex-wrap">
          <button onClick={() => setDrilldownPath([{ level: 'boardType', filter: {} }])} className="hover:text-primary flex items-center gap-1">
              <Home className="h-4 w-4"/>
              <span>Home</span>
          </button>
          {drilldownPath.slice(1).map((path, index) => (
              <React.Fragment key={index}>
              <ChevronRight className="h-4 w-4" />
              <button onClick={() => handleBreadcrumbClick(index + 1)} className="hover:text-primary truncate">
                  {path.filter.boardType}
                  {path.filter.thickness && ` / ${path.filter.thickness}mm`}
              </button>
              </React.Fragment>
          ))}
        </div>
      </CardHeader>
      <CardContent className="flex-1 pb-0">
        {chartData.length > 0 ? (
          <ChartContainer
            config={chartConfig}
            className="mx-auto aspect-square max-h-[300px]"
          >
            <PieChart>
              <ChartTooltip
                  cursor={false}
                  content={<ChartTooltipContent 
                      formatter={(value, name) => {
                          const configLabel = chartConfig[sanitizeForCssVar(name as string)]?.label || name;
                          return [`${(value as number).toLocaleString()} pcs`, configLabel];
                      }}
                      nameKey="name" 
                      hideLabel
                  />}
              />
              <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={60}
                  strokeWidth={2}
                  activeIndex={activeIndex}
                  activeShape={({ outerRadius = 0, ...props }) => (
                      <g>
                          <Sector {...props} outerRadius={outerRadius + 10} />
                      </g>
                  )}
                  onMouseOver={(_, index) => setActiveIndex(index)}
                  onClick={(_, index) => handleDrilldown(chartData[index])}
                  className={cn((activeDrilldown.level !== 'size' && chartData.length > 1) && 'cursor-pointer')}
              >
                  {chartData.map((entry) => (
                      <Cell key={`cell-${entry.name}`} fill={`var(--color-${sanitizeForCssVar(entry.name)})`} />
                  ))}
              </Pie>
            </PieChart>
          </ChartContainer>
        ) : (
            <div className="flex items-center justify-center aspect-square max-h-[300px] text-muted-foreground">
                No data available for this period.
            </div>
        )}
      </CardContent>
    </>
  );
}
