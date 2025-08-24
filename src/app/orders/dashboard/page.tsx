
"use client";

import * as React from "react";
import { AreaChart, CalendarCheck2, Boxes, TrendingUp, PlusCircle, Loader2 } from "lucide-react";
import { StatCard } from "@/components/dashboard/stat-card";
import { BreakdownChart } from "@/components/dashboard/breakdown-chart";
import { MainLayout } from "@/components/layout/main-layout";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { BoardTypeMonthlyChart } from "@/components/dashboard/board-type-monthly-chart";
import { Order } from "@/lib/types";
import { getOrdersFirebase } from "@/data/firebase-data";
import { useAuth } from "@/context/auth-context";
import { isWithinInterval, startOfMonth, endOfMonth, startOfYear, endOfYear } from "date-fns";


export default function DashboardPage() {
    const { setIsNavigating } = useAuth();
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [stats, setStats] = React.useState({
        activeOrders: 0,
        activeQuantity: 0,
        completedMonth: 0,
        completedYear: 0,
    });
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        const getStats = async () => {
            const fetchedOrders = await getOrdersFirebase();
            const now = new Date();
            
            const activeOrders = fetchedOrders.filter((o: Order) => o.status === 'active' || o.status === 'completed');
            const activeQuantity = activeOrders.flatMap(o => o.items).reduce((sum, item) => sum + item.quantity, 0);
            
            const completedThisMonth = fetchedOrders.filter((o: Order) => 
                o.status === 'dispatched' && 
                o.createdAt &&
                isWithinInterval(new Date(o.createdAt), { start: startOfMonth(now), end: endOfMonth(now) })
            );

            const completedThisYear = fetchedOrders.filter((o: Order) => 
                o.status === 'dispatched' && 
                o.createdAt &&
                isWithinInterval(new Date(o.createdAt), { start: startOfYear(now), end: endOfYear(now) })
            );
            
            setOrders(fetchedOrders);
            setStats({
                activeOrders: activeOrders.length,
                activeQuantity: activeQuantity,
                completedMonth: completedThisMonth.length,
                completedYear: completedThisYear.length,
            });
            setLoading(false);
        }
        getStats();
    }, []);

  return (
    <MainLayout>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
           <h2 className="text-xl font-bold tracking-tight">Orders Dashboard</h2>
           <Button asChild>
              <Link href="/orders/new" onClick={() => setIsNavigating(true)}>
                  <PlusCircle />
                  <span>New Order</span>
              </Link>
          </Button>
        </div>
        {loading ? (
             <div className="flex justify-center items-center h-48"><Loader2 className="h-8 w-8 animate-spin" /></div>
        ) : (
            <>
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
            </>
        )}
      </div>
    </MainLayout>
  );
}
