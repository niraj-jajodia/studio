
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, PlusCircle, Save, Trash2, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getProductConfig, updateProductConfig } from "@/data/firebase-data";
import { ProductConfig, ProductVariable, BoardType, ThicknessOption } from "@/lib/types";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

type SimpleConfigKey = keyof Omit<ProductConfig, 'boardTypes' | 'sizeOptions'>;

const SIMPLE_CONFIG_LABELS: Record<SimpleConfigKey, string> = {
  laminationOptions: "Lamination Options",
  finishOptions: "Finish Options",
  pvcOptions: "PVC Options",
  designOptions: "Design Options",
};

export default function ProductSettingsPage() {
  const { toast } = useToast();
  const [config, setConfig] = React.useState<ProductConfig | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [newItemValues, setNewItemValues] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    const fetchConfig = async () => {
      try {
        const fetchedConfig = await getProductConfig();
        setConfig(fetchedConfig);
      } catch (error) {
        toast({ title: "Error", description: "Could not load product configuration.", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };
    fetchConfig();
  }, [toast]);

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    try {
        await updateProductConfig(config);
        toast({ title: "Success", description: "Product configuration saved successfully." });
    } catch (error) {
        toast({ title: "Error", description: "Failed to save configuration.", variant: "destructive" });
    } finally {
        setSaving(false);
    }
  };

  const handleAddSimpleItem = (key: SimpleConfigKey) => {
    const value = newItemValues[key]?.trim();
    if (!value || !config) return;
    const newId = value.toLowerCase().replace(/ /g, '-');
    const newItems = [...config[key], { id: newId, value }];
    setConfig({ ...config, [key]: newItems });
    setNewItemValues(prev => ({ ...prev, [key]: '' }));
  };

  const handleDeleteSimpleItem = (key: SimpleConfigKey, id: string) => {
    if (!config) return;
    const newItems = config[key].filter(item => item.id !== id);
    setConfig({ ...config, [key]: newItems });
  };
  
  const handleAddBoardType = () => {
      const value = newItemValues['newBoardType']?.trim();
      if (!value || !config) return;
      const newId = value.toLowerCase().replace(/ /g, '-');
      const newBoardType: BoardType = { id: newId, value, thicknesses: [] };
      setConfig({ ...config, boardTypes: [...config.boardTypes, newBoardType] });
      setNewItemValues(prev => ({ ...prev, newBoardType: '' }));
  };

  const handleDeleteBoardType = (id: string) => {
      if (!config) return;
      setConfig({ ...config, boardTypes: config.boardTypes.filter(bt => bt.id !== id) });
  };
  
  const handleAddThickness = (boardTypeId: string) => {
      const value = newItemValues[`newThickness-${boardTypeId}`]?.trim();
      if (!value || !config || isNaN(Number(value))) return;
      const newId = value; // Use value as id for simplicity
      const newThickness: ThicknessOption = { id: newId, value: Number(value), sizes: [] };

      const newBoardTypes = config.boardTypes.map(bt => {
          if (bt.id === boardTypeId) {
              return { ...bt, thicknesses: [...bt.thicknesses, newThickness].sort((a,b) => a.value - b.value) };
          }
          return bt;
      });
      setConfig({ ...config, boardTypes: newBoardTypes });
      setNewItemValues(prev => ({ ...prev, [`newThickness-${boardTypeId}`]: '' }));
  };
  
  const handleDeleteThickness = (boardTypeId: string, thicknessId: string) => {
      if (!config) return;
      const newBoardTypes = config.boardTypes.map(bt => {
          if (bt.id === boardTypeId) {
              return { ...bt, thicknesses: bt.thicknesses.filter(t => t.id !== thicknessId) };
          }
          return bt;
      });
      setConfig({ ...config, boardTypes: newBoardTypes });
  }

  const handleAddSize = (boardTypeId: string, thicknessId: string) => {
      const value = newItemValues[`newSize-${boardTypeId}-${thicknessId}`]?.trim();
      if (!value || !config) return;
      const newId = value.toLowerCase().replace(/ /g, '-');
      const newSize: ProductVariable = { id: newId, value };

      const newBoardTypes = config.boardTypes.map(bt => {
          if (bt.id === boardTypeId) {
              const newThicknesses = bt.thicknesses.map(t => {
                  if (t.id === thicknessId) {
                      return { ...t, sizes: [...t.sizes, newSize] };
                  }
                  return t;
              });
              return { ...bt, thicknesses: newThicknesses };
          }
          return bt;
      });
      setConfig({ ...config, boardTypes: newBoardTypes });
      setNewItemValues(prev => ({ ...prev, [`newSize-${boardTypeId}-${thicknessId}`]: '' }));
  };

  const handleDeleteSize = (boardTypeId: string, thicknessId: string, sizeId: string) => {
      if (!config) return;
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
      setConfig({ ...config, boardTypes: newBoardTypes });
  };


  if (loading) {
    return (
      <MainLayout>
        <div className="flex justify-center items-center h-full">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </MainLayout>
    );
  }

  if (!config) {
     return <MainLayout><div>Could not load configuration.</div></MainLayout>
  }
  
  const renderListEditor = (key: SimpleConfigKey) => {
    const items = config[key];
    const label = SIMPLE_CONFIG_LABELS[key];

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
                            value={newItemValues[key] || ''}
                            onChange={(e) => setNewItemValues(prev => ({...prev, [key]: e.target.value}))}
                            onKeyDown={(e) => e.key === 'Enter' && handleAddSimpleItem(key)}
                        />
                        <Button onClick={() => handleAddSimpleItem(key)} size="icon">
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
                                            <Button variant="ghost" size="icon" onClick={() => handleDeleteSimpleItem(key, item.id)}>
                                                <Trash2 className="h-4 w-4 text-destructive" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell className="text-center text-muted-foreground">No items added.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </div>
            </CardContent>
        </Card>
    )
  }

  const renderBoardTypeEditor = () => (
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
                        <AccordionTrigger>
                            <div className="flex justify-between items-center w-full pr-4">
                               <span>{boardType.value}</span>
                               <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); handleDeleteBoardType(boardType.id);}}>
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                            </div>
                        </AccordionTrigger>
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
                                   {boardType.thicknesses.map(thickness => (
                                       <AccordionItem value={thickness.id} key={thickness.id}>
                                           <AccordionTrigger>
                                               <div className="flex justify-between items-center w-full pr-4">
                                                   <span>{thickness.value}mm</span>
                                                   <Button variant="ghost" size="icon" onClick={(e) => {e.stopPropagation(); handleDeleteThickness(boardType.id, thickness.id)}}>
                                                       <Trash2 className="h-4 w-4 text-destructive" />
                                                   </Button>
                                               </div>
                                           </AccordionTrigger>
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
                                                                {thickness.sizes.length > 0 ? thickness.sizes.map(s => (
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
  )

  return (
    <MainLayout>
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
            <PageHeader
                title="Product Variables"
                description="Manage options for the order creation form."
            />
             <Button onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : <Save />}
                <span>Save All Changes</span>
            </Button>
        </div>
        
        <Accordion type="multiple" defaultValue={['boardTypes']}>
            <AccordionItem value="boardTypes">
                <AccordionTrigger>Board Types, Thicknesses & Sizes</AccordionTrigger>
                <AccordionContent>
                    {renderBoardTypeEditor()}
                </AccordionContent>
            </AccordionItem>
            {Object.keys(SIMPLE_CONFIG_LABELS).map((key) => (
                <AccordionItem value={key} key={key}>
                    <AccordionTrigger>{SIMPLE_CONFIG_LABELS[key as SimpleConfigKey]}</AccordionTrigger>
                    <AccordionContent>
                        {renderListEditor(key as SimpleConfigKey)}
                    </AccordionContent>
                </AccordionItem>
            ))}
        </Accordion>
      </div>
    </MainLayout>
  );
}
