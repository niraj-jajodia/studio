

"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Loader2, Save } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getProductConfig, updateProductConfig } from "@/data/firebase-data";
import { ProductConfig } from "@/lib/types";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { BoardTypeEditor } from "@/components/settings/products/board-type-editor";
import { SimpleListEditor } from "@/components/settings/products/simple-list-editor";
import { useAuth } from "@/context/auth-context";

const SIMPLE_CONFIG_KEYS = {
  laminationOptions: "Lamination Options",
  finishOptions: "Finish Options",
  pvcOptions: "PVC Options",
  designOptions: "Design Options",
  pvcTypeOptions: "PVC Types",
  idProofOptions: "ID Proof Options",
  chemicalNames: "Chemical Names",
  orderItemStatusOptions: "Order Item Status Options",
  paperSizeOptions: "Paper Size Options (for AC-Room Stock)",
  incomeCategories: "Income Categories",
  expenseCategories: "Expense Categories",
};

export default function ProductSettingsPage() {
  const { toast } = useToast();
  const { setIsNavigating } = useAuth();
  const [config, setConfig] = React.useState<ProductConfig | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    const fetchConfig = async () => {
      try {
        const fetchedConfig = await getProductConfig();
        setConfig(fetchedConfig);
      } catch (error) {
        toast({ title: "Error", description: "Could not load product configuration.", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };
    fetchConfig();
  }, [toast]);

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    try {
        await updateProductConfig(config);
        toast({ title: "Success", description: "Product configuration saved successfully." });
    } catch (error) {
        toast({ title: "Error", description: "Failed to save configuration.", variant: "destructive" });
    } finally {
        setSaving(false);
    }
  };

  const handleConfigChange = (newConfig: ProductConfig) => {
    setConfig(newConfig);
  }

  if (loading) {
    return (
      <MainLayout>
        <div className="flex justify-center items-center h-full">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </MainLayout>
    );
  }

  if (!config) {
     return <MainLayout><div>Could not load configuration.</div></MainLayout>
  }

  return (
    <MainLayout>
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
            <PageHeader
                title="Product Variables"
                description="Manage options for the order creation form."
            />
             <Button onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : <Save />}
                <span>Save All Changes</span>
            </Button>
        </div>
        
        <Accordion type="multiple" defaultValue={['boardTypes']} className="w-full">
            <AccordionItem value="boardTypes">
                <AccordionTrigger>Board Types, Thicknesses & Sizes</AccordionTrigger>
                <AccordionContent>
                    <BoardTypeEditor config={config} onConfigChange={handleConfigChange} />
                </AccordionContent>
            </AccordionItem>
            {Object.entries(SIMPLE_CONFIG_KEYS).map(([key, label]) => (
                <AccordionItem value={key} key={key}>
                    <AccordionTrigger>{label}</AccordionTrigger>
                    <AccordionContent>
                        <SimpleListEditor 
                            configKey={key as keyof typeof SIMPLE_CONFIG_KEYS}
                            label={label}
                            config={config}
                            onConfigChange={handleConfigChange}
                        />
                    </AccordionContent>
                </AccordionItem>
            ))}
        </Accordion>
      </div>
    </MainLayout>
  );
}
