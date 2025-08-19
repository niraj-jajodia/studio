
"use client";

import * as React from "react";
import { Pie, PieChart, Cell, ResponsiveContainer, Tooltip } from "recharts";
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
import { startOfMonth, endOfMonth, startOfYear, endOfYear, isWithinInterval } from "date-fns";
import { cn } from "@/lib/utils";
import { ChartConfig, ChartContainer, ChartTooltipContent, ChartLegend, ChartLegendContent } from "@/components/ui/chart";

type BreakdownLevel = "boardType" | "thickness" | "size";
type FilterType = "active" | "completedMonth" | "completedYear";

type DrilldownState = {
  level: BreakdownLevel;
  filter: Partial<Pick<OrderItem, "boardType" | "thickness">>;
};

const filterTitles: Record<FilterType, string> = {
    active: "Active Orders",
    completedMonth: "Completed This Month",
    completedYear: "Completed This Year",
};

export function BreakdownChart({ orders }: { orders: Order[] }) {
  const [activeFilter, setActiveFilter] = React.useState<FilterType>("active");
  const [drilldownPath, setDrilldownPath] = React.useState<DrilldownState[]>([
    { level: "boardType", filter: {} },
  ]);

  React.useEffect(() => {
    // Reset drilldown when filter changes
    setDrilldownPath([{ level: "boardType", filter: {} }]);
  }, [activeFilter]);

  const activeDrilldown = drilldownPath[drilldownPath.length - 1];

  const getChartData = React.useMemo(() => {
    const now = new Date();
    let allItems: OrderItem[] = [];

    if(!orders) return [];
    
    const parsedOrders = orders.map(o => ({
      ...o,
      createdAt: o.createdAt ? new Date(o.createdAt) : null
    }));

    switch (activeFilter) {
        case "active":
            allItems = parsedOrders.filter((o) => o.status === "active").flatMap((o) => o.items);
            break;
        case "completedMonth":
            allItems = parsedOrders
                .filter(o => o.status === 'completed' && o.createdAt && isWithinInterval(o.createdAt, { start: startOfMonth(now), end: endOfMonth(now) }))
                .flatMap((o) => o.items);
            break;
        case "completedYear":
             allItems = parsedOrders
                .filter(o => o.status === 'completed' && o.createdAt && isWithinInterval(o.createdAt, { start: startOfYear(now), end: endOfYear(now) }))
                .flatMap((o) => o.items);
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
    
    return Object.values(groupedData).sort((a,b) => b.value - a.value);
  }, [activeFilter, activeDrilldown, orders]);


  const chartConfig = React.useMemo(() => {
    const config: ChartConfig = {};
    getChartData.forEach((item, index) => {
      config[item.name] = {
        label: item.name,
        color: `hsl(var(--chart-${(index % 5) + 1}))`,
      };
    });
    return config;
  }, [getChartData]);

  const handleDrilldown = (data: any) => {
    const name = data.name;
    if (activeDrilldown.level === "size" || getChartData.length <= 1) return;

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

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      let label = data.name;
       switch (activeDrilldown.level) {
            case 'boardType':
                label = data.name;
                break;
            case 'thickness':
                label = `${data.name}mm`;
                break;
            case 'size':
                label = `${data.name} ft`;
                break;
        }

      return (
        <div className="p-2 text-xs bg-background/80 backdrop-blur-sm rounded-lg border">
            <p className="font-bold">{label}</p>
            <p className="text-muted-foreground">Quantity: <span className="font-medium text-foreground">{data.value.toLocaleString()} pcs</span></p>
        </div>
      );
    }
    return null;
  };

  return (
    <Card className="flex flex-col">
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
        {getChartData.length > 0 ? (
           <ChartContainer config={chartConfig} className="mx-auto aspect-square max-h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Tooltip
                            cursor={false}
                            content={<CustomTooltip />}
                        />
                        <Pie
                            data={getChartData}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={60}
                            strokeWidth={2}
                            onClick={handleDrilldown}
                            className={cn((activeDrilldown.level !== 'size' && getChartData.length > 1) && 'cursor-pointer')}
                        >
                            {getChartData.map((entry) => (
                                <Cell 
                                    key={`cell-${entry.name}`} 
                                    fill={`var(--color-${entry.name})`}
                                    className="focus:outline-none"
                                />
                            ))}
                        </Pie>
                    </PieChart>
                </ResponsiveContainer>
            </ChartContainer>
        ) : (
            <div className="flex items-center justify-center aspect-square max-h-[300px] text-muted-foreground">
                No data available for this period.
            </div>
        )}
      </CardContent>
      {getChartData.length > 0 && (
         <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 p-4 text-xs text-muted-foreground">
            {getChartData.map((entry) => (
                <div key={entry.name} className="flex items-center gap-2">
                    <div className="h-2.5 w-2.5 rounded-full" style={{backgroundColor: chartConfig[entry.name]?.color}}/>
                    <span>{entry.name}{activeDrilldown.level === 'thickness' ? 'mm' : activeDrilldown.level === 'size' ? ' ft' : ''}</span>
                </div>
            ))}
         </div>
      )}
    </Card>
  );
}
