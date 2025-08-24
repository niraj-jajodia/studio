
"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { CalendarIcon, X } from "lucide-react";
import { format } from "date-fns";
import { OrderStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { FilterValues, SortOption } from "@/lib/types-ui";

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

interface OrderFiltersProps {
  initialFilters: FilterValues;
  initialSort: SortOption;
  onApply: (filters: FilterValues, sort: SortOption) => void;
  onReset: () => void;
  onCancel: () => void;
  availableStatuses: OrderStatus[];
}

export function OrderFilters({ onApply, onReset, onCancel, availableStatuses, initialFilters, initialSort }: OrderFiltersProps) {
  const [filters, setFilters] = React.useState<FilterValues>(initialFilters);
  const [sort, setSort] = React.useState<SortOption>(initialSort);
  const [isDatePickerOpen, setIsDatePickerOpen] = React.useState(false);

  React.useEffect(() => {
    // When initialFilters change (e.g., from userDetails), update the local state.
    // Also, handle the date which might be a string from JSON.
    const date = initialFilters.date ? new Date(initialFilters.date) : null;
    setFilters({...initialFilters, date });
    setSort(initialSort);
  }, [initialFilters, initialSort]);

  const handleFilterChange = <K extends keyof FilterValues>(key: K, value: FilterValues[K]) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };
  
  const handleSortChange = (value: SortOption) => {
      setSort(value);
  }

  const handleReset = () => {
    setFilters({ status: 'all', customerName: '', date: null });
    setSort('createdAt_desc');
    onReset();
  };
  
  const handleApply = () => {
      onApply(filters, sort);
  }


  return (
    <div className="grid grid-cols-1 gap-4">
        <Input
            placeholder="Filter by customer name..."
            value={filters.customerName}
            onChange={(e) => handleFilterChange('customerName', e.target.value)}
        />
            <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    className={cn("justify-start text-left font-normal", !filters.date && "text-muted-foreground")}
                >
                    <CalendarIcon className="mr-2 h-4 w-4" />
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

        {availableStatuses.length > 0 && (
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
        )}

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

        <div className="flex justify-end gap-2 pt-4">
            <Button variant="ghost" onClick={onCancel}>Cancel</Button>
            <Button variant="outline" onClick={handleReset}>Reset</Button>
            <Button onClick={handleApply}>Apply</Button>
        </div>
    </div>
  );
}
