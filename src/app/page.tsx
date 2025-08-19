import { AreaChart, CalendarCheck2, Boxes, TrendingUp } from "lucide-react";
import { StatCard } from "@/components/dashboard/stat-card";
import { BreakdownChart } from "@/components/dashboard/breakdown-chart";
import { PageHeader } from "@/components/layout/page-header";

export default function DashboardPage() {
  // In a real app, this data would come from Firebase
  const stats = {
    activeOrders: 24,
    activeQuantity: 18750,
    completedMonth: 112,
    completedYear: 1345,
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Dashboard" description="An at-a-glance overview of your business metrics." />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard 
          title="Total Active Orders" 
          value={stats.activeOrders} 
          icon={Boxes}
          link="/breakdown/active-orders"
        />
        <StatCard
          title="Total Active Quantity"
          value={stats.activeQuantity.toLocaleString()}
          icon={AreaChart}
          link="/breakdown/active-quantity"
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
          <BreakdownChart />
      </div>
    </div>
  );
}
