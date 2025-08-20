

"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import Link from "next/link";
import { PlusCircle, Filter, Loader2 } from "lucide-react";
import { OrdersList } from "@/components/orders/orders-list";
import { MainLayout } from "@/components/layout/main-layout";
import { getOrdersFirebase, getRawBoardWeightConfig } from "@/data/firebase-data";
import { Order, OrderStatus, RawBoardWeightConfig } from "@/lib/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { OrderFilters } from "@/components/orders/order-filters";
import { isSameDay } from "date-fns";
import { useAuth } from "@/context/auth-context";
import { FilterValues, SortOption } from "@/lib/types-ui";

const relevantStatuses: OrderStatus[] = ['active', 'on-hold', 'draft'];

export default function OrdersPage() {
    const { userDetails, updateUser } = useAuth();
    const [allOrders, setAllOrders] = React.useState<Order[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [weightConfig, setWeightConfig] = React.useState<RawBoardWeightConfig>({});
    
    const [filters, setFilters] = React.useState<FilterValues>(() => userDetails?.activeOrdersFilters || {
        status: 'all',
        customerName: '',
        date: null,
    });

    const [sort, setSort] = React.useState<SortOption>(() => userDetails?.activeOrdersSort || 'createdAt_desc');
    
    const [isFilterModalOpen, setIsFilterModalOpen] = React.useState(false);

    React.useEffect(() => {
        if(userDetails?.activeOrdersFilters) setFilters(userDetails.activeOrdersFilters);
        if(userDetails?.activeOrdersSort) setSort(userDetails.activeOrdersSort);
    }, [userDetails]);

     const handleOrdersChange = React.useCallback(async () => {
        setLoading(true);
        const [freshOrders, fetchedWeights] = await Promise.all([
            getOrdersFirebase(),
            getRawBoardWeightConfig()
        ]);
        const relevantOrders = freshOrders.filter(o => relevantStatuses.includes(o.status));
        setAllOrders(relevantOrders);
        setWeightConfig(fetchedWeights);
        setLoading(false);
    }, []);

    React.useEffect(() => {
        handleOrdersChange();
    }, [handleOrdersChange]);

    const filteredAndSortedOrders = React.useMemo(() => {
        let filtered = [...allOrders];

        // Apply filters
        if (filters.status !== 'all') {
            filtered = filtered.filter(order => order.status === filters.status);
        }
        if (filters.customerName) {
            filtered = filtered.filter(order => order.customerName.toLowerCase().includes(filters.customerName.toLowerCase()));
        }
        if (filters.date) {
            const filterDate = new Date(filters.date);
            filtered = filtered.filter(order => order.createdAt && isSameDay(new Date(order.createdAt), filterDate));
        }

        // Apply sorting
        const [sortBy, sortDir] = sort.split('_');
        
        filtered.sort((a, b) => {
        let valA: any, valB: any;

        switch(sortBy) {
            case 'createdAt':
            valA = new Date(a.createdAt).getTime();
            valB = new Date(b.createdAt).getTime();
            break;
            case 'customerName':
            valA = a.customerName.toLowerCase();
            valB = b.customerName.toLowerCase();
            break;
            case 'status':
            valA = a.status;
            valB = b.status;
            break;
            case 'quantity':
            valA = a.items.reduce((sum, item) => sum + item.quantity, 0);
            valB = b.items.reduce((sum, item) => sum + item.quantity, 0);
            break;
            default:
            return 0;
        }

        if (valA < valB) {
            return sortDir === 'asc' ? -1 : 1;
        }
        if (valA > valB) {
            return sortDir === 'asc' ? 1 : -1;
        }
        return 0;
        });

        return filtered;

    }, [allOrders, filters, sort]);

    const handleApplyFilters = (newFilters: FilterValues, newSort: SortOption) => {
        const serializableFilters = {
            ...newFilters,
            date: newFilters.date ? newFilters.date.toISOString() : null
        };
        setFilters(newFilters);
        setSort(newSort);
        updateUser({ activeOrdersFilters: serializableFilters, activeOrdersSort: newSort });
        setIsFilterModalOpen(false);
    };

    const handleResetFilters = () => {
        const defaultFilters = { status: 'all', customerName: '', date: null };
        const defaultSort = 'createdAt_desc';
        setFilters(defaultFilters);
        setSort(defaultSort);
        updateUser({ activeOrdersFilters: defaultFilters, activeOrdersSort: defaultSort });
        setIsFilterModalOpen(false);
    };

    const description = loading ? "Loading orders..." : `You have ${allOrders.length} active orders.`;

    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader title="Active Orders" description={description} />
                    <div className="flex items-center gap-2">
                         <Dialog open={isFilterModalOpen} onOpenChange={setIsFilterModalOpen}>
                            <DialogTrigger asChild>
                                <Button variant="outline">
                                    <Filter className="mr-2 h-4 w-4"/>
                                    Filter / Sort
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Filter & Sort Orders</DialogTitle>
                                </DialogHeader>
                                <OrderFilters 
                                    availableStatuses={relevantStatuses}
                                    initialFilters={filters}
                                    initialSort={sort}
                                    onApply={handleApplyFilters}
                                    onReset={handleResetFilters}
                                    onCancel={() => setIsFilterModalOpen(false)}
                                />
                            </DialogContent>
                        </Dialog>
                        <Button asChild>
                            <Link href="/orders/new">
                                <PlusCircle />
                                <span>New Order</span>
                            </Link>
                        </Button>
                    </div>
                </div>
                {loading ? (
                    <div className="flex items-center justify-center p-8">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : (
                    <OrdersList 
                        orders={filteredAndSortedOrders}
                        onOrdersChange={handleOrdersChange} 
                        isPastOrders={false} 
                        weightConfig={weightConfig}
                    />
                )}
            </div>
        </MainLayout>
    );
}
