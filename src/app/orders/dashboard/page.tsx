
import { AreaChart, CalendarCheck2, Boxes, TrendingUp, PlusCircle } from "lucide-react";
import { StatCard } from "@/components/dashboard/stat-card";
import { BreakdownChart } from "@/components/dashboard/breakdown-chart";
import { PageHeader } from "@/components/layout/page-header";
import { getOrdersFirebase } from "@/data/firebase-data";
import { isWithinInterval, startOfMonth, endOfMonth, startOfYear, endOfYear } from "date-fns";
import * as React from "react";
import { Order } from "@/lib/types";
import { MainLayout } from "@/components/layout/main-layout";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { BoardTypeMonthlyChart } from "@/components/dashboard/board-type-monthly-chart";

export const dynamic = 'force-dynamic';

async function getStats() {
  const orders = await getOrdersFirebase();
  const now = new Date();
  
  const activeOrders = orders.filter((o: Order) => o.status === 'active' || o.status === 'completed');
  const activeQuantity = activeOrders.flatMap(o => o.items).reduce((sum, item) => sum + item.quantity, 0);
  
  const completedThisMonth = orders.filter((o: Order) => 
    o.status === 'dispatched' && 
    o.createdAt &&
    isWithinInterval(new Date(o.createdAt), { start: startOfMonth(now), end: endOfMonth(now) })
  );

  const completedThisYear = orders.filter((o: Order) => 
    o.status === 'dispatched' && 
    o.createdAt &&
    isWithinInterval(new Date(o.createdAt), { start: startOfYear(now), end: endOfYear(now) })
  );

  return {
    orders,
    stats: {
      activeOrders: activeOrders.length,
      activeQuantity: activeQuantity,
      completedMonth: completedThisMonth.length,
      completedYear: completedThisYear.length,
    }
  };
}

export default async function DashboardPage() {
  const { orders, stats } = await getStats();

  return (
    <MainLayout>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
           <h2 className="text-xl font-bold tracking-tight">Orders Dashboard</h2>
           <Button asChild>
              <Link href="/orders/new">
                  <PlusCircle />
                  <span>New Order</span>
              </Link>
          </Button>
        </div>
        <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-4">
          <StatCard 
            title="Total Active Orders" 
            value={stats.activeOrders} 
            icon={Boxes}
            link="/orders"
          />
          <StatCard
            title="Total Active Quantity"
            value={`${stats.activeQuantity.toLocaleString()} pcs`}
            icon={AreaChart}
            link="/breakdown/active-orders"
          />
          <StatCard
            title="Orders Dispatched This Month"
            value={stats.completedMonth}
            icon={CalendarCheck2}
            link="/breakdown/completed-month"
          />
          <StatCard
            title="Orders Dispatched This Year"
            value={stats.completedYear}
            icon={TrendingUp}
            link="/breakdown/completed-year"
          />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
          <Card className="lg:col-span-1">
             <CardContent className="p-0">
                <BreakdownChart orders={orders} />
             </CardContent>
          </Card>
          <Card className="lg:col-span-1">
             <CardContent className="p-0">
                <BoardTypeMonthlyChart orders={orders} />
             </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
}
