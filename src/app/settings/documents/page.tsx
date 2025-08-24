
"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Upload, FileText, CheckCircle, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { uploadSharedDocument, getDocumentUrl, SharedDocument } from "@/data/firebase-data";
import Link from "next/link";
import { MainLayout } from "@/components/layout/main-layout";
import { useAuth } from "@/context/auth-context";


const documentTypes: SharedDocument[] = ['productCatalogue', 'priceList', 'bankDetails'];
const documentLabels: Record<SharedDocument, string> = {
    productCatalogue: 'Product Catalogue',
    priceList: 'Price List',
    bankDetails: 'Bank Details'
};


export default function DocumentsSettingsPage() {
    const { toast } = useToast();
    const { setIsNavigating } = useAuth();
    const [files, setFiles] = React.useState<Record<SharedDocument, File | null>>({
        productCatalogue: null,
        priceList: null,
        bankDetails: null,
    });
    const [existingUrls, setExistingUrls] = React.useState<Record<SharedDocument, string | null>>({
        productCatalogue: null,
        priceList: null,
        bankDetails: null,
    });
    const [loading, setLoading] = React.useState<Record<SharedDocument, boolean>>({
        productCatalogue: false,
        priceList: false,
        bankDetails: false,
    });
    const [loadingUrls, setLoadingUrls] = React.useState(true);
    
    React.useEffect(() => {
        const fetchUrls = async () => {
            try {
                const urls = await Promise.all(
                    documentTypes.map(async (type) => {
                        const url = await getDocumentUrl(type);
                        return { type, url };
                    })
                );
                const urlsMap = urls.reduce((acc, { type, url }) => {
                    acc[type] = url;
                    return acc;
                }, {} as Record<SharedDocument, string | null>);
                setExistingUrls(urlsMap);
            } catch (error) {
                 console.error("Error fetching document URLs", error);
                 toast({ title: "Error", description: "Could not load existing document details."});
            } finally {
                setLoadingUrls(false);
            }
        };
        fetchUrls();
    }, [toast]);


    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, type: SharedDocument) => {
        if (e.target.files && e.target.files.length > 0) {
            setFiles(prev => ({...prev, [type]: e.target.files![0]}));
        }
    };

    const handleUpload = async (type: SharedDocument) => {
        const file = files[type];
        if (!file) {
            toast({
                title: "No File Selected",
                description: "Please select a PDF file to upload.",
                variant: "destructive"
            });
            return;
        }

        setLoading(prev => ({...prev, [type]: true}));
        try {
            const downloadUrl = await uploadSharedDocument(type, file);
            setExistingUrls(prev => ({...prev, [type]: downloadUrl }));
            setFiles(prev => ({...prev, [type]: null}));
            toast({
                title: "Upload Successful!",
                description: `${documentLabels[type]} has been updated.`
            });
        } catch (error) {
            console.error(`Failed to upload ${type}`, error);
            toast({
                title: "Upload Failed",
                description: "There was a problem uploading your file. Please try again.",
                variant: "destructive"
            });
        } finally {
            setLoading(prev => ({...prev, [type]: false}));
        }
    };
    
    if (loadingUrls) {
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
                <PageHeader title="Manage Documents" description="Upload and update shared company documents." />
                
                <div className="grid gap-6 md:grid-cols-1">
                    {documentTypes.map(type => (
                        <Card key={type}>
                            <CardHeader>
                                <CardTitle>{documentLabels[type]}</CardTitle>
                                <CardDescription>
                                    Upload a PDF for the {documentLabels[type].toLowerCase()}.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="space-y-2">
                                    <Label htmlFor={type}>
                                        <div className="flex items-center gap-2">
                                            <Upload className="h-4 w-4" />
                                            <span>Upload New PDF</span>
                                        </div>
                                    </Label>
                                    <Input
                                      id={type}
                                      type="file"
                                      accept=".pdf"
                                      onChange={(e) => handleFileChange(e, type)}
                                      className="file:text-primary"
                                      disabled={loading[type]}
                                    />
                                </div>
                                 <div className="flex items-center justify-between rounded-lg border p-3 bg-muted/30">
                                    <div className="flex items-center gap-3">
                                       {existingUrls[type] ? (
                                            <CheckCircle className="h-5 w-5 text-green-500" />
                                        ) : (
                                            <XCircle className="h-5 w-5 text-red-500" />
                                        )}
                                        <div>
                                            <p className="text-sm font-medium">
                                                {existingUrls[type] ? "Document is available" : "Document not uploaded"}
                                            </p>
                                            {existingUrls[type] && (
                                                <Link href={existingUrls[type]!} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline" onClick={() => setIsNavigating(true)}>
                                                    View current document
                                                </Link>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </CardContent>
                             <div className="p-6 pt-0 flex justify-end">
                                 <Button onClick={() => handleUpload(type)} disabled={loading[type] || !files[type]}>
                                    {loading[type] ? (
                                        <>
                                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                            <span>Uploading...</span>
                                        </>
                                    ) : "Save & Upload"}
                                </Button>
                            </div>
                        </Card>
                    ))}
                </div>
            </div>
        </MainLayout>
    );
}
