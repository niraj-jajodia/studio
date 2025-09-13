

"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, Save, Upload, Download, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import { getProductConfig } from "@/data/firebase-data";
import { getPvcStock, updatePvcStock } from "@/data/inventory-data";
import { ProductConfig, PvcStockItem } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/auth-context";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const standardWidths = [4, 3];

const getStockKeyForPvcItem = (item: { pvcType: string; width: number; }) => {
    return `${item.pvcType.replace(/[.$#[\]/]/g, '_')}-${item.width}`;
};

export default function PvcStockPage() {
    const { toast } = useToast();
    const router = useRouter();
    const { setImportProgress, setIsNavigating } = useAuth();
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [stockData, setStockData] = React.useState<Record<string, PvcStockItem>>({});
    const [loading, setLoading] = React.useState(true);
    const [saving, setSaving] = React.useState(false);
    const importInputRef = React.useRef<HTMLInputElement>(null);

    const fetchInitialData = React.useCallback(async () => {
        setLoading(true);
        try {
            const [pConfig, sData] = await Promise.all([
                getProductConfig(),
                getPvcStock()
            ]);
            setProductConfig(pConfig);

            const initialStock: Record<string, PvcStockItem> = {};
            if (pConfig?.pvcTypeOptions) {
                pConfig.pvcTypeOptions.forEach(pvcType => {
                    standardWidths.forEach(width => {
                        const key = getStockKeyForPvcItem({ pvcType: pvcType.value, width });
                        initialStock[key] = {
                            key,
                            pvcType: pvcType.value,
                            width,
                            quantity: sData[key]?.quantity || 0,
                        };
                    })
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
    
    const handleExport = () => {
        if (!productConfig) return;
        const headers = ["PVC Type", "Width (ft)", "Quantity"];
        
        const rows = productConfig.pvcTypeOptions.flatMap(pvcType => 
            standardWidths.map(width => {
                const key = getStockKeyForPvcItem({ pvcType: pvcType.value, width });
                const currentData = stockData[key] || {};
                return [
                    `"${pvcType.value}"`,
                    width,
                    currentData.quantity || 0,
                ];
            })
        );

        const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "pvc_stock.csv");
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

                const headers = lines[0].trim().split(',').map(h => h.replace(/"/g, '').trim());
                const expectedHeaders = ["PVC Type", "Width (ft)", "Quantity"];
                if (headers.length !== expectedHeaders.length || !headers.every((h, i) => h === expectedHeaders[i])) {
                     throw new Error("Invalid CSV headers. Expected: " + expectedHeaders.join(', '));
                }

                setImportProgress({ processed: 0, total: lines.length - 1 });

                const newStockData: Record<string, PvcStockItem> = { ...stockData };
                const validPvcTypes = new Set(productConfig.pvcTypeOptions.map(p => p.value));
                const uniqueKeys = new Set<string>();

                for (let i = 1; i < lines.length; i++) {
                    const values = lines[i].trim().split(',');
                    const [pvcType, width, quantity] = values.map(v => v.replace(/"/g, '').trim());
                    
                    if (!validPvcTypes.has(pvcType)) {
                         throw new Error(`Invalid PVC Type in CSV on row ${i+1}: "${pvcType}". Please ensure it exists in the product configuration.`);
                    }

                    const numericWidth = Number(width);
                    if (!standardWidths.includes(numericWidth)) {
                        throw new Error(`Invalid Width in CSV on row ${i+1}: "${width}". It must be one of ${standardWidths.join(', ')}.`);
                    }
                    
                    const key = getStockKeyForPvcItem({ pvcType, width: numericWidth });
                    if (uniqueKeys.has(key)) {
                        throw new Error(`Duplicate entry found in CSV on row ${i + 1} for PVC Type: "${pvcType}" and Width: ${numericWidth}. Each combination must be unique.`);
                    }
                    uniqueKeys.add(key);
                    
                    const numericQuantity = Number(quantity);
                    if (isNaN(numericQuantity)) {
                        throw new Error(`Invalid Quantity in CSV on row ${i+1}: "${quantity}". It must be a number.`)
                    }

                    newStockData[key] = {
                        key,
                        pvcType,
                        width: numericWidth,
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
    
     const handleSave = async () => {
        setSaving(true);
        try {
            const updatesToSave = Object.entries(stockData).reduce((acc, [key, data]) => {
                if (data.quantity) {
                    acc[key] = { 
                        quantity: data.quantity || 0,
                    };
                }
                return acc;
            }, {} as Record<string, Partial<PvcStockItem>>);

            await updatePvcStock(updatesToSave);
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

    if (loading) {
        return (
            <MainLayout>
                <div className="flex justify-center items-center h-full">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            </MainLayout>
        );
    }
    
    return (
        <MainLayout>
            <input
                type="file"
                ref={importInputRef}
                className="hidden"
                accept=".csv"
                onChange={handleImport}
            />
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="PVC Stock"
                        description="Live inventory of PVC materials."
                    />
                    <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                        <Link href="/inventory" aria-label="Back to Inventory">
                            <ArrowLeft className="mr-2" />
                            Back to Inventory
                        </Link>
                    </Button>
                </div>
                
                <Card>
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle>Stock Levels</CardTitle>
                                <CardDescription>
                                    Current quantity for each PVC type and width. Update via CSV import.
                                </CardDescription>
                            </div>
                            <div className="flex items-center gap-2">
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
                                            <p>Import CSV</p>
                                        </TooltipContent>
                                    </Tooltip>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button variant="outline" size="icon" onClick={handleExport}>
                                                <Download />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                            <p>Export CSV</p>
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
                    </CardHeader>
                    <CardContent>
                        <div className="max-h-[60vh] overflow-y-auto border rounded-md">
                            <Table>
                                <TableHeader className="sticky top-0 bg-background z-10">
                                    <TableRow>
                                        <TableHead>PVC Type</TableHead>
                                        <TableHead>Width (ft)</TableHead>
                                        <TableHead className="w-1/3">Quantity</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {Object.values(stockData).map(item => (
                                        <TableRow key={item.key}>
                                            <TableCell className="font-medium">{item.pvcType}</TableCell>
                                            <TableCell>{item.width}</TableCell>
                                            <TableCell>
                                                <Input
                                                    type="number"
                                                    placeholder="0"
                                                    value={item.quantity || ''}
                                                    readOnly
                                                    className="border-none focus-visible:ring-0 focus-visible:ring-offset-0 bg-transparent"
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
