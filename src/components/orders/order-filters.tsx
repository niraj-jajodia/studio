
"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { CalendarIcon, RotateCcw, X } from "lucide-react";
import { format } from "date-fns";
import { OrderStatus } from "@/lib/types";
import { Card, CardContent } from "../ui/card";
import { cn } from "@/lib/utils";

export type SortOption = 
    | 'createdAt_desc'
    | 'createdAt_asc'
    | 'customerName_asc'
    | 'customerName_desc'
    | 'status_asc'
    | 'status_desc'
    | 'quantity_desc'
    | 'quantity_asc';

const sortOptions: { value: SortOption; label: string }[] = [
    { value: 'createdAt_desc', label: 'Newest First' },
    { value: 'createdAt_asc', label: 'Oldest First' },
    { value: 'customerName_asc', label: 'Customer Name (A-Z)' },
    { value: 'customerName_desc', label: 'Customer Name (Z-A)' },
    { value: 'status_asc', label: 'Status (A-Z)' },
    { value: 'status_desc', label: 'Status (Z-A)' },
    { value: 'quantity_desc', label: 'Quantity (High-Low)' },
    { value: 'quantity_asc', label: 'Quantity (Low-High)' },
];

export type FilterValues = {
  status: OrderStatus | 'all';
  customerName: string;
  date: Date | null;
};

interface OrderFiltersProps {
  onFilterChange: (filters: FilterValues) => void;
  onSortChange: (sort: SortOption) => void;
  availableStatuses: OrderStatus[];
}

export function OrderFilters({ onFilterChange, onSortChange, availableStatuses }: OrderFiltersProps) {
  const [filters, setFilters] = React.useState<FilterValues>({
    status: 'all',
    customerName: '',
    date: null,
  });
  const [sort, setSort] = React.useState<SortOption>('createdAt_desc');
  const [isDatePickerOpen, setIsDatePickerOpen] = React.useState(false);

  const handleFilterChange = <K extends keyof FilterValues>(key: K, value: FilterValues[K]) => {
    const newFilters = { ...filters, [key]: value };
    setFilters(newFilters);
    onFilterChange(newFilters);
  };
  
  const handleSortChange = (value: SortOption) => {
      setSort(value);
      onSortChange(value);
  }

  const handleReset = () => {
    const defaultFilters = { status: 'all' as const, customerName: '', date: null };
    const defaultSort = 'createdAt_desc';
    setFilters(defaultFilters);
    setSort(defaultSort);
    onFilterChange(defaultFilters);
    onSortChange(defaultSort);
  };


  return (
    <Card>
        <CardContent className="p-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <Input
                    placeholder="Filter by customer name..."
                    value={filters.customerName}
                    onChange={(e) => handleFilterChange('customerName', e.target.value)}
                />
                 <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                    <PopoverTrigger asChild>
                        <Button
                            variant="outline"
                            className={cn("justify-start text-left font-normal h-7", !filters.date && "text-muted-foreground")}
                        >
                            <CalendarIcon className="mr-2" />
                            {filters.date ? format(filters.date, "PPP") : <span>Filter by date</span>}
                            {filters.date && (
                                <X 
                                    className="ml-auto h-4 w-4 opacity-50" 
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleFilterChange('date', null);
                                    }}
                                />
                            )}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                            mode="single"
                            selected={filters.date || undefined}
                            onSelect={(d) => {
                                handleFilterChange('date', d || null)
                                setIsDatePickerOpen(false)
                            }}
                            initialFocus
                        />
                    </PopoverContent>
                </Popover>

                <Select
                    value={filters.status}
                    onValueChange={(value: OrderStatus | 'all') => handleFilterChange('status', value)}
                >
                    <SelectTrigger>
                        <SelectValue placeholder="Filter by status" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Statuses</SelectItem>
                        {availableStatuses.map(status => (
                            <SelectItem key={status} value={status} className="capitalize">{status.replace('-', ' ')}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <Select value={sort} onValueChange={handleSortChange}>
                    <SelectTrigger>
                        <SelectValue placeholder="Sort by" />
                    </SelectTrigger>
                    <SelectContent>
                        {sortOptions.map(option => (
                             <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                 <Button variant="ghost" onClick={handleReset} className="w-full h-7 col-span-full sm:col-span-1 lg:col-span-4">
                    <RotateCcw className="mr-2" />
                    Reset Filters & Sort
                </Button>
            </div>
        </CardContent>
    </Card>
  );
}
