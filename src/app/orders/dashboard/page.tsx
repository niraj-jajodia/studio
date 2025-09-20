
"use client";

import * as React from "react";
import { AreaChart, CalendarCheck2, Boxes, TrendingUp, PlusCircle, Loader2, Upload, Download, ArrowLeft } from "lucide-react";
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
import { isWithinInterval, startOfMonth, endOfMonth, startOfYear, endOfYear, format as formatDate } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { Tooltip, TooltipProvider, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/layout/page-header";
import { useRouter } from "next/navigation";


export default function DashboardPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const [orders, setOrders] = React.useState<Order[]>([]);
    const [stats, setStats] = React.useState({
        activeOrders: 0,
        activeQuantity: 0,
        completedMonth: 0,
        completedYear: 0,
    });
    const [loading, setLoading] = React.useState(true);
    const router = useRouter();


    const handleOrdersChange = React.useCallback(async () => {
        setLoading(true);
        const fetchedOrders = await getOrdersFirebase();
        const now = new Date();
        
        const activeOrdersList = fetchedOrders.filter((o: Order) => o.status === 'active' || o.status === 'completed');
        const activeQuantity = activeOrdersList.flatMap(o => o.items).reduce((sum, item) => sum + item.quantity, 0);
        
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
            activeOrders: activeOrdersList.length,
            activeQuantity: activeQuantity,
            completedMonth: completedThisMonth.length,
            completedYear: completedThisYear.length,
        });
        setLoading(false);
    }, []);

    React.useEffect(() => {
        handleOrdersChange();
    }, [handleOrdersChange]);

    
    const handleExport = () => {
        if (loading) {
            toast({ title: "Please wait", description: "Orders are still loading." });
            return;
        }
        const activeOrders = orders.filter(o => ['active', 'completed', 'on-hold'].includes(o.status));
        if (activeOrders.length === 0) {
            toast({ title: "No Orders", description: "There are no active orders to export." });
            return;
        }

        const headers = ["Order Date", "Customer Name", "Contact Number", "Expected Dispatch Date", "Board Type", "Thickness", "Size", "Lamination", "Finish", "PVC", "Design 1", "Design 2", "Quantity", "Special Notes", "Order Item Status"];
        
        const rows = activeOrders.flatMap(order => 
            order.items.map(item => [
                `"${formatDate(new Date(order.createdAt), 'dd-MM-yyyy')}"`,
                `"${order.customerName}"`,
                `"${order.contactNumber}"`,
                `"${formatDate(new Date(order.expectedDispatchDate), 'dd-MM-yyyy')}"`,
                `"${item.boardType}"`,
                item.thickness,
                `"${item.size}"`,
                `"${item.lamination}"`,
                `"${item.laminateFinish || ''}"`,
                `"${item.pvc || ''}"`,
                `"${item.side1Design || ''}"`,
                `"${item.side2Design || ''}"`,
                item.quantity,
                `"${order.specialNotes || ''}"`,
                `"${item.orderItemStatus || ''}"`
            ])
        );

        const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `active_orders_export_${formatDate(new Date(), 'yyyy-MM-dd')}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        toast({ title: "Export Successful", description: `${activeOrders.length} orders exported.` });
    };

  return (
    <MainLayout>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
            <div className="flex-1">
                <PageHeader title="Orders Dashboard"/>
            </div>
           <div className="flex items-center gap-2">
                <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                    <Link href="/">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to Home
                    </Link>
                </Button>
                 <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button variant="outline" size="icon" onClick={handleExport} disabled={loading}>
                                <Download className="h-4 w-4" />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent><p>Export Active Orders</p></TooltipContent>
                    </Tooltip>
                 </TooltipProvider>
                <Button asChild>
                    <Link href="/orders/new" onClick={() => setIsNavigating(true)}>
                        <PlusCircle />
                        <span>New Order</span>
                    </Link>
                </Button>
           </div>
        </div>
        {loading ? (
             <div className="flex justify-center items-center h-48"><Loader2 className="h-8 w-8 animate-spin" /></div>
        ) : (
            <>
                <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-4">
                  <StatCard 
                    title="Total Active Orders" 
                    value={stats.activeOrders.toLocaleString('en-IN')} 
                    icon={Boxes}
                    link="/orders"
                  />
                  <StatCard
                    title="Total Active Quantity"
                    value={`${stats.activeQuantity.toLocaleString('en-IN')} pcs`}
                    icon={AreaChart}
                    link="/breakdown/active-orders"
                  />
                  <StatCard
                    title="Orders Dispatched This Month"
                    value={stats.completedMonth.toLocaleString('en-IN')}
                    icon={CalendarCheck2}
                    link="/breakdown/completed-month"
                  />
                  <StatCard
                    title="Orders Dispatched This Year"
                    value={stats.completedYear.toLocaleString('en-IN')}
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
