
"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PlusCircle, Trash2, GripVertical } from "lucide-react";
import { ProductConfig, ProductVariable } from "@/lib/types";
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "@/components/ui/table";

type SimpleConfigKey = keyof Omit<ProductConfig, 'boardTypes' | 'rawBoardWeightConfig' | 'managerAdvanceApprovalLimit'>;

interface SimpleListEditorProps {
    configKey: SimpleConfigKey;
    label: string;
    config: ProductConfig;
    onConfigChange: (newConfig: ProductConfig) => void;
}

export function SimpleListEditor({ configKey, label, config, onConfigChange }: SimpleListEditorProps) {
    const [newItemValue, setNewItemValue] = React.useState('');
    const items = config[configKey as keyof ProductConfig] as ProductVariable[] | undefined || [];

    const handleAddItem = () => {
        const value = newItemValue.trim();
        if (!value) return;
        const newId = `${Date.now()}`;
        const newItems = [...items, { id: newId, value }];
        onConfigChange({ ...config, [configKey]: newItems });
        setNewItemValue('');
    };

    const handleDeleteItem = (id: string) => {
        const newItems = items.filter(item => item.id !== id);
        onConfigChange({ ...config, [configKey]: newItems });
    };

    const handleUpdateItem = (id: string, newValue: string) => {
        const newItems = items.map(item => 
            item.id === id ? { ...item, value: newValue } : item
        );
        onConfigChange({ ...config, [configKey]: newItems });
    };
    
    const handleDragStart = (e: React.DragEvent<HTMLTableRowElement>, index: number) => {
        e.dataTransfer.setData("itemIndex", String(index));
    };

    const handleDragOver = (e: React.DragEvent<HTMLTableRowElement>) => {
        e.preventDefault();
    };

    const handleDrop = (e: React.DragEvent<HTMLTableRowElement>, dropIndex: number) => {
        e.preventDefault();
        const dragIndex = Number(e.dataTransfer.getData("itemIndex"));
        if (dragIndex === dropIndex) return;

        const newItems = [...items];
        const [draggedItem] = newItems.splice(dragIndex, 1);
        newItems.splice(dropIndex, 0, draggedItem);
        onConfigChange({ ...config, [configKey]: newItems });
    };


    return (
        <Card>
            <CardHeader>
                <CardTitle>{label}</CardTitle>
                <CardDescription>Manage and reorder the available {label.toLowerCase()}.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-2">
                    <div className="flex gap-2">
                        <Input
                            placeholder={`New ${label.slice(0,-1)}...`}
                            value={newItemValue}
                            onChange={(e) => setNewItemValue(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleAddItem()}
                        />
                        <Button onClick={handleAddItem} size="icon">
                            <PlusCircle />
                        </Button>
                    </div>
                    <div className="max-h-60 overflow-y-auto border rounded-md">
                        <Table>
                            <TableBody>
                                {items.length > 0 ? items.map((item, index) => (
                                    <TableRow 
                                        key={item.id}
                                        draggable
                                        onDragStart={(e) => handleDragStart(e, index)}
                                        onDragOver={handleDragOver}
                                        onDrop={(e) => handleDrop(e, index)}
                                        className="group"
                                    >
                                        <TableCell className="w-8">
                                            <GripVertical className="h-4 w-4 text-muted-foreground cursor-grab group-hover:text-foreground" />
                                        </TableCell>
                                        <TableCell>
                                            <Input
                                                value={item.value}
                                                onChange={(e) => handleUpdateItem(item.id, e.target.value)}
                                                className="h-8"
                                            />
                                        </TableCell>
                                        <TableCell className="text-right w-12">
                                            <Button variant="ghost" size="icon" onClick={() => handleDeleteItem(item.id)}>
                                                <Trash2 className="h-4 w-4 text-destructive" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={3} className="text-center text-muted-foreground">No items added.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
