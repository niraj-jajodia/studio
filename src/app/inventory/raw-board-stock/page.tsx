
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, Save, Upload, Download } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import { getProductConfig } from "@/data/firebase-data";
import { getRawBoardStock, updateRawBoardStock } from "@/data/inventory-data";
import { ProductConfig, RawBoardStockItem } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { useRouter } from "next/navigation";


type DisplayStockItem = RawBoardStockItem & {
    grossQuantity: number;
    netQuantity: number;
};

export default function RawBoardStockPage() {
    const { toast } = useToast();
    const router = useRouter();
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [stockData, setStockData] = React.useState<Record<string, RawBoardStockItem>>({});
    const [loading, setLoading] = React.useState(true);
    const [saving, setSaving] = React.useState(false);
    const importInputRef = React.useRef<HTMLInputElement>(null);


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
                    const thicknessString = String(t.value).replace('.', '_');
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

            const grossQuantity = totalProcured - totalReady - totalBGrade;
            const netQuantity = totalProcured - totalOrder - totalReady - totalBGrade;

            return {
                ...combo,
                ...data,
                grossQuantity,
                netQuantity
            };
        });

    }, [productConfig, stockData]);

    const handleStockChange = (key: string, field: keyof Omit<RawBoardStockItem, 'key'|'boardType'|'thickness'|'size'>, value: string) => {
        const numValue = value === '' ? 0 : Number(value);
        if (isNaN(numValue)) return;
    
        setStockData(prev => ({
            ...prev,
            [key]: {
                ...prev[key],
                [field]: numValue
            }
        }));
    };
    
    const handleSave = async () => {
        setSaving(true);
        try {
            // Filter out entries that don't have any data to avoid empty records in DB
            const updatesToSave = Object.entries(stockData).reduce((acc, [key, data]) => {
                if (data.totalProcured || data.totalOrder || data.totalReady || data.totalBGrade) {
                    acc[key] = {
                        totalProcured: data.totalProcured || 0,
                        totalOrder: data.totalOrder || 0,
                        totalReady: data.totalReady || 0,
                        totalBGrade: data.totalBGrade || 0
                    };
                }
                return acc;
            }, {} as Record<string, Partial<RawBoardStockItem>>);

            await updateRawBoardStock(updatesToSave);
            toast({ title: "Success", description: "Stock levels saved." });
            router.push('/inventory');
        } catch(e) {
            console.error("Failed to save stock", e);
            toast({ title: "Error", description: "Failed to save stock data.", variant: "destructive" });
        } finally {
            setSaving(false);
        }
    }
    
    const handleExport = () => {
        if (displayData.length === 0) return;
        const headers = ["Board Type", "Thickness", "Size", "Total Procured", "Total Order", "Total Ready", "Total B-Grade"];
        const rows = displayData.map(item => [
            `"${item.boardType}"`,
            item.thickness,
            `"${item.size}"`,
            item.totalProcured || 0,
            item.totalOrder || 0,
            item.totalReady || 0,
            item.totalBGrade || 0,
        ]);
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
        if (!file || !productConfig) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            const text = e.target?.result as string;
            try {
                const lines = text.split('\n').filter(line => line.trim() !== '');
                const headers = lines[0].trim().split(',').map(h => h.replace(/"/g, ''));
                const expectedHeaders = ["Board Type", "Thickness", "Size", "Total Procured", "Total Order", "Total Ready", "Total B-Grade"];
                if (headers.length !== expectedHeaders.length || !headers.every((h, i) => h === expectedHeaders[i])) {
                     throw new Error("Invalid CSV headers. Expected: " + expectedHeaders.join(', '));
                }

                const newStockData: Record<string, RawBoardStockItem> = {};
                const validKeys = new Set(displayData.map(d => d.key));

                for (let i = 1; i < lines.length; i++) {
                    const values = lines[i].trim().split(',');
                    const [boardType, thickness, size, totalProcured, totalOrder, totalReady, totalBGrade] = values.map(v => v.replace(/"/g, ''));
                    
                    const thicknessString = String(thickness).replace('.', '_');
                    const key = `${boardType}-${thicknessString}-${size}`;
                    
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
                        totalBGrade: Number(totalBGrade)
                    };
                }
                
                setStockData(newStockData);
                toast({ title: "Import Successful", description: "Stock levels loaded from CSV. Please review and save." });

            } catch (error: any) {
                toast({ title: "Import Failed", description: error.message, variant: "destructive" });
            } finally {
                 if (importInputRef.current) {
                    importInputRef.current.value = "";
                }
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
            <div className="flex flex-col gap-8">
                <div className="flex items-center justify-between flex-wrap gap-2">
                    <PageHeader
                        title="Raw Board Stock"
                        description="Live inventory of raw materials."
                    />
                    <div className="flex gap-2">
                        <input
                            type="file"
                            ref={importInputRef}
                            className="hidden"
                            accept=".csv"
                            onChange={handleImport}
                        />
                        <Button variant="outline" onClick={() => importInputRef.current?.click()}>
                            <Upload />
                            <span>Import</span>
                        </Button>
                        <Button variant="outline" onClick={handleExport}>
                            <Download />
                            <span>Export</span>
                        </Button>
                        <Button asChild variant="outline">
                            <Link href="/inventory">
                                <ArrowLeft />
                                <span>Back</span>
                            </Link>
                        </Button>
                         <Button onClick={handleSave} disabled={saving}>
                            {saving ? <Loader2 className="animate-spin" /> : <Save />}
                            <span>Save Changes</span>
                        </Button>
                    </div>
                </div>
                <Card>
                    <CardHeader>
                        <CardTitle>Stock Levels</CardTitle>
                        <CardDescription>
                            Current quantities for each type of raw board.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="max-h-[70vh] overflow-y-auto border rounded-md">
                            <Table>
                                <TableHeader className="sticky top-0 bg-background z-10">
                                    <TableRow>
                                        <TableHead>Board Type</TableHead>
                                        <TableHead>Thickness</TableHead>
                                        <TableHead>Size</TableHead>
                                        <TableHead>Total Procured</TableHead>
                                        <TableHead>Total Order</TableHead>
                                        <TableHead>Total Ready</TableHead>
                                        <TableHead>Total B-Grade</TableHead>
                                        <TableHead>Gross Qty</TableHead>
                                        <TableHead>Net Qty</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {displayData.map(item => (
                                        <TableRow key={item.key}>
                                            <TableCell className="font-medium">{item.boardType}</TableCell>
                                            <TableCell>{item.thickness}mm</TableCell>
                                            <TableCell>{item.size}ft</TableCell>
                                            <TableCell>
                                                <Input type="number" value={item.totalProcured || ''} className="w-24" onChange={(e) => handleStockChange(item.key, 'totalProcured', e.target.value)} />
                                            </TableCell>
                                            <TableCell>
                                                <Input type="number" value={item.totalOrder || ''} className="w-24" onChange={(e) => handleStockChange(item.key, 'totalOrder', e.target.value)} />
                                            </TableCell>
                                            <TableCell>
                                                <Input type="number" value={item.totalReady || ''} className="w-24" onChange={(e) => handleStockChange(item.key, 'totalReady', e.target.value)} />
                                            </TableCell>
                                            <TableCell>
                                                <Input type="number" value={item.totalBGrade || ''} className="w-24" onChange={(e) => handleStockChange(item.key, 'totalBGrade', e.target.value)} />
                                            </TableCell>
                                            <TableCell className="font-semibold">{item.grossQuantity}</TableCell>
                                            <TableCell className="font-semibold text-primary">{item.netQuantity}</TableCell>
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
