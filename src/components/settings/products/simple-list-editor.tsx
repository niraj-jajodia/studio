
"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PlusCircle, Trash2 } from "lucide-react";
import { ProductConfig, SimpleConfigKey } from "@/lib/types";
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "@/components/ui/table";

interface SimpleListEditorProps {
    configKey: SimpleConfigKey;
    label: string;
    config: ProductConfig;
    onConfigChange: (newConfig: ProductConfig) => void;
}

export function SimpleListEditor({ configKey, label, config, onConfigChange }: SimpleListEditorProps) {
    const [newItemValue, setNewItemValue] = React.useState('');

    const handleAddItem = () => {
        const value = newItemValue.trim();
        if (!value) return;
        const newId = value.toLowerCase().replace(/ /g, '-');
        const newItems = [...config[configKey], { id: newId, value }];
        onConfigChange({ ...config, [configKey]: newItems });
        setNewItemValue('');
    };

    const handleDeleteItem = (id: string) => {
        const newItems = config[configKey].filter(item => item.id !== id);
        onConfigChange({ ...config, [configKey]: newItems });
    };
    
    const items = config[configKey];

    return (
        <Card>
            <CardHeader>
                <CardTitle>{label}</CardTitle>
                <CardDescription>Manage the available {label.toLowerCase()}.</CardDescription>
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
                                {items.length > 0 ? items.map(item => (
                                    <TableRow key={item.id}>
                                        <TableCell>{item.value}</TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="ghost" size="icon" onClick={() => handleDeleteItem(item.id)}>
                                                <Trash2 className="h-4 w-4 text-destructive" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={2} className="text-center text-muted-foreground">No items added.</TableCell>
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

