
"use client";

import * as React from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Share2, Banknote, BookOpen, Loader2, Images, FileSpreadsheet, FileSignature, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getDocumentUrl, SharedDocument } from "@/data/firebase-data";
import { MainLayout } from "@/components/layout/main-layout";
import Link from 'next/link';
import { useAuth } from "@/context/auth-context";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import jsPDF from "jspdf";
import { letterheadDataUri } from "@/lib/letterhead";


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
    const [isLetterModalOpen, setIsLetterModalOpen] = React.useState(false);
    const [letterContent, setLetterContent] = React.useState("");
    const [isGenerating, setIsGenerating] = React.useState(false);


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

            await navigator.share({
                title: title,
                text: `${message}\n\nView Document: ${url}`,
                url: url,
            });

        } catch (error: any) {
            if (error.name !== 'AbortError') {
                 console.error("Failed to share document", error);
                toast({
                    title: "Error Sharing Document",
                    description: "Could not share the document. Please try again.",
                    variant: "destructive",
                });
            }
        } finally {
            setLoading(prev => ({...prev, [docType]: false}));
        }
    };
    
     const handleGenerateLetter = () => {
        if (!letterContent.trim()) {
            toast({ title: "Error", description: "The letter content cannot be empty.", variant: "destructive" });
            return;
        }
        setIsGenerating(true);
        try {
            const doc = new jsPDF({ compress: true });
            doc.addImage(letterheadDataUri, 'PNG', 0, 0, 210, 297);

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(12);

            const textLines = doc.splitTextToSize(letterContent, 180); // 210mm width - 15mm margins on each side = 180
            doc.text(textLines, 15, 70); // Start text at 15mm from left, 70mm from top

            doc.save('Custom-Letter.pdf');
            toast({ title: "Success", description: "Your letter has been generated and downloaded."});
            setIsLetterModalOpen(false);
            setLetterContent("");
        } catch (error) {
            console.error("PDF generation failed", error);
            toast({ title: "Error", description: "Could not generate PDF.", variant: "destructive"});
        } finally {
            setIsGenerating(false);
        }
    };


    return (
        <MainLayout>
             <Dialog open={isLetterModalOpen} onOpenChange={setIsLetterModalOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Generate Custom Letter</DialogTitle>
                        <DialogDescription>
                            Enter the body of your letter below. It will be generated on the company letterhead.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <Label htmlFor="letter-content" className="sr-only">Letter Content</Label>
                        <Textarea 
                            id="letter-content"
                            value={letterContent}
                            onChange={(e) => setLetterContent(e.target.value)}
                            placeholder="Type your letter content here..."
                            className="min-h-[300px]"
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsLetterModalOpen(false)}>Cancel</Button>
                        <Button onClick={handleGenerateLetter} disabled={isGenerating}>
                             {isGenerating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Generate Letter
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <div className="flex flex-col gap-8">
                <div className="flex items-start justify-between flex-wrap gap-4">
                    <PageHeader title="Share Documents" description="Easily share documents and photos with your customers via WhatsApp." />
                    <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                        <Link href="/accounts/dashboard">
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Dashboard
                        </Link>
                    </Button>
                </div>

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
                            <CardTitle>View Photos</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Button asChild className="w-full" onClick={() => setIsNavigating(true)}>
                                <Link href="/share/board-photos">
                                    <Images />
                                    <span>View Photos</span>
                                </Link>
                            </Button>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="flex flex-row items-center gap-4 space-y-0">
                             <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                                <FileSpreadsheet className="h-6 w-6" />
                            </div>
                            <CardTitle>Create Estimate</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Button asChild className="w-full" onClick={() => setIsNavigating(true)}>
                                <Link href="/share/order-estimation">
                                    <FileSpreadsheet />
                                    <span>Create Estimate</span>
                                </Link>
                            </Button>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="flex flex-row items-center gap-4 space-y-0">
                             <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                                <FileSignature className="h-6 w-6" />
                            </div>
                            <CardTitle>Generate Letter</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Button className="w-full" onClick={() => setIsLetterModalOpen(true)}>
                                <FileSignature />
                                <span>Generate Letter</span>
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </MainLayout>
    );
}
