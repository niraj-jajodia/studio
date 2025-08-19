
"use client";

import { AreaChart, CalendarCheck2, Boxes, TrendingUp } from "lucide-react";
import { StatCard } from "@/components/dashboard/stat-card";
import { BreakdownChart } from "@/components/dashboard/breakdown-chart";
import { PageHeader } from "@/components/layout/page-header";
import { getOrdersFirebase } from "@/data/firebase-data";
import { isWithinInterval, startOfMonth, endOfMonth, startOfYear, endOfYear } from "date-fns";
import * as React from "react";
import { Order } from "@/lib/types";
import { MainLayout } from "@/components/layout/main-layout";

export default function DashboardPage() {
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    const fetchOrders = async () => {
      const firebaseOrders = await getOrdersFirebase();
      setOrders(firebaseOrders);
      setLoading(false);
    }
    fetchOrders();
  }, []);

  const now = new Date();
  
  const activeOrders = orders.filter(o => o.status === 'active');
  const activeQuantity = activeOrders.flatMap(o => o.items).reduce((sum, item) => sum + item.quantity, 0);
  
  const completedThisMonth = orders.filter(o => 
    o.status === 'completed' && 
    o.createdAt &&
    isWithinInterval(new Date(o.createdAt), { start: startOfMonth(now), end: endOfMonth(now) })
  );

  const completedThisYear = orders.filter(o => 
    o.status === 'completed' && 
    o.createdAt &&
    isWithinInterval(new Date(o.createdAt), { start: startOfYear(now), end: endOfYear(now) })
  );

  const stats = {
    activeOrders: activeOrders.length,
    activeQuantity: activeQuantity,
    completedMonth: completedThisMonth.length,
    completedYear: completedThisYear.length,
  };

  if (loading) {
    return <MainLayout><div>Loading Dashboard...</div></MainLayout>
  }

  return (
    <MainLayout>
      <div className="flex flex-col gap-8">
        <PageHeader title="Dashboard" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StatCard 
            title="Total Active Orders" 
            value={stats.activeOrders} 
            icon={Boxes}
            link="/orders"
          />
          <StatCard
            title="Total Active Quantity"
            value={stats.activeQuantity.toLocaleString()}
            icon={AreaChart}
            link="/breakdown/active-orders"
          />
          <StatCard
            title="Orders Completed This Month"
            value={stats.completedMonth}
            icon={CalendarCheck2}
            link="/breakdown/completed-month"
          />
          <StatCard
            title="Orders Completed This Year"
            value={stats.completedYear}
            icon={TrendingUp}
            link="/breakdown/completed-year"
          />
        </div>
        <div className="grid grid-cols-1 gap-4">
            <BreakdownChart orders={orders} />
        </div>
      </div>
    </MainLayout>
  );
}
