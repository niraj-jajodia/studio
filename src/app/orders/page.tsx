

"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import Link from "next/link";
import { PlusCircle, Filter, Loader2, Upload, Download } from "lucide-react";
import { OrdersList } from "@/components/orders/orders-list";
import { MainLayout } from "@/components/layout/main-layout";
import { getOrdersFirebase, addOrderFirebase, getProductConfig, addCustomerFirebase, getCustomersFirebase, updateCustomerFirebase } from "@/data/firebase-data";
import { Order, OrderStatus, ProductConfig, Customer, OrderItem } from "@/lib/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { OrderFilters } from "@/components/orders/order-filters";
import { isSameDay, parse, format as formatDate, isBefore } from "date-fns";
import { useAuth } from "@/context/auth-context";
import { FilterValues, SortOption } from "@/lib/types-ui";
import { useToast } from "@/hooks/use-toast";
import { updateRawBoardStockItem } from "@/data/inventory-data";
import { ImportProgressBar } from "@/components/orders/import-progress-bar";

const relevantStatuses: OrderStatus[] = ['active', 'completed', 'on-hold', 'draft'];
const PAGE_SIZE = 10;

export default function OrdersPage() {
    const { userDetails, updateUser, importProgress, setImportProgress, setIsNavigating } = useAuth();
    const { toast } = useToast();
    const [allOrders, setAllOrders] = React.useState<Order[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [isImporting, setIsImporting] = React.useState(false);
    const [visibleOrders, setVisibleOrders] = React.useState<Order[]>([]);
    const [hasMore, setHasMore] = React.useState(true);

    const importInputRef = React.useRef<HTMLInputElement>(null);
    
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

    const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;
        
        setIsImporting(true);
        setImportProgress({ processed: 0, total: 1 });

        try {
            const productConfig = await getProductConfig();
            const customers = await getCustomersFirebase();
            const reader = new FileReader();
            reader.onload = async (e) => {
                const text = e.target?.result as string;
                await parseAndCreateOrders(text, productConfig, customers);
                 if (importInputRef.current) {
                    importInputRef.current.value = "";
                }
            };
            reader.readAsText(file);
        } catch (error: any) {
            toast({ title: "Import Failed", description: error.message, variant: "destructive" });
            setImportProgress(null);
            setIsImporting(false);
        }
    };
    
    const handleExport = () => {
        if (loading) {
            toast({ title: "Please wait", description: "Orders are still loading." });
            return;
        }
        if (allOrders.length === 0) {
            toast({ title: "No Orders", description: "There are no active orders to export." });
            return;
        }

        const headers = ["Order Date", "Customer Name", "Contact Number", "Expected Dispatch Date", "Board Type", "Thickness", "Size", "Lamination", "Finish", "PVC", "Design 1", "Design 2", "Quantity", "Special Notes", "Order Item Status"];
        
        const rows = allOrders.flatMap(order => 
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

        toast({ title: "Export Successful", description: `${allOrders.length} orders exported.` });
    };

    const parseCsvLine = (line: string): string[] => {
        const result: string[] = [];
        let current = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            const char = line[i];
            if (char === '"' && (i === 0 || line[i-1] !== '\\')) {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                result.push(current.trim());
                current = '';
            } else {
                current += char;
            }
        }
        result.push(current.trim());
        return result.map(v => v.replace(/^"|"$/g, '')); // Remove surrounding quotes
    };


    const parseAndCreateOrders = async (csvText: string, productConfig: ProductConfig, customers: Customer[]) => {
        try {
            const lines = csvText.split('\n').filter(line => line.trim() !== '');
            if (lines.length < 2) throw new Error("CSV file is empty or has no data rows.");
            
            const headers = parseCsvLine(lines[0]);
            const expectedHeaders = ["Order Date", "Customer Name", "Contact Number", "Expected Dispatch Date", "Board Type", "Thickness", "Size", "Lamination", "Finish", "PVC", "Design 1", "Design 2", "Quantity", "Special Notes", "Order Item Status"];
            if (!expectedHeaders.every(h => headers.includes(h))) {
                throw new Error("CSV headers do not match the expected format.");
            }
            
            // Build sets for quick validation lookups
            const allProductOptions = {
                boardTypes: new Set((productConfig.boardTypes || []).map(o => o.value)),
                laminationOptions: new Set((productConfig.laminationOptions || []).map(o => o.value)),
                finishOptions: new Set((productConfig.finishOptions || []).map(o => o.value)),
                pvcOptions: new Set((productConfig.pvcOptions || []).map(o => o.value)),
                designOptions: new Set((productConfig.designOptions || []).map(o => o.value)),
                orderItemStatusOptions: new Set((productConfig.orderItemStatusOptions || []).map(o => o.value)),
                boardTypeConfigs: new Map((productConfig.boardTypes || []).map(bt => [bt.value, bt])),
            };

            const headerIndexMap = headers.reduce((acc, header, index) => {
                acc[header] = index;
                return acc;
            }, {} as Record<string, number>);

            const itemsToGroup = lines.slice(1).map((line, lineIndex) => {
                const values = parseCsvLine(line);
                
                const getItemValue = (header: string) => (values[headerIndexMap[header]] || '').trim();
                const rowNum = lineIndex + 2;

                const item = {
                    line: rowNum,
                    orderDateStr: getItemValue("Order Date"),
                    customerName: getItemValue("Customer Name"),
                    contactNumber: getItemValue("Contact Number"),
                    dispatchDateStr: getItemValue("Expected Dispatch Date"),
                    boardType: getItemValue("Board Type"),
                    thickness: parseFloat(getItemValue("Thickness")),
                    size: getItemValue("Size"),
                    lamination: getItemValue("Lamination"),
                    laminateFinish: getItemValue("Finish"),
                    pvc: getItemValue("PVC"),
                    side1Design: getItemValue("Design 1"),
                    side2Design: getItemValue("Design 2"),
                    quantity: parseInt(getItemValue("Quantity"), 10),
                    specialNotes: getItemValue("Special Notes"),
                    orderItemStatus: getItemValue("Order Item Status"),
                };
                
                // --- Comprehensive Validation ---
                if (!item.orderDateStr || !item.customerName || !item.boardType || isNaN(item.thickness) || !item.size || isNaN(item.quantity) || !item.lamination || !item.orderItemStatus || !item.dispatchDateStr) {
                    throw new Error(`Row ${rowNum}: Missing or invalid required data. Check all dates, customer name, order item status, and board specifications.`);
                }
                
                const orderDate = parse(item.orderDateStr, 'dd-MM-yyyy', new Date());
                const dispatchDate = parse(item.dispatchDateStr, 'dd-MM-yyyy', new Date());

                if (isNaN(orderDate.getTime()) || isNaN(dispatchDate.getTime())) {
                    throw new Error(`Row ${rowNum}: Invalid date format. Please use DD-MM-YYYY.`);
                }

                if (isBefore(dispatchDate, orderDate)) {
                    throw new Error(`Row ${rowNum}: Expected Dispatch Date cannot be before the Order Date.`);
                }
                
                if (!allProductOptions.boardTypes.has(item.boardType)) throw new Error(`Row ${rowNum}: Board Type "${item.boardType}" is not a valid option.`);
                
                const boardConfig = allProductOptions.boardTypeConfigs.get(item.boardType);
                if (!boardConfig) throw new Error(`Row ${rowNum}: Invalid configuration for Board Type "${item.boardType}".`);
                if (!boardConfig.thicknesses || boardConfig.thicknesses.length === 0) {
                    throw new Error(`Row ${rowNum}: No thicknesses are configured for Board Type "${item.boardType}". Please check settings.`);
                }

                const thicknessConfig = boardConfig.thicknesses.find(t => t.value === item.thickness);
                if (!thicknessConfig) throw new Error(`Row ${rowNum}: Thickness "${item.thickness}mm" is not valid for Board Type "${item.boardType}".`);
                if (!thicknessConfig.sizes || thicknessConfig.sizes.length === 0) {
                    throw new Error(`Row ${rowNum}: No sizes are configured for Thickness "${item.thickness}mm" in Board Type "${item.boardType}". Please check settings.`);
                }
                
                const sizeConfig = thicknessConfig.sizes.find(s => s.value === item.size);
                if (!sizeConfig) throw new Error(`Row ${rowNum}: Size "${item.size}ft" is not valid for Thickness "${item.thickness}mm".`);

                if (!allProductOptions.laminationOptions.has(item.lamination)) throw new Error(`Row ${rowNum}: Lamination "${item.lamination}" is not a valid option.`);
                
                if(item.lamination !== 'Plain') {
                    if (item.laminateFinish && !allProductOptions.finishOptions.has(item.laminateFinish)) throw new Error(`Row ${rowNum}: Finish "${item.laminateFinish}" is not a valid option.`);
                    if (item.pvc && !allProductOptions.pvcOptions.has(item.pvc)) throw new Error(`Row ${rowNum}: PVC "${item.pvc}" is not a valid option.`);
                    if (item.side1Design && !allProductOptions.designOptions.has(item.side1Design)) throw new Error(`Row ${rowNum}: Design 1 "${item.side1Design}" is not a valid option.`);
                    if (item.side2Design && !allProductOptions.designOptions.has(item.side2Design)) throw new Error(`Row ${rowNum}: Design 2 "${item.side2Design}" is not a valid option.`);
                }
                
                if (!allProductOptions.orderItemStatusOptions.has(item.orderItemStatus)) throw new Error(`Row ${rowNum}: Order Item Status "${item.orderItemStatus}" is not a valid configured option.`);

                return item;
            });
            
            const groupedOrders = itemsToGroup.reduce((acc, item) => {
                const key = `${item.orderDateStr}-${item.customerName}`;
                if (!acc[key]) {
                    const orderDate = parse(item.orderDateStr, 'dd-MM-yyyy', new Date());
                    const dispatchDate = parse(item.dispatchDateStr, 'dd-MM-yyyy', new Date());
                    acc[key] = {
                        customerName: item.customerName,
                        contactNumber: item.contactNumber,
                        expectedDispatchDate: dispatchDate,
                        createdAt: orderDate,
                        updatedAt: new Date(),
                        items: [],
                        specialNotes: item.specialNotes
                    };
                }
                
                const isEndState = ['Completed', 'Dispatched', 'Cancelled'].includes(item.orderItemStatus);
                const isCancelled = item.orderItemStatus === 'Cancelled';
                
                const weightConfig = productConfig.rawBoardWeightConfig;
                const thicknessString = String(item.thickness).replace('.', '_');
                const weightKey = `${item.boardType}-${thicknessString}-${item.size}`;
                const weightPerBoard = weightConfig?.[weightKey] || 0;
                const calculatedWeight = isCancelled ? 0 : (weightPerBoard * item.quantity);
                
                acc[key].items.push({
                    id: '', // Will be generated
                    boardType: item.boardType,
                    thickness: item.thickness,
                    size: item.size,
                    quantity: item.quantity,
                    lamination: item.lamination,
                    laminateFinish: item.laminateFinish,
                    pvc: item.pvc,
                    side1Design: item.side1Design,
                    side2Design: item.side2Design,
                    remainingqty: isEndState ? 0 : item.quantity,
                    orderItemStatus: item.orderItemStatus,
                    weight: calculatedWeight,
                });
                return acc;
            }, {} as Record<string, any>);
            
            const ordersToCreate = Object.values(groupedOrders);
            setImportProgress({ processed: 0, total: ordersToCreate.length });

            let createdCount = 0;
            for (const orderData of ordersToCreate) {
                
                let customerId = '';
                const existingCustomer = customers.find(c => c.name.toLowerCase() === orderData.customerName.toLowerCase());
                if(existingCustomer) {
                    customerId = existingCustomer.id;
                    if (orderData.contactNumber && orderData.contactNumber !== existingCustomer.contactNumber) {
                        await updateCustomerFirebase(existingCustomer.id, { contactNumber: orderData.contactNumber });
                    }
                } else {
                    const newCustomer = await addCustomerFirebase({ name: orderData.customerName, contactNumber: orderData.contactNumber });
                    customerId = newCustomer.id;
                }

                const nonCancelledItems = orderData.items.filter((item: OrderItem) => item.orderItemStatus !== 'Cancelled');
                const hasDispatchedItem = orderData.items.some((item: OrderItem) => item.orderItemStatus === 'Dispatched');

                let orderStatus: OrderStatus;
                
                if (orderData.items.every((item: OrderItem) => item.orderItemStatus === 'Cancelled')) {
                    orderStatus = 'cancelled';
                } else if (hasDispatchedItem) {
                    orderStatus = 'dispatched';
                } else if (nonCancelledItems.every((item: OrderItem) => item.orderItemStatus === 'Completed')) {
                    orderStatus = 'completed';
                } else {
                    orderStatus = 'active';
                }

                const totalWeight = orderData.items.reduce((sum: number, item: OrderItem) => sum + (item.weight || 0), 0);

                 const orderToSave: Omit<Order, 'id' | 'updatedAt'> = {
                    ...orderData,
                    customerId,
                    status: orderStatus,
                    totalWeight,
                };
                const savedOrder = await addOrderFirebase(orderToSave);
                createdCount++;
                setImportProgress(prev => prev ? { ...prev, processed: createdCount } : prev);

                for (const item of savedOrder.items) {
                     const thicknessString = String(item.thickness).replace(/\./g, '_');
                     const stockKey = `${item.boardType}-${thicknessString}-${item.size}`;
                     try {
                         await updateRawBoardStockItem(stockKey, { totalOrder: item.quantity });
                     } catch (stockError) {
                         console.error(`Failed to update stock for item ${stockKey}`, stockError);
                     }
                }
            }
            
            toast({ title: "Import Complete", description: `${createdCount} order(s) created from ${itemsToGroup.length} rows.` });
            handleOrdersChange();

        } catch (error: any) {
             toast({ title: "Import Failed", description: error.message, variant: "destructive" });
        } finally {
            setImportProgress(null);
            setIsImporting(false);
        }
    };


    const description = loading ? "Loading orders..." : `You have ${filteredAndSortedOrders.length} matching orders.`;

    return (
        <MainLayout>
             <Dialog open={isImporting} onOpenChange={setIsImporting}>
                <DialogContent hideCloseButton={true}>
                    <DialogHeader>
                        <DialogTitle>Importing Orders</DialogTitle>
                        <DialogDescription>
                            Your file is being processed. Please do not close this window.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        {importProgress && <ImportProgressBar />}
                    </div>
                </DialogContent>
            </Dialog>

            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader title="Active Orders" description={description} />
                    <div className="flex items-center gap-2">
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
                                    availableStatuses={relevantStatuses}
                                    initialFilters={filters}
                                    initialSort={sort}
                                    onApply={handleApplyFilters}
                                    onReset={handleResetFilters}
                                    onCancel={() => setIsFilterModalOpen(false)}
                                />
                            </DialogContent>
                        </Dialog>
                        <input
                            type="file"
                            ref={importInputRef}
                            className="hidden"
                            accept=".csv"
                            onChange={handleImport}
                        />
                         <Button variant="outline" size="icon" onClick={() => importInputRef.current?.click()} disabled={loading || isImporting}>
                            {isImporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                            <span className="sr-only">Import</span>
                        </Button>
                        <Button variant="outline" size="icon" onClick={handleExport} disabled={loading}>
                            <Download className="h-4 w-4" />
                            <span className="sr-only">Export</span>
                        </Button>
                        <Button asChild>
                            <Link href="/orders/new" onClick={() => setIsNavigating(true)}>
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
                    <>
                        <OrdersList 
                            orders={visibleOrders}
                            onOrdersChange={handleOrdersChange} 
                            isPastOrders={false} 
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
