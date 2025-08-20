
import type { OrderStatus } from "./types";

export type SortOption = 
    | 'createdAt_desc'
    | 'createdAt_asc'
    | 'customerName_asc'
    | 'customerName_desc'
    | 'status_asc'
    | 'status_desc'
    | 'quantity_desc'
    | 'quantity_asc';

export type FilterValues = {
  status: OrderStatus | 'all';
  customerName: string;
  date: Date | string | null;
};
