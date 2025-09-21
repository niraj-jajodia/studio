
"use client";

import { useState, useEffect } from 'react';
import { Customer, ProductConfig, ReadyBoardStockItem } from '@/lib/types';
import { getCustomersFirebase, getProductConfig } from '@/data/firebase-data';
import { getReadyBoardStock } from '@/data/inventory-data';
import { useToast } from './use-toast';

type OrderFormData = {
    customers: Customer[];
    setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
    productConfig: ProductConfig | null;
    readyStock: ReadyBoardStockItem[];
    loading: boolean;
};

export function useOrderFormData(): OrderFormData {
    const { toast } = useToast();
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [productConfig, setProductConfig] = useState<ProductConfig | null>(null);
    const [readyStock, setReadyStock] = useState<ReadyBoardStockItem[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchInitialData = async () => {
            try {
                setLoading(true);
                const [fetchedCustomers, pConfig, fetchedReadyStock] = await Promise.all([
                    getCustomersFirebase(),
                    getProductConfig(),
                    getReadyBoardStock(),
                ]);
                setCustomers(fetchedCustomers);
                setProductConfig(pConfig);
                setReadyStock(fetchedReadyStock);
            } catch (error) {
                console.error("Failed to fetch order form data:", error);
                toast({
                    title: "Error Loading Data",
                    description: "Could not load the necessary data for the order form. Please try refreshing.",
                    variant: "destructive",
                });
            } finally {
                setLoading(false);
            }
        };
        fetchInitialData();
    }, [toast]);

    return { customers, setCustomers, productConfig, readyStock, loading };
}
