
"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PlusCircle, Trash2, GripVertical } from "lucide-react";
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
    const [newBoardTypeValue, setNewBoardTypeValue] = React.useState('');
    const [newThicknessValues, setNewThicknessValues] = React.useState<Record<string, string>>({});
    const [newSizeValues, setNewSizeValues] = React.useState<Record<string, string>>({});


    const handleAddBoardType = () => {
        const value = newBoardTypeValue.trim();
        if (!value) return;
        const newId = `${Date.now()}`;
        const newBoardType: BoardType = { id: newId, value, thicknesses: [] };
        onConfigChange({ ...config, boardTypes: [...config.boardTypes, newBoardType] });
        setNewBoardTypeValue('');
    };

    const handleDeleteBoardType = (id: string) => {
        onConfigChange({ ...config, boardTypes: config.boardTypes.filter(bt => bt.id !== id) });
    };
    
    const handleUpdateBoardType = (id: string, newValue: string) => {
        const newBoardTypes = config.boardTypes.map(bt => 
            bt.id === id ? { ...bt, value: newValue } : bt
        );
        onConfigChange({ ...config, boardTypes: newBoardTypes });
    };
    
    const handleBoardTypeDragStart = (e: React.DragEvent, index: number) => {
        e.dataTransfer.setData("boardTypeIndex", String(index));
    };
    
    const handleBoardTypeDrop = (e: React.DragEvent, dropIndex: number) => {
        e.preventDefault();
        const dragIndex = Number(e.dataTransfer.getData("boardTypeIndex"));
        if (dragIndex === dropIndex) return;

        const reorderedBoardTypes = [...config.boardTypes];
        const [draggedItem] = reorderedBoardTypes.splice(dragIndex, 1);
        reorderedBoardTypes.splice(dropIndex, 0, draggedItem);
        onConfigChange({ ...config, boardTypes: reorderedBoardTypes });
    };


    const handleAddThickness = (boardTypeId: string) => {
        const value = newThicknessValues[boardTypeId]?.trim();
        if (!value || isNaN(Number(value))) return;
        const newId = `${Date.now()}`;
        const newThickness: ThicknessOption = { id: newId, value: Number(value), sizes: [] };

        const newBoardTypes = config.boardTypes.map(bt => {
            if (bt.id === boardTypeId) {
                const updatedThicknesses = bt.thicknesses ? [...bt.thicknesses, newThickness] : [newThickness];
                return { ...bt, thicknesses: updatedThicknesses.sort((a,b) => a.value - b.value) };
            }
            return bt;
        });
        onConfigChange({ ...config, boardTypes: newBoardTypes });
        setNewThicknessValues(prev => ({ ...prev, [boardTypeId]: '' }));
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

    const handleUpdateThickness = (boardTypeId: string, thicknessId: string, newValue: string) => {
        const numericValue = Number(newValue);
        if (isNaN(numericValue)) return;
        
        const newBoardTypes = config.boardTypes.map(bt => {
            if (bt.id === boardTypeId) {
                const updatedThicknesses = bt.thicknesses.map(t => 
                    t.id === thicknessId ? { ...t, value: numericValue } : t
                );
                return { ...bt, thicknesses: updatedThicknesses.sort((a,b) => a.value - b.value) };
            }
            return bt;
        });
        onConfigChange({ ...config, boardTypes: newBoardTypes });
    }
    
     const handleThicknessDrop = (e: React.DragEvent, boardTypeId: string, dropIndex: number) => {
        e.preventDefault();
        const dragIndex = Number(e.dataTransfer.getData("thicknessIndex"));
        if (dragIndex === dropIndex) return;

        const newBoardTypes = config.boardTypes.map(bt => {
            if (bt.id === boardTypeId) {
                const reorderedThicknesses = [...bt.thicknesses];
                const [draggedItem] = reorderedThicknesses.splice(dragIndex, 1);
                reorderedThicknesses.splice(dropIndex, 0, draggedItem);
                return { ...bt, thicknesses: reorderedThicknesses };
            }
            return bt;
        });
        onConfigChange({ ...config, boardTypes: newBoardTypes });
    };

    const handleAddSize = (boardTypeId: string, thicknessId: string) => {
        const key = `${boardTypeId}-${thicknessId}`;
        const value = newSizeValues[key]?.trim();
        if (!value) return;
        const newId = `${Date.now()}`;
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
        setNewSizeValues(prev => ({ ...prev, [key]: '' }));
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

    const handleUpdateSize = (boardTypeId: string, thicknessId: string, sizeId: string, newValue: string) => {
        const newBoardTypes = config.boardTypes.map(bt => {
            if (bt.id === boardTypeId) {
                const updatedThicknesses = bt.thicknesses.map(t => {
                    if (t.id === thicknessId) {
                        const updatedSizes = t.sizes.map(s => 
                            s.id === sizeId ? { ...s, value: newValue } : s
                        );
                        return { ...t, sizes: updatedSizes };
                    }
                    return t;
                });
                return { ...bt, thicknesses: updatedThicknesses };
            }
            return bt;
        });
        onConfigChange({ ...config, boardTypes: newBoardTypes });
    };
    
    const handleSizeDrop = (e: React.DragEvent, boardTypeId: string, thicknessId: string, dropIndex: number) => {
        e.preventDefault();
        const dragIndex = Number(e.dataTransfer.getData("sizeIndex"));
        if (dragIndex === dropIndex) return;

        const newBoardTypes = config.boardTypes.map(bt => {
            if (bt.id === boardTypeId) {
                const newThicknesses = bt.thicknesses.map(t => {
                    if (t.id === thicknessId) {
                        const reorderedSizes = [...t.sizes];
                        const [draggedItem] = reorderedSizes.splice(dragIndex, 1);
                        reorderedSizes.splice(dropIndex, 0, draggedItem);
                        return { ...t, sizes: reorderedSizes };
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
                <CardDescription>Manage and reorder board types and their specific thickness and size options.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-2 mb-4">
                    <div className="flex gap-2">
                        <Input
                            placeholder="New Board Type..."
                            value={newBoardTypeValue}
                            onChange={(e) => setNewBoardTypeValue(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleAddBoardType()}
                        />
                        <Button onClick={handleAddBoardType} size="icon">
                            <PlusCircle />
                        </Button>
                    </div>
                </div>

                <Accordion type="multiple" className="w-full">
                    {config.boardTypes.map((boardType, index) => (
                        <AccordionItem 
                            value={boardType.id} 
                            key={boardType.id} 
                            draggable
                            onDragStart={(e) => handleBoardTypeDragStart(e, index)}
                            onDrop={(e) => handleBoardTypeDrop(e, index)}
                            onDragOver={(e) => e.preventDefault()}
                            className="group"
                        >
                            <div className="flex items-center w-full group">
                                 <GripVertical className="h-5 w-5 mr-2 text-muted-foreground cursor-grab group-hover:text-foreground" />
                                 <AccordionTrigger className="flex-1 hover:no-underline">
                                    <Input 
                                        value={boardType.value}
                                        onChange={(e) => handleUpdateBoardType(boardType.id, e.target.value)}
                                        className="border-none focus-visible:ring-1 focus-visible:ring-ring p-0 h-auto bg-transparent text-sm font-medium"
                                    />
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
                                            value={newThicknessValues[boardType.id] || ''}
                                            onChange={(e) => setNewThicknessValues(prev => ({...prev, [boardType.id]: e.target.value}))}
                                            onKeyDown={(e) => e.key === 'Enter' && handleAddThickness(boardType.id)}
                                        />
                                        <Button onClick={() => handleAddThickness(boardType.id)} size="icon">
                                            <PlusCircle />
                                        </Button>
                                </div>
                                <Accordion type="multiple" className="w-full bg-background rounded-md px-2">
                                    {boardType.thicknesses && boardType.thicknesses.map((thickness, tIndex) => (
                                        <AccordionItem 
                                            value={thickness.id} 
                                            key={thickness.id}
                                            draggable
                                            onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData("thicknessIndex", String(tIndex)); }}
                                            onDrop={(e) => { e.stopPropagation(); handleThicknessDrop(e, boardType.id, tIndex); }}
                                            onDragOver={(e) => e.preventDefault()}
                                            className="group/thickness"
                                        >
                                            <div className="flex items-center w-full">
                                                <GripVertical className="h-5 w-5 mr-2 text-muted-foreground cursor-grab group-hover/thickness:text-foreground" />
                                                <AccordionTrigger className="flex-1 hover:no-underline">
                                                    <Input 
                                                        type="number"
                                                        value={thickness.value}
                                                        onChange={(e) => handleUpdateThickness(boardType.id, thickness.id, e.target.value)}
                                                        className="border-none focus-visible:ring-1 focus-visible:ring-ring p-0 h-auto bg-transparent text-sm font-medium"
                                                    />
                                                    <span className="ml-1 text-sm font-medium">mm</span>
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
                                                                value={newSizeValues[`${boardType.id}-${thickness.id}`] || ''}
                                                                onChange={(e) => setNewSizeValues(prev => ({...prev, [`${boardType.id}-${thickness.id}`]: e.target.value}))}
                                                                onKeyDown={(e) => e.key === 'Enter' && handleAddSize(boardType.id, thickness.id)}
                                                            />
                                                            <Button onClick={() => handleAddSize(boardType.id, thickness.id)} size="icon">
                                                                <PlusCircle />
                                                            </Button>
                                                        </div>
                                                        <div className="max-h-48 overflow-y-auto border rounded-md bg-background">
                                                            <Table>
                                                                <TableBody>
                                                                    {thickness.sizes && thickness.sizes.length > 0 ? thickness.sizes.map((s, sIndex) => (
                                                                        <TableRow 
                                                                            key={s.id}
                                                                            draggable
                                                                            onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData("sizeIndex", String(sIndex)); }}
                                                                            onDrop={(e) => { e.stopPropagation(); handleSizeDrop(e, boardType.id, thickness.id, sIndex); }}
                                                                            onDragOver={(e) => e.preventDefault()}
                                                                            className="group/size"
                                                                        >
                                                                            <TableCell className="w-8">
                                                                                <GripVertical className="h-4 w-4 text-muted-foreground cursor-grab group-hover/size:text-foreground" />
                                                                            </TableCell>
                                                                            <TableCell>
                                                                                <Input 
                                                                                    value={s.value}
                                                                                    onChange={(e) => handleUpdateSize(boardType.id, thickness.id, s.id, e.target.value)}
                                                                                    className="h-8"
                                                                                />
                                                                            </TableCell>
                                                                            <TableCell className="text-right w-12">
                                                                                <Button variant="ghost" size="icon" onClick={() => handleDeleteSize(boardType.id, thickness.id, s.id)}>
                                                                                    <Trash2 className="h-4 w-4 text-destructive" />
                                                                                </Button>
                                                                            </TableCell>
                                                                        </TableRow>
                                                                    )) : (
                                                                        <TableRow>
                                                                            <TableCell colSpan={3} className="text-center text-muted-foreground">No size options added.</TableCell>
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
