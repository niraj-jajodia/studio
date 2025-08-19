

"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Share2, Banknote, BookOpen, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getDocumentUrl, SharedDocument } from "@/data/firebase-data";
import { sendWhatsAppMessage } from "@/lib/utils";
import { MainLayout } from "@/components/layout/main-layout";

const shareableDocs: { type: SharedDocument, title: string, icon: React.ElementType, message: string }[] = [
    {
        type: 'productCatalogue',
        title: 'Product Catalogue',
        icon: BookOpen,
        message: 'Hello! Here is our latest product catalogue.'
    },
    {
        type: 'priceList',
        title: 'Price List',
        icon: FileText,
        message: 'Hello! Here is our current price list.'
    },
    {
        type: 'bankDetails',
        title: 'Bank Details',
        icon: Banknote,
        message: 'Hello! Here are our bank details for payment.'
    },
];

export default function SharePage() {
    const { toast } = useToast();
    const [loading, setLoading] = React.useState<Record<SharedDocument, boolean>>({
        productCatalogue: false,
        priceList: false,
        bankDetails: false,
    });

    const handleShare = async (docType: SharedDocument, message: string) => {
        setLoading(prev => ({...prev, [docType]: true}));
        try {
            const url = await getDocumentUrl(docType);
            if (!url) {
                toast({
                    title: "Document Not Found",
                    description: "Please upload the document in Settings first.",
                    variant: "destructive",
                });
                return;
            }

            const fullMessage = `${message}\n\nYou can view it here: ${url}`;
            sendWhatsAppMessage(null, fullMessage);

        } catch (error) {
            console.error("Failed to share document", error);
            toast({
                title: "Error",
                description: "Could not share the document. Please try again.",
                variant: "destructive",
            });
        } finally {
            setLoading(prev => ({...prev, [docType]: false}));
        }
    };

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title="Share Documents" description="Easily share documents with your customers via WhatsApp." />

                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                    {shareableDocs.map(({ type, title, icon: Icon, message }) => (
                         <Card key={type}>
                            <CardHeader className="flex flex-row items-center gap-4 space-y-0">
                                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                                    <Icon className="h-6 w-6" />
                                </div>
                                <CardTitle>{title}</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Button 
                                    className="w-full" 
                                    onClick={() => handleShare(type, message)}
                                    disabled={loading[type]}
                                >
                                    {loading[type] ? (
                                        <>
                                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                            <span>Sharing...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Share2 />
                                            <span>Share via WhatsApp</span>
                                        </>
                                    )}
                                </Button>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </div>
        </MainLayout>
    );
}
