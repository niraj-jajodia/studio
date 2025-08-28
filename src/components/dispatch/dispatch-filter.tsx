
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
import { Button } from "../ui/button";
import { DispatchStatus } from "@/lib/types";

export type DispatchFilterValues = {
  vehicleNumber: string;
  status: DispatchStatus | 'all';
  invoiceNumber: string;
  customerName: string;
};

const statusOptions: { value: DispatchStatus | 'all'; label: string }[] = [
    { value: 'all', label: 'All Statuses' },
    { value: 'Planned for Dispatch', label: 'Planned for Dispatch' },
    { value: 'Dispatched', label: 'Dispatched' },
];

interface DispatchFiltersProps {
  initialFilters: DispatchFilterValues;
  onApply: (filters: DispatchFilterValues) => void;
  onReset: () => void;
  onCancel: () => void;
}

export function DispatchFilters({ onApply, onReset, onCancel, initialFilters }: DispatchFiltersProps) {
  const [filters, setFilters] = React.useState<DispatchFilterValues>(initialFilters);

  React.useEffect(() => {
    setFilters(initialFilters);
  }, [initialFilters]);

  const handleFilterChange = <K extends keyof DispatchFilterValues>(key: K, value: DispatchFilterValues[K]) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };
  
  const handleReset = () => {
    setFilters({ vehicleNumber: "", status: 'all', invoiceNumber: "", customerName: "" });
    onReset();
  };
  
  const handleApply = () => {
      onApply(filters);
  }

  return (
    <div className="grid grid-cols-1 gap-4 py-4">
        <Input
            placeholder="Filter by Vehicle Number..."
            value={filters.vehicleNumber}
            onChange={(e) => handleFilterChange('vehicleNumber', e.target.value)}
        />
         <Input
            placeholder="Filter by Customer Name..."
            value={filters.customerName}
            onChange={(e) => handleFilterChange('customerName', e.target.value)}
        />
         <Input
            placeholder="Filter by Invoice Number..."
            value={filters.invoiceNumber}
            onChange={(e) => handleFilterChange('invoiceNumber', e.target.value)}
        />
        <Select
            value={filters.status}
            onValueChange={(value: DispatchStatus | 'all') => handleFilterChange('status', value)}
        >
            <SelectTrigger>
                <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
                {statusOptions.map(option => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
            </SelectContent>
        </Select>
        <div className="flex justify-end gap-2 pt-4">
            <Button variant="ghost" onClick={onCancel}>Cancel</Button>
            <Button variant="outline" onClick={handleReset}>Reset</Button>
            <Button onClick={handleApply}>Apply Filters</Button>
        </div>
    </div>
  );
}
