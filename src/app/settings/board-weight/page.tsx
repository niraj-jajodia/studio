
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Loader2, Save, Upload, Download } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getProductConfig, updateProductConfig } from "@/data/firebase-data";
import { ProductConfig, RawBoardWeightConfig } from "@/lib/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { useRouter } from "next/navigation";

type BoardCombination = {
    key: string;
    boardType: string;
    thickness: number;
    size: string;
}

export default function BoardWeightPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [productConfig, setProductConfig] = React.useState<ProductConfig | null>(null);
  const [weightConfig, setWeightConfig] = React.useState<RawBoardWeightConfig>({});
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const importInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const fetchConfigs = async () => {
      try {
        const pConfig = await getProductConfig();
        setProductConfig(pConfig);
        setWeightConfig(pConfig.rawBoardWeightConfig || {});
      } catch (error) {
        toast({ title: "Error", description: "Could not load configurations.", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };
    fetchConfigs();
  }, [toast]);

  const boardCombinations = React.useMemo(() => {
    if (!productConfig) return [];
    const combinations: BoardCombination[] = [];
    productConfig.boardTypes.forEach(bt => {
        if (bt.thicknesses) {
            bt.thicknesses.forEach(t => {
                if (t.sizes) {
                    t.sizes.forEach(s => {
                        const thicknessString = String(t.value).replace(/\./g, '_');
                        combinations.push({
                            key: `${bt.value}-${thicknessString}-${s.value}`,
                            boardType: bt.value,
                            thickness: t.value,
                            size: s.value
                        });
                    });
                }
            });
        }
    });
    return combinations;
  }, [productConfig]);

  const handleWeightChange = (key: string, value: string) => {
    const weight = value === '' ? undefined : Number(value);
    setWeightConfig(prev => ({
        ...prev,
        [key]: weight
    }));
  }

  const handleSave = async () => {
    if (!productConfig) return;
    setSaving(true);
    try {
        const cleanedConfig = Object.entries(weightConfig).reduce((acc, [key, value]) => {
            if (value !== undefined && value !== null && !isNaN(value)) {
                acc[key] = value;
            }
            return acc;
        }, {} as RawBoardWeightConfig);
        
        const updatedConfig = { ...productConfig, rawBoardWeightConfig: cleanedConfig };

        await updateProductConfig(updatedConfig);
        toast({ title: "Success", description: "Board weights saved successfully." });
        router.push('/settings');
    } catch (error) {
        toast({ title: "Error", description: "Failed to save weights.", variant: "destructive" });
    } finally {
        setSaving(false);
    }
  };

  const handleExport = () => {
    if (boardCombinations.length === 0) {
        toast({ title: "No data to export", variant: "destructive" });
        return;
    }
    const headers = ["Board Type", "Thickness (mm)", "Size (ft)", "Weight (kgs)"];
    const rows = boardCombinations.map(combo => [
        `"${combo.boardType}"`,
        combo.thickness,
        `"${combo.size}"`,
        weightConfig[combo.key] || '0'
    ]);

    const csvContent = "data:text/csv;charset=utf-8," 
        + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "board_weights.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  
  const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        const text = e.target?.result as string;
        try {
            const lines = text.split('\n').filter(line => line.trim() !== '');
            const headers = lines[0].trim().split(',').map(h => h.replace(/"/g, ''));

            const expectedHeaders = ["Board Type", "Thickness (mm)", "Size (ft)", "Weight (kgs)"];
            if (headers.length !== expectedHeaders.length || !headers.every((h, i) => h === expectedHeaders[i])) {
                throw new Error("Invalid CSV headers. Expected: " + expectedHeaders.join(', '));
            }
            
            const newWeightConfig: RawBoardWeightConfig = {};
            const validKeys = new Set(boardCombinations.map(bc => bc.key));

            for (let i = 1; i < lines.length; i++) {
                const values = lines[i].trim().split(',');
                const [boardType, thickness, size, weight] = values.map(v => v.replace(/"/g, ''));
                
                const thicknessString = String(thickness).replace(/\./g, '_');
                const key = `${boardType}-${thicknessString}-${size}`;
                
                if (!validKeys.has(key)) {
                    throw new Error(`Invalid board combination found in CSV on row ${i + 1}: ${boardType}, ${thickness}mm, ${size}ft. Please export a fresh CSV to see the correct format.`);
                }

                newWeightConfig[key] = weight ? parseFloat(weight) : 0;
            }

            setWeightConfig(prev => ({...prev, ...newWeightConfig}));
            toast({ title: "Import Successful", description: "Weights imported from CSV. Please review and save." });

        } catch (error: any) {
            toast({ title: "Import Failed", description: error.message, variant: "destructive" });
        } finally {
            if (importInputRef.current) {
                importInputRef.current.value = "";
            }
        }
    };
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
                title="Board Weight"
                description="Configure the weight in KGS for each board combination."
            />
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
                    <span className="sr-only">Import CSV</span>
                </Button>
                <Button variant="outline" size="icon" onClick={handleExport}>
                    <Download className="h-4 w-4" />
                    <span className="sr-only">Export CSV</span>
                </Button>
                <Button onClick={handleSave} disabled={saving}>
                    {saving ? <Loader2 className="animate-spin" /> : <Save />}
                    <span>Save Changes</span>
                </Button>
            </div>
        </div>
        
        <Card>
            <CardHeader>
                <CardTitle>Weight Configuration</CardTitle>
                <CardDescription>
                    Enter the weight for each raw board. This will be used in logistics and planning.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="max-h-[60vh] overflow-y-auto border rounded-md">
                    <Table>
                        <TableHeader className="sticky top-0 bg-background z-10">
                            <TableRow>
                                <TableHead>Board Type</TableHead>
                                <TableHead>Thickness (mm)</TableHead>
                                <TableHead>Size (ft)</TableHead>
                                <TableHead className="w-[150px]">Weight (kgs)</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                           {boardCombinations.map(combo => (
                             <TableRow key={combo.key}>
                                <TableCell className="font-medium">{combo.boardType}</TableCell>
                                <TableCell>{combo.thickness}</TableCell>
                                <TableCell>{combo.size}</TableCell>
                                <TableCell>
                                    <Input
                                        type="number"
                                        placeholder="0.00"
                                        value={weightConfig[combo.key] ?? ''}
                                        onChange={(e) => handleWeightChange(combo.key, e.target.value)}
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
