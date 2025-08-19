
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
import type { Order, OrderItem } from "@/lib/types";
import { ChevronRight, Home } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { startOfMonth, endOfMonth, startOfYear, endOfYear, isWithinInterval } from "date-fns";
import { cn } from "@/lib/utils";

type BreakdownLevel = "boardType" | "thickness" | "size";
type FilterType = "active" | "completedMonth" | "completedYear";

type DrilldownState = {
  level: BreakdownLevel;
  filter: Partial<Pick<OrderItem, "boardType" | "thickness">>;
};

const chartConfig = {
  quantity: {
    label: "Quantity",
  },
} satisfies ChartConfig;

const colorCache: Record<string, string> = {};
let colorIndex = 0;

const chartColors = [
    "hsl(var(--chart-1))",
    "hsl(var(--chart-2))",
    "hsl(var(--chart-3))",
    "hsl(var(--chart-4))",
    "hsl(var(--chart-5))"
];

function getColor(key: string) {
  if (!colorCache[key]) {
    colorCache[key] = chartColors[colorIndex % chartColors.length];
    colorIndex++;
  }
  return colorCache[key];
}

const filterTitles: Record<FilterType, string> = {
    active: "Active Orders",
    completedMonth: "Completed This Month",
    completedYear: "Completed This Year",
};

const CustomTooltipContent = ({ active, payload, activeDrilldown }: any) => {
    if (active && payload && payload.length) {
        const data = payload[0].payload;
        let name = data.name;
        let label = "Quantity";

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


export function BreakdownChart({ orders }: { orders: Order[] }) {
  const [activeFilter, setActiveFilter] = React.useState<FilterType>("active");
  const [drilldownPath, setDrilldownPath] = React.useState<DrilldownState[]>([
    { level: "boardType", filter: {} },
  ]);

  React.useEffect(() => {
    // Reset drilldown when filter changes
    setDrilldownPath([{ level: "boardType", filter: {} }]);
    // Reset color cache for new data set
    Object.keys(colorCache).forEach(key => delete colorCache[key]);
    colorIndex = 0;
  }, [activeFilter]);

  const activeDrilldown = drilldownPath[drilldownPath.length - 1];

  const getChartData = React.useMemo(() => {
    const now = new Date();
    let allItems: OrderItem[] = [];

    if(!orders) return [];
    
    // Safely parse dates before filtering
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
    
    return Object.values(groupedData).map(d => ({
        ...d,
        fill: getColor(d.name)
    })).sort((a,b) => b.value - a.value);
  }, [activeFilter, activeDrilldown, orders]);

  const handleDrilldown = (name: string) => {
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
            <ChartContainer
            config={chartConfig}
            className="mx-auto aspect-square max-h-[300px]"
            >
            <PieChart>
                <ChartTooltip
                    cursor={false}
                    content={<CustomTooltipContent activeDrilldown={activeDrilldown} />}
                />
                <Pie
                    data={getChartData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={60}
                    strokeWidth={2}
                    onClick={(data) => handleDrilldown(data.name)}
                    className={cn((activeDrilldown.level !== 'size' && getChartData.length > 1) && 'cursor-pointer')}
                >
                {getChartData.map((entry) => (
                    <Cell key={`cell-${entry.name}`} fill={entry.fill} />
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
      {getChartData.length > 0 && (
         <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 p-4 text-xs text-muted-foreground">
            {getChartData.map((entry) => (
                <div key={entry.name} className="flex items-center gap-2">
                    <div className="h-2.5 w-2.5 rounded-full" style={{backgroundColor: entry.fill}}/>
                    <span>{entry.name}{activeDrilldown.level === 'thickness' ? 'mm' : activeDrilldown.level === 'size' ? ' ft' : ''}</span>
                </div>
            ))}
         </div>
      )}
    </Card>
  );
}
