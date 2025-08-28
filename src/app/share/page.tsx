

"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Share2, Banknote, BookOpen, Loader2, Images } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getDocumentUrl, SharedDocument } from "@/data/firebase-data";
import { MainLayout } from "@/components/layout/main-layout";
import Link from 'next/link';
import { useAuth } from "@/context/auth-context";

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
    const { setIsNavigating } = useAuth();
    const [loading, setLoading] = React.useState<Record<SharedDocument, boolean>>({
        productCatalogue: false,
        priceList: false,
        bankDetails: false,
    });

    const handleShare = async (docType: SharedDocument, title: string, message: string) => {
        if (!navigator.share) {
            toast({
                title: "Sharing Not Supported",
                description: "Your browser does not support the Web Share API.",
                variant: "destructive",
            });
            return;
        }

        setLoading(prev => ({...prev, [docType]: true}));
        try {
            const url = await getDocumentUrl(docType);
            if (!url) {
                toast({
                    title: "Document Not Found",
                    description: `Please upload the ${title.toLowerCase()} in Settings first.`,
                    variant: "destructive",
                });
                return;
            }
            
            // Use a more reliable CORS proxy to bypass browser restrictions.
            const proxyUrl = `https://cors-anywhere.herokuapp.com/${url}`;

            // Fetch the file from the URL via the proxy
            const response = await fetch(proxyUrl);
            if (!response.ok) {
                throw new Error('Failed to fetch the document.');
            }
            const blob = await response.blob();
            const file = new File([blob], `${docType}.pdf`, { type: 'application/pdf' });
            
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                 await navigator.share({
                    files: [file],
                    title: title,
                    text: message,
                });
                 toast({
                    title: "Shared Successfully!",
                    description: `The ${title.toLowerCase()} has been shared.`,
                });
            } else {
                 toast({
                    title: "Cannot Share File",
                    description: "Your browser does not support sharing files directly. Sharing a link instead.",
                });
                 // Fallback to sharing the link if files are not supported
                await navigator.share({
                    title: title,
                    text: `${message}\n\nYou can view it here: ${url}`,
                    url: url,
                });
            }

        } catch (error: any) {
            // Don't show an error if the user cancels the share dialog
            if (error.name !== 'AbortError') {
                console.error("Failed to share document", error);
                toast({
                    title: "Error Sharing Document",
                    description: "Could not share the document. This may be due to a temporary issue with the CORS proxy or network. Please try again.",
                    variant: "destructive",
                });
            }
        } finally {
            setLoading(prev => ({...prev, [docType]: false}));
        }
    };

    return (
        <MainLayout>
            <div className="flex flex-col gap-8">
                <PageHeader title="Share Documents" description="Easily share documents and photos with your customers via WhatsApp." />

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
                                    onClick={() => handleShare(type, title, message)}
                                    disabled={loading[type]}
                                >
                                    {loading[type] ? (
                                        <>
                                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                            <span>Preparing...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Share2 />
                                            <span>Share Document</span>
                                        </>
                                    )}
                                </Button>
                            </CardContent>
                        </Card>
                    ))}
                    <Card>
                        <CardHeader className="flex flex-row items-center gap-4 space-y-0">
                             <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                                <Images className="h-6 w-6" />
                            </div>
                            <CardTitle>Board Photos</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Button asChild className="w-full" onClick={() => setIsNavigating(true)}>
                                <Link href="/share/board-photos">
                                    <Share2 />
                                    <span>Share Photos</span>
                                </Link>
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </MainLayout>
    );
}
