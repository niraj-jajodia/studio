
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, Save, Upload, Download, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import { getProductConfig } from "@/data/firebase-data";
import { getChemicalStock, updateChemicalStock } from "@/data/inventory-data";
import { ProductConfig, ChemicalStockItem } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/auth-context";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export default function ChemicalStockPage() {
    const { toast } = useToast();
    const router = useRouter();
    const { setImportProgress, setIsNavigating } = useAuth();
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [stockData, setStockData] = React.useState<Record<string, ChemicalStockItem>>({});
    const [loading, setLoading] = React.useState(true);
    const [saving, setSaving] = React.useState(false);
    const importInputRef = React.useRef<HTMLInputElement>(null);

    const fetchInitialData = React.useCallback(async () => {
        setLoading(true);
        try {
            const [pConfig, sData] = await Promise.all([
                getProductConfig(),
                getChemicalStock()
            ]);
            setProductConfig(pConfig);

            const initialStock: Record<string, ChemicalStockItem> = {};
            if (pConfig?.chemicalNames) {
                pConfig.chemicalNames.forEach(chemical => {
                    const key = chemical.value.replace(/ /g, '_');
                    initialStock[key] = {
                        key,
                        chemicalName: chemical.value,
                        quantity: sData[key]?.quantity || 0,
                    };
                });
            }
            setStockData(initialStock);
        } catch (error) {
            toast({ title: "Error", description: "Could not load required data.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        fetchInitialData();
    }, [fetchInitialData]);

    const handleQuantityChange = (key: string, value: string) => {
        const numericValue = value === '' ? 0 : Number(value);
        if (isNaN(numericValue)) return;
        
        setStockData(prev => ({
            ...prev,
            [key]: {
                ...prev[key],
                quantity: numericValue,
            }
        }));
    };
    
    const handleSave = async () => {
        setSaving(true);
        try {
            const updatesToSave = Object.entries(stockData).reduce((acc, [key, data]) => {
                if (data.quantity || data.quantity === 0) {
                    acc[key] = { quantity: data.quantity };
                }
                return acc;
            }, {} as Record<string, Partial<ChemicalStockItem>>);

            await updateChemicalStock(updatesToSave);
            toast({ title: "Success", description: "Stock levels saved." });
            setIsNavigating(true);
            router.push('/inventory');
        } catch(e) {
            console.error("Failed to save stock", e);
            toast({ title: "Error", description: "Failed to save stock data.", variant: "destructive" });
        } finally {
            setSaving(false);
        }
    }
    
    const handleExport = () => {
        if (!productConfig) return;
        const headers = ["Chemical Name", "Quantity"];
        
        const rows = productConfig.chemicalNames.map(chemical => {
            const key = chemical.value.replace(/ /g, '_');
            const currentData = stockData[key] || {};
            return [
                `"${chemical.value}"`,
                currentData.quantity || 0,
            ];
        });

        const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "chemical_stock.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setImportProgress({ processed: 0, total: 1 }); // Indicate start

        const reader = new FileReader();
        reader.onload = async (e) => {
            const text = e.target?.result as string;
            try {
                if (!productConfig) throw new Error("Product configuration not loaded yet.");

                const lines = text.split('\n').filter(line => line.trim() !== '');
                 if (lines.length < 2) throw new Error("CSV file is empty or has no data rows.");

                const headers = lines[0].trim().split(',').map(h => h.replace(/"/g, ''));
                const expectedHeaders = ["Chemical Name", "Quantity"];
                if (headers.length !== expectedHeaders.length || !headers.every((h, i) => h === expectedHeaders[i])) {
                     throw new Error("Invalid CSV headers. Expected: " + expectedHeaders.join(', '));
                }
                
                setImportProgress({ processed: 0, total: lines.length - 1 });

                const newStockData: Record<string, ChemicalStockItem> = { ...stockData };
                const validChemicalNames = new Set(productConfig.chemicalNames.map(d => d.value));
                const uniqueKeys = new Set<string>();

                for (let i = 1; i < lines.length; i++) {
                    const values = lines[i].trim().split(',');
                    const [chemicalName, quantity] = values.map(v => v.replace(/"/g, '').trim());
                    
                    if (!validChemicalNames.has(chemicalName)) {
                         throw new Error(`Invalid Chemical Name in CSV on row ${i+1}: "${chemicalName}". Please ensure it exists in the product configuration.`);
                    }

                    const key = chemicalName.replace(/ /g, '_');
                     if (uniqueKeys.has(key)) {
                        throw new Error(`Duplicate entry found in CSV on row ${i + 1} for Chemical: "${chemicalName}". Each chemical must be unique.`);
                    }
                    uniqueKeys.add(key);
                    
                    const numericQuantity = Number(quantity);
                    if (isNaN(numericQuantity)) {
                        throw new Error(`Invalid Quantity in CSV on row ${i+1}: "${quantity}". It must be a number.`)
                    }

                    newStockData[key] = {
                        key,
                        chemicalName,
                        quantity: numericQuantity,
                    };
                    setImportProgress(prev => prev ? { ...prev, processed: i } : prev);
                }
                
                setStockData(newStockData);
                toast({ title: "Import Successful", description: "Stock levels loaded from CSV. Please review and save." });

            } catch (error: any) {
                toast({ title: "Import Failed", description: error.message, variant: "destructive" });
            } finally {
                 if (importInputRef.current) {
                    importInputRef.current.value = "";
                }
                setImportProgress(null);
            }
        }
        reader.readAsText(file);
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
    
    return (
        <MainLayout>
            <div className="flex flex-col gap-4">
                <PageHeader
                    title="Chemical Stock"
                    description="Live inventory of chemicals and resins."
                />

                <div className="flex items-center justify-between gap-2">
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button asChild variant="outline" size="icon" className="w-fit" onClick={() => setIsNavigating(true)}>
                                    <Link href="/inventory" aria-label="Back to Inventory">
                                        <ArrowLeft />
                                    </Link>
                                </Button>
                            </TooltipTrigger>
                             <TooltipContent>
                                <p>Back to Inventory</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                    <div className="flex gap-2">
                        <input
                            type="file"
                            ref={importInputRef}
                            className="hidden"
                            accept=".csv"
                            onChange={handleImport}
                        />
                        <TooltipProvider>
                             <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button variant="outline" size="icon" onClick={fetchInitialData} disabled={loading}>
                                        <RefreshCw />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                    <p>Refresh Data</p>
                                </TooltipContent>
                            </Tooltip>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button variant="outline" size="icon" onClick={() => importInputRef.current?.click()}>
                                        <Upload />
                                    </Button>
                                </TooltipTrigger>
                                 <TooltipContent>
                                    <p>Import</p>
                                </TooltipContent>
                            </Tooltip>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button variant="outline" size="icon" onClick={handleExport}>
                                        <Download />
                                    </Button>
                                </TooltipTrigger>
                                 <TooltipContent>
                                    <p>Export</p>
                                </TooltipContent>
                            </Tooltip>
                             <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button onClick={handleSave} disabled={saving}>
                                        {saving ? <Loader2 className="animate-spin" /> : <Save />}
                                    </Button>
                                </TooltipTrigger>
                                 <TooltipContent>
                                    <p>Save Changes</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    </div>
                </div>
                
                <Card>
                    <CardHeader>
                        <CardTitle>Stock Levels</CardTitle>
                        <CardDescription>
                            Current quantity (kg) for each chemical. Update values below or via CSV import.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="max-h-[60vh] overflow-y-auto border rounded-md">
                            <Table>
                                <TableHeader className="sticky top-0 bg-background z-10">
                                    <TableRow>
                                        <TableHead>Chemical Name</TableHead>
                                        <TableHead className="w-1/3">Quantity (kg)</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {Object.values(stockData).map(item => (
                                        <TableRow key={item.key}>
                                            <TableCell className="font-medium">{item.chemicalName}</TableCell>
                                            <TableCell>
                                                <Input
                                                    type="number"
                                                    placeholder="0"
                                                    value={item.quantity || ''}
                                                    onChange={(e) => handleQuantityChange(item.key, e.target.value)}
                                                />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
