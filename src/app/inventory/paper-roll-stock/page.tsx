

"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, Save, Upload, Download, Filter, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import { getProductConfig } from "@/data/firebase-data";
import { getPaperRollStock, updatePaperRollStock } from "@/data/inventory-data";
import { ProductConfig, PaperRollStockItem } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/auth-context";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const createStockKey = (design: string, width: number) => {
    // Firebase keys can't contain ., $, #, [, ], /, or ASCII control characters.
    const safeDesign = design.replace(/[.$#[\]/]/g, '_');
    return `${safeDesign}-${width}`;
}

type DisplayStockItem = PaperRollStockItem & {
    grossWeight: number;
    netWeight: number;
};

const standardWidths = [4, 3];

export default function PaperRollStockPage() {
    const { toast } = useToast();
    const router = useRouter();
    const { setImportProgress, setIsNavigating } = useAuth();
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [stockData, setStockData] = React.useState<Record<string, PaperRollStockItem>>({});
    const [loading, setLoading] = React.useState(true);
    const [saving, setSaving] = React.useState(false);
    const [designFilter, setDesignFilter] = React.useState("");
    const [isFilterVisible, setIsFilterVisible] = React.useState(false);
    const importInputRef = React.useRef<HTMLInputElement>(null);


    const fetchInitialData = React.useCallback(async () => {
        setLoading(true);
        try {
            const [pConfig, sData] = await Promise.all([
                getProductConfig(),
                getPaperRollStock()
            ]);
            setProductConfig(pConfig);
            setStockData(sData);
        } catch (error) {
            toast({ title: "Error", description: "Could not load required data.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        fetchInitialData();
    }, [fetchInitialData]);

    const displayData = React.useMemo((): DisplayStockItem[] => {
        if (!productConfig) return [];
        const allCombinations: PaperRollStockItem[] = [];

        productConfig.designOptions.forEach(design => {
            standardWidths.forEach(width => {
                const key = createStockKey(design.value, width);
                allCombinations.push({
                    key,
                    designName: design.value,
                    width: width,
                });
            });
        });

        return allCombinations.map(combo => {
            const data = stockData[combo.key] || {};
            const totalProcured = data.totalProcured || 0;
            const usedWeight = data.usedWeight || 0;
            const damagedWeight = data.damagedWeight || 0;
            const blockedWeight = data.blockedWeight || 0;
            const inventoryAdjustment = data.inventoryAdjustment || 0;

            const grossWeight = totalProcured - usedWeight - damagedWeight - inventoryAdjustment;
            const netWeight = grossWeight - blockedWeight;

            return {
                ...combo,
                ...data,
                totalProcured,
                grossWeight,
                netWeight,
                inventoryAdjustment,
            };
        }).filter(item => {
            const hasStockValue = item.totalProcured || item.usedWeight || item.damagedWeight || item.blockedWeight || item.inventoryAdjustment;
            if (!hasStockValue) return false;
            
            const hasFilterMatch = designFilter ? item.designName.toLowerCase().includes(designFilter.toLowerCase()) : true;
            return hasFilterMatch;
        });

    }, [productConfig, stockData, designFilter]);
    
    const handleSave = async () => {
        setSaving(true);
        try {
            const updatesToSave = Object.entries(stockData).reduce((acc, [key, data]) => {
                if (data.totalProcured || data.usedWeight || data.damagedWeight || data.blockedWeight || data.inventoryAdjustment) {
                    acc[key] = {
                        totalProcured: data.totalProcured || 0,
                        usedWeight: data.usedWeight || 0,
                        damagedWeight: data.damagedWeight || 0,
                        blockedWeight: data.blockedWeight || 0,
                        inventoryAdjustment: data.inventoryAdjustment || 0,
                    };
                }
                return acc;
            }, {} as Record<string, Partial<PaperRollStockItem>>);

            await updatePaperRollStock(updatesToSave);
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
        const headers = ["Design Name", "Width (ft)", "Total Procured (kg)", "Used Weight (kg)", "Damaged Weight (kg)", "Blocked Weight (kg)", "Inventory Adjustment (kg)"];
        
        const allCombinations = productConfig.designOptions.flatMap(design => 
            standardWidths.map(width => ({
                key: createStockKey(design.value, width),
                designName: design.value,
                width: width
            }))
        ) || [];

        const rows = allCombinations.map(item => {
            const currentData = stockData[item.key] || {};
            return [
                `"${item.designName}"`,
                item.width,
                currentData.totalProcured || 0,
                currentData.usedWeight || 0,
                currentData.damagedWeight || 0,
                currentData.blockedWeight || 0,
                currentData.inventoryAdjustment || 0,
            ]
        });

        const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "paper_roll_stock.csv");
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
                const expectedHeaders = ["Design Name", "Width (ft)", "Total Procured (kg)", "Used Weight (kg)", "Damaged Weight (kg)", "Blocked Weight (kg)", "Inventory Adjustment (kg)"];
                if (headers.length !== expectedHeaders.length || !headers.every((h, i) => h === expectedHeaders[i])) {
                     throw new Error("Invalid CSV headers. Expected: " + expectedHeaders.join(', '));
                }

                setImportProgress({ processed: 0, total: lines.length - 1 });

                const newStockData: Record<string, PaperRollStockItem> = {};
                const validDesignNames = new Set(productConfig.designOptions.map(d => d.value));
                const uniqueKeys = new Set<string>();

                for (let i = 1; i < lines.length; i++) {
                    const values = lines[i].trim().split(',').map(v => v.replace(/"/g, '').trim());
                    const [designName, width, totalProcured, usedWeight, damagedWeight, blockedWeight, inventoryAdjustment] = values;
                    
                    if (!validDesignNames.has(designName)) {
                         throw new Error(`Invalid Design Name in CSV on row ${i+1}: "${designName}". Please ensure it exists in the product configuration.`);
                    }

                    const numericWidth = Number(width);
                    if (![4, 3].includes(numericWidth)) {
                         throw new Error(`Invalid Width in CSV on row ${i+1}: "${width}". It must be either 4 or 3.`);
                    }
                    
                    const key = createStockKey(designName, numericWidth);
                     if (uniqueKeys.has(key)) {
                        throw new Error(`Duplicate entry found in CSV on row ${i + 1} for Design: "${designName}" and Width: "${width}". Each combination must be unique.`);
                    }
                    uniqueKeys.add(key);

                    newStockData[key] = {
                        key,
                        designName,
                        width: numericWidth,
                        totalProcured: Number(totalProcured) || 0,
                        usedWeight: Number(usedWeight) || 0,
                        damagedWeight: Number(damagedWeight) || 0,
                        blockedWeight: Number(blockedWeight) || 0,
                        inventoryAdjustment: Number(inventoryAdjustment) || 0,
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

    const handleToggleFilter = () => {
        const newVisibility = !isFilterVisible;
        if (!newVisibility) {
            setDesignFilter("");
        }
        setIsFilterVisible(newVisibility);
    };

    const handleAdjustmentChange = (key: string, value: string) => {
        setStockData(prev => ({
            ...prev,
            [key]: {
                ...prev[key],
                inventoryAdjustment: Number(value),
            }
        }));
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
                        title="Paper Roll Stock"
                        description="Live inventory of paper rolls by design and width."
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
                                    Current weights (kg) for each type of paper roll. Update via CSV import.
                                </CardDescription>
                            </div>
                             <div className="flex items-center gap-2">
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button variant="outline" size="icon" onClick={handleToggleFilter}>
                                                <Filter />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                            <p>Toggle Filter</p>
                                        </TooltipContent>
                                    </Tooltip>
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
                        {isFilterVisible && (
                             <Input
                                placeholder="Filter by Design Name..."
                                value={designFilter}
                                onChange={(e) => setDesignFilter(e.target.value)}
                                className="mt-2"
                            />
                        )}
                    </CardHeader>
                    <CardContent>
                        <div className="max-h-[60vh] overflow-y-auto border rounded-md">
                            <Table>
                                <TableHeader className="sticky top-0 bg-background z-10">
                                    <TableRow>
                                        <TableHead>Design Name</TableHead>
                                        <TableHead>Width (ft)</TableHead>
                                        <TableHead>Total Procured (kg)</TableHead>
                                        <TableHead>Used (kg)</TableHead>
                                        <TableHead>Damaged (kg)</TableHead>
                                        <TableHead>Blocked (kg)</TableHead>
                                        <TableHead>Inv. Adj. (kg)</TableHead>
                                        <TableHead>Gross Wt (kg)</TableHead>
                                        <TableHead>Net Wt (kg)</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {displayData.map(item => (
                                        <TableRow key={item.key}>
                                            <TableCell className="font-medium">{item.designName}</TableCell>
                                            <TableCell>{item.width}</TableCell>
                                            <TableCell>{(item.totalProcured || 0).toFixed(2)}</TableCell>
                                            <TableCell>{(item.usedWeight || 0).toFixed(2)}</TableCell>
                                            <TableCell>{(item.damagedWeight || 0).toFixed(2)}</TableCell>
                                            <TableCell>{(item.blockedWeight || 0).toFixed(2)}</TableCell>
                                            <TableCell>
                                                <Input
                                                    type="number"
                                                    value={item.inventoryAdjustment || ""}
                                                    onChange={(e) => handleAdjustmentChange(item.key, e.target.value)}
                                                    className="w-24"
                                                />
                                            </TableCell>
                                            <TableCell className="font-semibold">{item.grossWeight.toFixed(2)}</TableCell>
                                            <TableCell className="font-semibold text-primary">{item.netWeight.toFixed(2)}</TableCell>
                                        </TableRow>
                                    ))}
                                     {displayData.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={9} className="text-center text-muted-foreground h-24">
                                                 {designFilter ? 'No stock found for this filter.' : 'No stock data available.'}
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}
