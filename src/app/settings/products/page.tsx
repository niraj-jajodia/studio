
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, PlusCircle, Save, Trash2, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getProductConfig, updateProductConfig } from "@/data/firebase-data";
import { ProductConfig, ProductVariable } from "@/lib/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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

type ConfigKey = keyof ProductConfig;

const CONFIG_LABELS: Record<ConfigKey, string> = {
  boardTypes: "Board Types",
  thicknessOptions: "Thickness Options",
  sizeOptions: "Size Options",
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
  const [newItemValues, setNewItemValues] = React.useState<Record<ConfigKey, string>>({
    boardTypes: "",
    thicknessOptions: "",
    sizeOptions: "",
    laminationOptions: "",
    finishOptions: "",
    pvcOptions: "",
    designOptions: "",
  });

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

  const handleAddItem = (key: ConfigKey) => {
    const value = newItemValues[key].trim();
    if (!value) return;

    setConfig(prevConfig => {
      if (!prevConfig) return null;
      const newId = value.toLowerCase().replace(/ /g, '-');
      const newItems = [...prevConfig[key], { id: newId, value }];
      return { ...prevConfig, [key]: newItems };
    });
    setNewItemValues(prev => ({...prev, [key]: ''}));
  };

  const handleDeleteItem = (key: ConfigKey, id: string) => {
    setConfig(prevConfig => {
        if (!prevConfig) return null;
        const newItems = prevConfig[key].filter(item => item.id !== id);
        return { ...prevConfig, [key]: newItems };
    });
  };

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
  
  const renderListEditor = (key: ConfigKey) => {
    const items = config[key];
    const label = CONFIG_LABELS[key];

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
                            value={newItemValues[key]}
                            onChange={(e) => setNewItemValues(prev => ({...prev, [key]: e.target.value}))}
                            onKeyDown={(e) => e.key === 'Enter' && handleAddItem(key)}
                        />
                        <Button onClick={() => handleAddItem(key)} size="icon">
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
                                            <Button variant="ghost" size="icon" onClick={() => handleDeleteItem(key, item.id)}>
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
            {Object.keys(CONFIG_LABELS).map((key) => (
                <AccordionItem value={key} key={key}>
                    <AccordionTrigger>{CONFIG_LABELS[key as ConfigKey]}</AccordionTrigger>
                    <AccordionContent>
                        {renderListEditor(key as ConfigKey)}
                    </AccordionContent>
                </AccordionItem>
            ))}
        </Accordion>
      </div>
    </MainLayout>
  );
}

