
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, Save, Upload, Download, Filter, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import { getProductConfig } from "@/data/firebase-data";
import { getRawBoardStock, updateRawBoardStock } from "@/data/inventory-data";
import { ProductConfig, RawBoardStockItem } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { cn } from "@/lib/utils";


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
    const [isFilterVisible, setIsFilterVisible] = React.useState(false);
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
    
    const handleSave = async () => {
        setSaving(true);
        try {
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
        const headers = ["Board Type", "Thickness (mm)", "Size (ft)", "Total Procured", "Total Order", "Total Ready", "Total B-Grade"];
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
                const expectedHeaders = ["Board Type", "Thickness (mm)", "Size (ft)", "Total Procured", "Total Order", "Total Ready", "Total B-Grade"];
                if (headers.length !== expectedHeaders.length || !headers.every((h, i) => h === expectedHeaders[i])) {
                     throw new Error("Invalid CSV headers. Expected: " + expectedHeaders.join(', '));
                }

                const newStockData: Record<string, RawBoardStockItem> = {};
                const validKeys = new Set(displayData.map(d => d.key));
                const uniqueKeys = new Set<string>();

                for (let i = 1; i < lines.length; i++) {
                    const values = lines[i].trim().split(',').map(v => v.replace(/"/g, ''));
                    const [boardType, thickness, size, totalProcured, totalOrder, totalReady, totalBGrade] = values.map(v => v.trim());
                    
                    const thicknessString = String(thickness).replace(/\./g, '_');
                    const key = `${boardType}-${thicknessString}-${size}`;

                    if (uniqueKeys.has(key)) {
                        throw new Error(`Duplicate entry found in CSV on row ${i + 1} for: ${boardType}, ${thickness}, ${size}.`);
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

    const handleToggleFilter = () => {
        setIsFilterVisible(prev => !prev);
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
                    title="Raw Board Stock"
                    description="Live inventory of raw materials."
                />

                <div className="flex items-center justify-between gap-2">
                    <Button asChild variant="outline" className="w-fit">
                        <Link href="/inventory">
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            <span>Back</span>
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
                        <Button variant="outline" size="icon" onClick={() => importInputRef.current?.click()}>
                            <Upload className="h-4 w-4" />
                            <span className="sr-only">Import</span>
                        </Button>
                        <Button variant="outline" size="icon" onClick={handleExport}>
                            <Download className="h-4 w-4" />
                            <span className="sr-only">Export</span>
                        </Button>
                         <Button onClick={handleSave} disabled={saving}>
                            {saving ? <Loader2 className="animate-spin h-4 w-4" /> : <Save className="h-4 w-4" />}
                            <span>Save Changes</span>
                        </Button>
                    </div>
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
                            <Button variant="outline" size="icon" onClick={handleToggleFilter}>
                                <Filter className="h-4 w-4" />
                                <span className="sr-only">Toggle Filter</span>
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="max-h-[60vh] overflow-y-auto border rounded-md">
                           <Accordion type="multiple" className="w-full">
                                <Table>
                                    <TableHeader className="sticky top-0 bg-background z-10">
                                        <TableRow>
                                            <TableHead className="w-[25%]">Board Type</TableHead>
                                            <TableHead className="w-[15%]">Thickness (mm)</TableHead>
                                            <TableHead className="w-[15%]">Size (ft)</TableHead>
                                            <TableHead className="w-[20%] text-right">Gross Qty</TableHead>
                                            <TableHead className="w-[20%] text-right">Net Qty</TableHead>
                                            <TableHead className="w-[5%] text-right"></TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {displayData.length > 0 ? (
                                            displayData.map(item => (
                                                <AccordionItem value={item.key} key={item.key} asChild>
                                                    <>
                                                        <TableRow className="hover:bg-muted/50 text-sm">
                                                            <TableCell className="font-medium">{item.boardType}</TableCell>
                                                            <TableCell>{item.thickness}</TableCell>
                                                            <TableCell>{item.size}</TableCell>
                                                            <TableCell className="text-right font-semibold">{item.grossQuantity}</TableCell>
                                                            <TableCell className="text-right font-semibold text-primary">{item.netQuantity}</TableCell>
                                                            <TableCell className="text-right p-1">
                                                                <AccordionTrigger className="p-2 hover:no-underline [&[data-state=open]>svg]:rotate-180">
                                                                     <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200" />
                                                                </AccordionTrigger>
                                                            </TableCell>
                                                        </TableRow>
                                                        <TableRow>
                                                            <TableCell colSpan={6} className="p-0">
                                                                <AccordionContent>
                                                                    <div className="bg-muted/30 p-2">
                                                                        <Table>
                                                                            <TableHeader>
                                                                                <TableRow>
                                                                                    <TableHead>Total Procured</TableHead>
                                                                                    <TableHead>Total Order</TableHead>
                                                                                    <TableHead>Total Ready</TableHead>
                                                                                    <TableHead>Total B-Grade</TableHead>
                                                                                </TableRow>
                                                                            </TableHeader>
                                                                            <TableBody>
                                                                                <TableRow>
                                                                                    <TableCell>{item.totalProcured || 0}</TableCell>
                                                                                    <TableCell>{item.totalOrder || 0}</TableCell>
                                                                                    <TableCell>{item.totalReady || 0}</TableCell>
                                                                                    <TableCell>{item.totalBGrade || 0}</TableCell>
                                                                                </TableRow>
                                                                            </TableBody>
                                                                        </Table>
                                                                    </div>
                                                                </AccordionContent>
                                                            </TableCell>
                                                        </TableRow>
                                                    </>
                                                </AccordionItem>
                                            ))
                                        ) : (
                                            <TableRow>
                                                <TableCell colSpan={6} className="text-center text-muted-foreground h-24">
                                                    No stock data available.
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                           </Accordion>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </MainLayout>
    );
}

