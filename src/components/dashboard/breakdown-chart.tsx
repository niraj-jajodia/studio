
"use client";

import * as React from "react";
import { Pie, PieChart, Cell, ResponsiveContainer, Tooltip, Sector } from "recharts";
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

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#AF19FF", "#FF4560", "#775DD0"];

const renderActiveShape = (props: any) => {
  const RADIAN = Math.PI / 180;
  const { cx, cy, midAngle, innerRadius, outerRadius, startAngle, endAngle, fill, payload, percent, value } = props;
  const sin = Math.sin(-RADIAN * midAngle);
  const cos = Math.cos(-RADIAN * midAngle);
  const sx = cx + (outerRadius + 10) * cos;
  const sy = cy + (outerRadius + 10) * sin;
  const mx = cx + (outerRadius + 30) * cos;
  const my = cy + (outerRadius + 30) * sin;
  const ex = mx + (cos >= 0 ? 1 : -1) * 22;
  const ey = my;
  const textAnchor = cos >= 0 ? 'start' : 'end';

  return (
    <g>
      <text x={cx} y={cy} dy={8} textAnchor="middle" fill={fill} className="font-bold">
        {payload.name}
      </text>
      <Sector
        cx={cx}
        cy={cy}
        innerRadius={innerRadius}
        outerRadius={outerRadius}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
      />
      <Sector
        cx={cx}
        cy={cy}
        startAngle={startAngle}
        endAngle={endAngle}
        innerRadius={outerRadius + 6}
        outerRadius={outerRadius + 10}
        fill={fill}
      />
       <path d={`M${sx},${sy}L${mx},${my}L${ex},${ey}`} stroke={fill} fill="none" />
      <circle cx={ex} cy={ey} r={2} fill={fill} stroke="none" />
      <text x={ex + (cos >= 0 ? 1 : -1) * 12} y={ey} textAnchor={textAnchor} fill="#333" className="text-xs">{`${value.toLocaleString()} pcs`}</text>
      <text x={ex + (cos >= 0 ? 1 : -1) * 12} y={ey} dy={18} textAnchor={textAnchor} fill="#999" className="text-xs">
        {`(${(percent * 100).toFixed(2)}%)`}
      </text>
    </g>
  );
};


export function BreakdownChart({ orders }: { orders: Order[] }) {
  const [activeFilter, setActiveFilter] = React.useState<FilterType>("active");
  const [drilldownPath, setDrilldownPath] = React.useState<DrilldownState[]>([
    { level: "boardType", filter: {} },
  ]);
  const [activeIndex, setActiveIndex] = React.useState(0);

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


  const handleDrilldown = (data: any, index: number) => {
    setActiveIndex(index);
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

  const onPieEnter = (_: any, index: number) => {
    setActiveIndex(index);
  };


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
           <div className="mx-auto aspect-square max-h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            activeIndex={activeIndex}
                            activeShape={renderActiveShape}
                            data={getChartData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            fill="#8884d8"
                            dataKey="value"
                            onMouseEnter={onPieEnter}
                            onClick={handleDrilldown}
                            className={cn((activeDrilldown.level !== 'size' && getChartData.length > 1) && 'cursor-pointer')}
                        >
                             {getChartData.map((entry, index) => (
                                <Cell 
                                    key={`cell-${index}`} 
                                    fill={COLORS[index % COLORS.length]}
                                    className="focus:outline-none"
                                />
                            ))}
                        </Pie>
                    </PieChart>
                </ResponsiveContainer>
            </div>
        ) : (
            <div className="flex items-center justify-center aspect-square max-h-[300px] text-muted-foreground">
                No data available for this period.
            </div>
        )}
      </CardContent>
    </>
  );
}
