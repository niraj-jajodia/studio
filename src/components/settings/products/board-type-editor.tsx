
"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PlusCircle, Trash2 } from "lucide-react";
import { ProductConfig, BoardType, ThicknessOption, ProductVariable } from "@/lib/types";
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "@/components/ui/table";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

interface BoardTypeEditorProps {
    config: ProductConfig;
    onConfigChange: (newConfig: ProductConfig) => void;
}

export function BoardTypeEditor({ config, onConfigChange }: BoardTypeEditorProps) {
    const [newItemValues, setNewItemValues] = React.useState<Record<string, string>>({});

    const handleAddBoardType = () => {
        const value = newItemValues['newBoardType']?.trim();
        if (!value) return;
        const newId = value.toLowerCase().replace(/ /g, '-');
        const newBoardType: BoardType = { id: newId, value, thicknesses: [] };
        onConfigChange({ ...config, boardTypes: [...config.boardTypes, newBoardType] });
        setNewItemValues(prev => ({ ...prev, newBoardType: '' }));
    };

    const handleDeleteBoardType = (id: string) => {
        onConfigChange({ ...config, boardTypes: config.boardTypes.filter(bt => bt.id !== id) });
    };

    const handleAddThickness = (boardTypeId: string) => {
        const value = newItemValues[`newThickness-${boardTypeId}`]?.trim();
        if (!value || isNaN(Number(value))) return;
        const newId = value; // Use value as id for simplicity
        const newThickness: ThicknessOption = { id: newId, value: Number(value), sizes: [] };

        const newBoardTypes = config.boardTypes.map(bt => {
            if (bt.id === boardTypeId) {
                const updatedThicknesses = bt.thicknesses ? [...bt.thicknesses, newThickness] : [newThickness];
                return { ...bt, thicknesses: updatedThicknesses.sort((a,b) => a.value - b.value) };
            }
            return bt;
        });
        onConfigChange({ ...config, boardTypes: newBoardTypes });
        setNewItemValues(prev => ({ ...prev, [`newThickness-${boardTypeId}`]: '' }));
    };

    const handleDeleteThickness = (boardTypeId: string, thicknessId: string) => {
        const newBoardTypes = config.boardTypes.map(bt => {
            if (bt.id === boardTypeId) {
                return { ...bt, thicknesses: bt.thicknesses.filter(t => t.id !== thicknessId) };
            }
            return bt;
        });
        onConfigChange({ ...config, boardTypes: newBoardTypes });
    }

    const handleAddSize = (boardTypeId: string, thicknessId: string) => {
        const value = newItemValues[`newSize-${boardTypeId}-${thicknessId}`]?.trim();
        if (!value) return;
        const newId = value.toLowerCase().replace(/ /g, '-');
        const newSize: ProductVariable = { id: newId, value };

        const newBoardTypes = config.boardTypes.map(bt => {
            if (bt.id === boardTypeId) {
                const newThicknesses = bt.thicknesses.map(t => {
                    if (t.id === thicknessId) {
                        const updatedSizes = t.sizes ? [...t.sizes, newSize] : [newSize];
                        return { ...t, sizes: updatedSizes };
                    }
                    return t;
                });
                return { ...bt, thicknesses: newThicknesses };
            }
            return bt;
        });
        onConfigChange({ ...config, boardTypes: newBoardTypes });
        setNewItemValues(prev => ({ ...prev, [`newSize-${boardTypeId}-${thicknessId}`]: '' }));
    };

    const handleDeleteSize = (boardTypeId: string, thicknessId: string, sizeId: string) => {
        const newBoardTypes = config.boardTypes.map(bt => {
            if (bt.id === boardTypeId) {
                const newThicknesses = bt.thicknesses.map(t => {
                    if (t.id === thicknessId) {
                        return { ...t, sizes: t.sizes.filter(s => s.id !== sizeId) };
                    }
                    return t;
                });
                return { ...bt, thicknesses: newThicknesses };
            }
            return bt;
        });
        onConfigChange({ ...config, boardTypes: newBoardTypes });
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>Board Types, Thicknesses & Sizes</CardTitle>
                <CardDescription>Manage board types and their specific thickness and size options.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-2 mb-4">
                    <div className="flex gap-2">
                        <Input
                            placeholder="New Board Type..."
                            value={newItemValues['newBoardType'] || ''}
                            onChange={(e) => setNewItemValues(prev => ({...prev, 'newBoardType': e.target.value}))}
                            onKeyDown={(e) => e.key === 'Enter' && handleAddBoardType()}
                        />
                        <Button onClick={handleAddBoardType} size="icon">
                            <PlusCircle />
                        </Button>
                    </div>
                </div>

                <Accordion type="multiple" className="w-full">
                    {config.boardTypes.map(boardType => (
                        <AccordionItem value={boardType.id} key={boardType.id}>
                            <div className="flex items-center w-full">
                                <AccordionTrigger className="flex-1">
                                    {boardType.value}
                                </AccordionTrigger>
                                <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); handleDeleteBoardType(boardType.id);}}>
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                            </div>
                            <AccordionContent>
                            <div className="p-4 bg-muted/50 rounded-md">
                                    <h4 className="font-semibold text-sm mb-2">Thicknesses for {boardType.value}</h4>
                                <div className="flex gap-2 mb-2">
                                        <Input
                                            placeholder="New Thickness (mm)..."
                                            type="number"
                                            value={newItemValues[`newThickness-${boardType.id}`] || ''}
                                            onChange={(e) => setNewItemValues(prev => ({...prev, [`newThickness-${boardType.id}`]: e.target.value}))}
                                            onKeyDown={(e) => e.key === 'Enter' && handleAddThickness(boardType.id)}
                                        />
                                        <Button onClick={() => handleAddThickness(boardType.id)} size="icon">
                                            <PlusCircle />
                                        </Button>
                                </div>
                                <Accordion type="multiple" className="w-full bg-background rounded-md px-2">
                                    {boardType.thicknesses && boardType.thicknesses.map(thickness => (
                                        <AccordionItem value={thickness.id} key={thickness.id}>
                                            <div className="flex items-center w-full">
                                                    <AccordionTrigger className="flex-1">
                                                    {thickness.value}mm
                                                </AccordionTrigger>
                                                <Button variant="ghost" size="icon" onClick={(e) => {e.stopPropagation(); handleDeleteThickness(boardType.id, thickness.id)}}>
                                                    <Trash2 className="h-4 w-4 text-destructive" />
                                                </Button>
                                            </div>
                                            <AccordionContent>
                                                    <div className="p-4 bg-muted/50 rounded-md">
                                                        <h5 className="font-semibold text-xs mb-2">Sizes for {thickness.value}mm</h5>
                                                        <div className="flex gap-2 mb-2">
                                                            <Input
                                                                placeholder="New Size (e.g. 8x4)..."
                                                                value={newItemValues[`newSize-${boardType.id}-${thickness.id}`] || ''}
                                                                onChange={(e) => setNewItemValues(prev => ({...prev, [`newSize-${boardType.id}-${thickness.id}`]: e.target.value}))}
                                                                onKeyDown={(e) => e.key === 'Enter' && handleAddSize(boardType.id, thickness.id)}
                                                            />
                                                            <Button onClick={() => handleAddSize(boardType.id, thickness.id)} size="icon">
                                                                <PlusCircle />
                                                            </Button>
                                                        </div>
                                                        <div className="max-h-48 overflow-y-auto border rounded-md bg-background">
                                                            <Table>
                                                                <TableBody>
                                                                    {thickness.sizes && thickness.sizes.length > 0 ? thickness.sizes.map(s => (
                                                                        <TableRow key={s.id}>
                                                                            <TableCell>{s.value} ft</TableCell>
                                                                            <TableCell className="text-right">
                                                                                <Button variant="ghost" size="icon" onClick={() => handleDeleteSize(boardType.id, thickness.id, s.id)}>
                                                                                    <Trash2 className="h-4 w-4 text-destructive" />
                                                                                </Button>
                                                                            </TableCell>
                                                                        </TableRow>
                                                                    )) : (
                                                                        <TableRow>
                                                                            <TableCell className="text-center text-muted-foreground">No size options added.</TableCell>
                                                                        </TableRow>
                                                                    )}
                                                                </TableBody>
                                                            </Table>
                                                        </div>
                                                    </div>
                                            </AccordionContent>
                                        </AccordionItem>
                                    ))}
                                </Accordion>
                            </div>
                            </AccordionContent>
                        </AccordionItem>
                    ))}
                </Accordion>
            </CardContent>
        </Card>
    );
}
