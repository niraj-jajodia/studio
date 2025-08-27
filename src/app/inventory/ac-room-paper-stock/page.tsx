
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, Save, Upload, Download, Filter, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import { getProductConfig } from "@/data/firebase-data";
import { getAcRoomPaperStock, updateAcRoomPaperStock } from "@/data/inventory-data";
import { ProductConfig, AcRoomPaperStockItem } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/auth-context";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const createStockKey = (design: string, size: string) => {
    const safeDesign = design.replace(/\./g, '_').replace(/ /g, '_');
    const safeSize = size.replace(/\*/g, 'x');
    return `${safeDesign}-${safeSize}`;
}

type DisplayStockItem = AcRoomPaperStockItem & {
    netQuantity: number;
};

export default function AcRoomPaperStockPage() {
    const { toast } = useToast();
    const router = useRouter();
    const { setImportProgress, setIsNavigating } = useAuth();
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [stockData, setStockData] = React.useState<Record<string, AcRoomPaperStockItem>>({});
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
                getAcRoomPaperStock()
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

    const displayData: DisplayStockItem[] = React.useMemo(() => {
        if (!productConfig) return [];
        const allCombinations: AcRoomPaperStockItem[] = [];

        productConfig.designOptions.forEach(design => {
            productConfig.paperSizeOptions.forEach(size => {
                const key = createStockKey(design.value, size.value);
                allCombinations.push({
                    key,
                    designName: design.value,
                    size: size.value,
                });
            });
        });
        
        return allCombinations.map(combo => {
            const data = stockData[combo.key] || {};
            const quantity = data.quantity || 0;
            const blocked = data.blocked || 0;
            return {
                ...combo,
                ...data,
                quantity,
                blocked,
                netQuantity: quantity - blocked,
            };
        }).filter(item => (item.quantity && item.quantity > 0) || (item.blocked && item.blocked > 0))
          .filter(item => designFilter ? item.designName.toLowerCase().includes(designFilter.toLowerCase()) : true);

    }, [productConfig, stockData, designFilter]);
    
     const handleValueChange = (key: string, field: 'quantity' | 'blocked', value: string) => {
        const numericValue = value === '' ? 0 : Number(value);
        if (isNaN(numericValue)) return;
        
        setStockData(prev => ({
            ...prev,
            [key]: {
                ...(prev[key] || { key, designName: '', size: '' }), // Initialize if not present
                [field]: numericValue,
            }
        }));
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            const updatesToSave = Object.entries(stockData).reduce((acc, [key, data]) => {
                if (data.quantity || data.blocked) {
                    acc[key] = { 
                        quantity: data.quantity || 0,
                        blocked: data.blocked || 0,
                    };
                }
                return acc;
            }, {} as Record<string, Partial<AcRoomPaperStockItem>>);

            await updateAcRoomPaperStock(updatesToSave);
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
        const headers = ["Design Name", "Size (ft)", "Quantity (pcs)", "Blocked (pcs)"];
        
        const allCombinations = productConfig.designOptions.flatMap(design => 
            productConfig.paperSizeOptions.map(size => ({
                key: createStockKey(design.value, size.value),
                designName: design.value,
                size: size.value
            }))
        ) || [];

        const rows = allCombinations.map(item => {
            const currentData = stockData[item.key] || {};
            return {
                designName: `"${item.designName}"`,
                size: item.size,
                quantity: currentData.quantity || 0,
                blocked: currentData.blocked || 0,
            }
        }).filter(item => item.quantity > 0 || item.blocked > 0)
          .map(item => [item.designName, item.size, item.quantity, item.blocked]);


        const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "ac_room_paper_stock.csv");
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
                const expectedHeaders = ["Design Name", "Size (ft)", "Quantity (pcs)", "Blocked (pcs)"];
                if (headers.length !== expectedHeaders.length || !headers.every((h, i) => h === expectedHeaders[i])) {
                     throw new Error("Invalid CSV headers. Expected: " + expectedHeaders.join(', '));
                }

                setImportProgress({ processed: 0, total: lines.length -1 });

                const newStockData: Record<string, AcRoomPaperStockItem> = {};
                const validDesignNames = new Set(productConfig.designOptions.map(d => d.value));
                const validSizes = new Set(productConfig.paperSizeOptions.map(s => s.value));
                const uniqueKeys = new Set<string>();

                for (let i = 1; i < lines.length; i++) {
                    const values = lines[i].trim().split(',');
                    const [designName, size, quantity, blocked] = values.map(v => v.replace(/"/g, '').trim());
                    
                    if (!validDesignNames.has(designName)) {
                         throw new Error(`Invalid Design Name in CSV on row ${i+1}: "${designName}". Please ensure it exists in the product configuration.`);
                    }

                    if (!validSizes.has(size)) {
                         throw new Error(`Invalid Size in CSV on row ${i+1}: "${size}". It must be one of the configured paper sizes.`);
                    }
                    
                    const key = createStockKey(designName, size);
                     if (uniqueKeys.has(key)) {
                        throw new Error(`Duplicate entry found in CSV on row ${i + 1} for Design: "${designName}" and Size: "${size}". Each combination must be unique.`);
                    }
                    uniqueKeys.add(key);
                    
                    const numericQuantity = Number(quantity);
                    const numericBlocked = Number(blocked);
                    if (isNaN(numericQuantity)) {
                        throw new Error(`Invalid Quantity in CSV on row ${i+1}: "${quantity}". It must be a number.`)
                    }
                     if (isNaN(numericBlocked)) {
                        throw new Error(`Invalid Blocked quantity in CSV on row ${i+1}: "${blocked}". It must be a number.`)
                    }


                    newStockData[key] = {
                        key,
                        designName,
                        size: size,
                        quantity: numericQuantity,
                        blocked: numericBlocked,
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
                    title="AC-Room Paper Stock"
                    description="Live inventory of special paper stock by design and size."
                />

                <div className="flex items-center justify-between gap-2">
                    <Button asChild variant="outline" className="w-fit" onClick={() => setIsNavigating(true)}>
                        <Link href="/inventory" aria-label="Back">
                            <ArrowLeft className="mr-2" />
                            Back
                        </Link>
                    </Button>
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
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle>Stock Levels</CardTitle>
                                <CardDescription>
                                    Current quantity for each type of AC-room paper. Update via CSV import.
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
                                            <Button variant="outline" size="icon" onClick={handleToggleFilter}>
                                                <Filter />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                            <p>Toggle Filter</p>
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
                                        <TableHead>Size (ft)</TableHead>
                                        <TableHead>Quantity (pcs)</TableHead>
                                        <TableHead>Blocked (pcs)</TableHead>
                                        <TableHead>Net Qty (pcs)</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {displayData.map(item => (
                                        <TableRow key={item.key}>
                                            <TableCell className="font-medium">{item.designName}</TableCell>
                                            <TableCell>{item.size}</TableCell>
                                            <TableCell>
                                                 <Input
                                                    type="number"
                                                    placeholder="0"
                                                    value={item.quantity || ''}
                                                    onChange={(e) => handleValueChange(item.key, 'quantity', e.target.value)}
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <Input
                                                    type="number"
                                                    placeholder="0"
                                                    value={item.blocked || ''}
                                                    onChange={(e) => handleValueChange(item.key, 'blocked', e.target.value)}
                                                />
                                            </TableCell>
                                            <TableCell className="font-semibold">{item.netQuantity.toLocaleString()}</TableCell>
                                        </TableRow>
                                    ))}
                                     {displayData.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={5} className="text-center text-muted-foreground h-24">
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
