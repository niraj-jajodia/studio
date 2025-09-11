

"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, Save, Upload, Download, Filter, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import { getProductConfig } from "@/data/firebase-data";
import { getRawBoardStock, updateRawBoardStock } from "@/data/inventory-data";
import { ProductConfig, RawBoardStockItem } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, ResizableHeader } from "@/components/ui/table";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/auth-context";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";


type DisplayStockItem = RawBoardStockItem & {
    grossQuantity: number;
    netQuantity: number;
};

export default function RawBoardStockPage() {
    const { toast } = useToast();
    const router = useRouter();
    const { setImportProgress, setIsNavigating } = useAuth();
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [stockData, setStockData] = React.useState<Record<string, RawBoardStockItem>>({});
    const [loading, setLoading] = React.useState(true);
    const [saving, setSaving] = React.useState(false);
    const [boardTypeFilter, setBoardTypeFilter] = React.useState("");
    const [isFilterVisible, setIsFilterVisible] = React.useState(false);
    const importInputRef = React.useRef<HTMLInputElement>(null);
     const [columnWidths, setColumnWidths] = React.useState([200, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100]);

    const onResize = (index: number) => (e: any, { size }: any) => {
        const nextWidths = [...columnWidths];
        nextWidths[index] = size.width;
        setColumnWidths(nextWidths);
    };


    const fetchInitialData = React.useCallback(async () => {
        setLoading(true);
        try {
            const [pConfig, sData] = await Promise.all([
                getProductConfig(),
                getRawBoardStock()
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
        const allCombinations: RawBoardStockItem[] = [];

        productConfig.boardTypes.forEach(bt => {
            bt.thicknesses?.forEach(t => {
                t.sizes?.forEach(s => {
                    const thicknessString = String(t.value).replace(/\./g, '_');
                    const key = `${bt.value}-${thicknessString}-${s.value}`;
                    allCombinations.push({
                        key,
                        boardType: bt.value,
                        thickness: t.value,
                        size: s.value
                    });
                });
            });
        });

        return allCombinations.map(combo => {
            const data = stockData[combo.key] || {};
            const totalProcured = data.totalProcured || 0;
            const totalOrder = data.totalOrder || 0;
            const totalReady = data.totalReady || 0;
            const totalBGrade = data.totalBGrade || 0;
            const totalDispatched = data.totalDispatched || 0;
            const inventoryAdjustment = data.inventoryAdjustment || 0;

            const grossQuantity = totalProcured - totalReady - totalBGrade - totalDispatched - inventoryAdjustment;
            const netQuantity = totalProcured - totalOrder - totalReady - totalBGrade - totalDispatched - inventoryAdjustment;

            return {
                ...combo,
                ...data,
                grossQuantity,
                netQuantity
            };
        }).filter(item => {
            const hasStockValue = item.totalProcured || item.totalOrder || item.totalReady || item.totalBGrade || item.totalDispatched || item.inventoryAdjustment;
            if (!hasStockValue) return false;
            
            if (boardTypeFilter) {
                return item.boardType.toLowerCase().includes(boardTypeFilter.toLowerCase());
            }
            return true;
        });

    }, [productConfig, stockData, boardTypeFilter]);
    
    const handleSave = async () => {
        setSaving(true);
        try {
            const updatesToSave = Object.entries(stockData).reduce((acc, [key, data]) => {
                if (data.totalProcured || data.totalOrder || data.totalReady || data.totalBGrade || data.totalDispatched || data.inventoryAdjustment) {
                    acc[key] = {
                        totalProcured: data.totalProcured || 0,
                        totalOrder: data.totalOrder || 0,
                        totalReady: data.totalReady || 0,
                        totalBGrade: data.totalBGrade || 0,
                        totalDispatched: data.totalDispatched || 0,
                        inventoryAdjustment: data.inventoryAdjustment || 0,
                    };
                }
                return acc;
            }, {} as Record<string, Partial<RawBoardStockItem>>);

            await updateRawBoardStock(updatesToSave);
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

        const allCombinations: RawBoardStockItem[] = [];
        productConfig.boardTypes.forEach(bt => {
            bt.thicknesses?.forEach(t => {
                t.sizes?.forEach(s => {
                    const thicknessString = String(t.value).replace(/\./g, '_');
                    const key = `${bt.value}-${thicknessString}-${s.value}`;
                    allCombinations.push({ key, boardType: bt.value, thickness: t.value, size: s.value });
                });
            });
        });
        
        const headers = ["Board Type", "Thickness (mm)", "Size (ft)", "Total Procured", "Total Order", "Total Ready", "Total B-Grade", "Total Dispatched", "Inventory Adjustment"];
        const rows = allCombinations.map(item => {
            const currentData = stockData[item.key] || {};
             return [
                `"${item.boardType}"`,
                item.thickness,
                `"${item.size}"`,
                currentData.totalProcured || 0,
                currentData.totalOrder || 0,
                currentData.totalReady || 0,
                currentData.totalBGrade || 0,
                currentData.totalDispatched || 0,
                currentData.inventoryAdjustment || 0,
            ];
        });

        const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "raw_board_stock.csv");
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
                const expectedHeaders = ["Board Type", "Thickness (mm)", "Size (ft)", "Total Procured", "Total Order", "Total Ready", "Total B-Grade", "Total Dispatched", "Inventory Adjustment"];
                if (headers.length !== expectedHeaders.length || !headers.every((h, i) => h === expectedHeaders[i])) {
                     throw new Error("Invalid CSV headers. Expected: " + expectedHeaders.join(', '));
                }

                setImportProgress({ processed: 0, total: lines.length - 1 });

                const newStockData: Record<string, RawBoardStockItem> = {};
                
                const validKeys = new Set<string>();
                productConfig.boardTypes.forEach(bt => {
                    bt.thicknesses?.forEach(t => {
                        t.sizes?.forEach(s => {
                             const thicknessString = String(t.value).replace(/\./g, '_');
                             validKeys.add(`${bt.value}-${thicknessString}-${s.value}`);
                        });
                    });
                });

                const uniqueKeys = new Set<string>();

                for (let i = 1; i < lines.length; i++) {
                    const values = lines[i].trim().split(',').map(v => v.replace(/"/g, ''));
                    const [boardType, thickness, size, totalProcured, totalOrder, totalReady, totalBGrade, totalDispatched, inventoryAdjustment] = values.map(v => v.trim());
                    
                    const thicknessString = String(thickness).replace(/\./g, '_');
                    const key = `${boardType}-${thicknessString}-${size}`;

                    if (uniqueKeys.has(key)) {
                        throw new Error(`Duplicate entry found in CSV on row ${i + 1}: ${boardType}, ${thickness}, ${size}.`);
                    }
                    uniqueKeys.add(key);
                    
                    if (!validKeys.has(key)) {
                        throw new Error(`Invalid board combination in CSV on row ${i+1}: ${boardType}, ${thickness}, ${size}. Please export a fresh CSV for the correct format.`);
                    }
                    
                    newStockData[key] = {
                        key,
                        boardType,
                        thickness: Number(thickness),
                        size,
                        totalProcured: Number(totalProcured),
                        totalOrder: Number(totalOrder),
                        totalReady: Number(totalReady),
                        totalBGrade: Number(totalBGrade),
                        totalDispatched: Number(totalDispatched),
                        inventoryAdjustment: Number(inventoryAdjustment),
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
            setBoardTypeFilter("");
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
                        title="Raw Board Stock"
                        description="Live inventory of raw materials. Update values via CSV import."
                    />
                     <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                        <Link href="/inventory" aria-label="Back">
                            <ArrowLeft className="mr-2"/>
                            Back
                        </Link>
                    </Button>
                </div>
                
                <Card>
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle>Stock Levels</CardTitle>
                                <CardDescription>
                                    Current quantities for each type of raw board. Update via CSV import.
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
                                placeholder="Filter by Board Type..."
                                value={boardTypeFilter}
                                onChange={(e) => setBoardTypeFilter(e.target.value)}
                                className="mt-2"
                            />
                        )}
                    </CardHeader>
                    <CardContent>
                        <div className="max-h-[60vh] overflow-y-auto border rounded-md">
                            <Table>
                                <TableHeader className="sticky top-0 bg-background z-10">
                                    <TableRow>
                                        <ResizableHeader onResize={onResize(0)} width={columnWidths[0]}>Board Type</ResizableHeader>
                                        <ResizableHeader onResize={onResize(1)} width={columnWidths[1]}>Thickness</ResizableHeader>
                                        <ResizableHeader onResize={onResize(2)} width={columnWidths[2]}>Size</ResizableHeader>
                                        <ResizableHeader onResize={onResize(3)} width={columnWidths[3]}>Procured</ResizableHeader>
                                        <ResizableHeader onResize={onResize(4)} width={columnWidths[4]}>Order</ResizableHeader>
                                        <ResizableHeader onResize={onResize(5)} width={columnWidths[5]}>Ready</ResizableHeader>
                                        <ResizableHeader onResize={onResize(6)} width={columnWidths[6]}>B-Grade</ResizableHeader>
                                        <ResizableHeader onResize={onResize(7)} width={columnWidths[7]}>Dispatched</ResizableHeader>
                                        <ResizableHeader onResize={onResize(8)} width={columnWidths[8]}>Inv. Adj.</ResizableHeader>
                                        <ResizableHeader onResize={onResize(9)} width={columnWidths[9]}>Gross Qty</ResizableHeader>
                                        <ResizableHeader onResize={onResize(10)} width={columnWidths[10]}>Net Qty</ResizableHeader>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {displayData.map(item => (
                                        <TableRow key={item.key}>
                                            <TableCell style={{ width: `${columnWidths[0]}px` }} className="font-medium">{item.boardType}</TableCell>
                                            <TableCell style={{ width: `${columnWidths[1]}px` }}>{item.thickness}mm</TableCell>
                                            <TableCell style={{ width: `${columnWidths[2]}px` }}>{item.size}ft</TableCell>
                                            <TableCell style={{ width: `${columnWidths[3]}px` }}>{item.totalProcured || 0}</TableCell>
                                            <TableCell style={{ width: `${columnWidths[4]}px` }}>{item.totalOrder || 0}</TableCell>
                                            <TableCell style={{ width: `${columnWidths[5]}px` }}>{item.totalReady || 0}</TableCell>
                                            <TableCell style={{ width: `${columnWidths[6]}px` }}>{item.totalBGrade || 0}</TableCell>
                                            <TableCell style={{ width: `${columnWidths[7]}px` }}>{item.totalDispatched || 0}</TableCell>
                                            <TableCell style={{ width: `${columnWidths[8]}px` }}>
                                                <Input
                                                    type="number"
                                                    value={item.inventoryAdjustment || ""}
                                                    onChange={(e) => handleAdjustmentChange(item.key, e.target.value)}
                                                    className="w-20"
                                                />
                                            </TableCell>
                                            <TableCell style={{ width: `${columnWidths[9]}px` }} className="font-semibold">{item.grossQuantity}</TableCell>
                                            <TableCell style={{ width: `${columnWidths[10]}px` }} className="font-semibold text-primary">{item.netQuantity}</TableCell>
                                        </TableRow>
                                    ))}
                                    {displayData.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={11} className="text-center text-muted-foreground h-24">
                                                {boardTypeFilter ? 'No stock found for this filter.' : 'No stock data available.'}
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

