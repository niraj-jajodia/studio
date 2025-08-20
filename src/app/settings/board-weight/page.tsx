
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Loader2, Save } from "lucide-react";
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
                        const thicknessString = String(t.value).replace('.', '_');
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
        // Filter out undefined/null values before saving
        const cleanedConfig = Object.entries(weightConfig).reduce((acc, [key, value]) => {
            if (value !== undefined && value !== null) {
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
                title="Board Weight"
                description="Configure the weight in KGS for each board combination."
            />
             <Button onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : <Save />}
                <span>Save All Changes</span>
            </Button>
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
