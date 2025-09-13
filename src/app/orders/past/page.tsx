
"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { OrdersList } from "@/components/orders/orders-list";
import { MainLayout } from "@/components/layout/main-layout";
import { getOrdersFirebase } from "@/data/firebase-data";
import { Order, OrderStatus } from "@/lib/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { OrderFilters } from "@/components/orders/order-filters";
import { Button } from "@/components/ui/button";
import { Filter, Loader2, ArrowLeft } from "lucide-react";
import { isSameDay } from "date-fns";
import { useAuth } from "@/context/auth-context";
import { FilterValues, SortOption } from "@/lib/types-ui";
import Link from "next/link";

const relevantStatuses: OrderStatus[] = ['dispatched'];
const PAGE_SIZE = 10;

export default function PastOrdersPage() {
    const { userDetails, updateUser, setIsNavigating } = useAuth();
    const [allOrders, setAllOrders] = React.useState<Order[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [visibleOrders, setVisibleOrders] = React.useState<Order[]>([]);
    const [hasMore, setHasMore] = React.useState(true);

    const [filters, setFilters] = React.useState<FilterValues>(() => userDetails?.pastOrdersFilters || {
        status: 'all',
        customerName: '',
        date: null,
    });
    const [sort, setSort] = React.useState<SortOption>(() => userDetails?.pastOrdersSort || 'createdAt_desc');
    const [isFilterModalOpen, setIsFilterModalOpen] = React.useState(false);

    React.useEffect(() => {
        if(userDetails?.pastOrdersFilters) setFilters(userDetails.pastOrdersFilters);
        if(userDetails?.pastOrdersSort) setSort(userDetails.pastOrdersSort);
    }, [userDetails]);

    const handleOrdersChange = React.useCallback(async () => {
        setLoading(true);
        const freshOrders = await getOrdersFirebase();
        const relevantOrders = freshOrders.filter(o => relevantStatuses.includes(o.status));
        setAllOrders(relevantOrders);
        setLoading(false);
    }, []);

    React.useEffect(() => {
        handleOrdersChange();
    }, [handleOrdersChange]);

    const filteredAndSortedOrders = React.useMemo(() => {
        let filtered = [...allOrders];

        // Apply filters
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
            
            // Secondary sort for stability
            return a.id.localeCompare(b.id);
        });

        return filtered;

    }, [allOrders, filters, sort]);
    
    React.useEffect(() => {
        setVisibleOrders(filteredAndSortedOrders.slice(0, PAGE_SIZE));
        setHasMore(filteredAndSortedOrders.length > PAGE_SIZE);
    }, [filteredAndSortedOrders]);

    const loadMore = () => {
        const currentLength = visibleOrders.length;
        const nextOrders = filteredAndSortedOrders.slice(currentLength, currentLength + PAGE_SIZE);
        setVisibleOrders(prev => [...prev, ...nextOrders]);
        setHasMore(currentLength + PAGE_SIZE < filteredAndSortedOrders.length);
    };

     const handleApplyFilters = (newFilters: FilterValues, newSort: SortOption) => {
        const serializableFilters = {
            ...newFilters,
            date: newFilters.date ? newFilters.date.toISOString() : null
        };
        setFilters(newFilters);
        setSort(newSort);
        updateUser({ pastOrdersFilters: serializableFilters, pastOrdersSort: newSort });
        setIsFilterModalOpen(false);
    };

    const handleResetFilters = () => {
        const defaultFilters = { status: 'all', customerName: '', date: null };
        const defaultSort = 'createdAt_desc';
        setFilters(defaultFilters);
        setSort(defaultSort);
        updateUser({ pastOrdersFilters: defaultFilters, pastOrdersSort: defaultSort });
        setIsFilterModalOpen(false);
    };

    const description = loading ? "Loading orders..." : `You have ${filteredAndSortedOrders.length} past orders.`;


    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between">
                    <PageHeader title="Past Orders" description={description} />
                    <div className="flex items-center gap-2">
                         <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                            <Link href="/orders/dashboard">
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back to Dashboard
                            </Link>
                        </Button>
                         <Dialog open={isFilterModalOpen} onOpenChange={setIsFilterModalOpen}>
                            <DialogTrigger asChild>
                                <Button variant="outline" size="icon">
                                    <Filter className="h-4 w-4"/>
                                    <span className="sr-only">Filter / Sort</span>
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Filter & Sort Orders</DialogTitle>
                                </DialogHeader>
                                <OrderFilters 
                                    availableStatuses={[]}
                                    initialFilters={filters}
                                    initialSort={sort}
                                    onApply={handleApplyFilters}
                                    onReset={handleResetFilters}
                                    onCancel={() => setIsFilterModalOpen(false)}
                                />
                            </DialogContent>
                        </Dialog>
                    </div>
                </div>
                 {loading ? (
                    <div className="flex items-center justify-center p-8">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : (
                    <>
                        <OrdersList 
                            orders={visibleOrders}
                            onOrdersChange={handleOrdersChange} 
                            isPastOrders={true}
                        />
                         {hasMore && (
                            <div className="flex justify-center">
                                <Button onClick={loadMore} variant="outline">Load More</Button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </MainLayout>
    );
}

    
