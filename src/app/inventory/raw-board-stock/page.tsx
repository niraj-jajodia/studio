
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import { getProductConfig } from "@/data/firebase-data";
import { getRawBoardStock } from "@/data/inventory-data";
import { ProductConfig, RawBoardStockItem } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";

type DisplayStockItem = RawBoardStockItem & {
    grossQuantity: number;
    netQuantity: number;
};

export default function RawBoardStockPage() {
    const { toast } = useToast();
    const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
    const [stockData, setStockData] = React.useState<Record<string, RawBoardStockItem>>({});
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        const fetchInitialData = async () => {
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
        };
        fetchInitialData();
    }, [toast]);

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
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Raw Board Stock"
                        description="Live inventory of raw materials."
                    />
                    <Button asChild variant="outline">
                        <Link href="/inventory">
                            <ArrowLeft />
                            <span>Back to Inventory</span>
                        </Link>
                    </Button>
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
                                                <Input type="number" value={item.totalProcured || ''} className="w-24" readOnly />
                                            </TableCell>
                                            <TableCell>
                                                <Input type="number" value={item.totalOrder || ''} className="w-24" readOnly />
                                            </TableCell>
                                            <TableCell>
                                                <Input type="number" value={item.totalReady || ''} className="w-24" readOnly />
                                            </TableCell>
                                            <TableCell>
                                                <Input type="number" value={item.totalBGrade || ''} className="w-24" readOnly />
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
