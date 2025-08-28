
"use client";

import * as React from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, Upload, Trash2, Check, ChevronsUpDown, Share2, AlertTriangle, Images } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { useOrderFormData } from "@/hooks/use-order-form-data";
import { BoardPhoto, ProductConfig } from "@/lib/types";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { getBoardPhotos, uploadBoardPhoto, deleteBoardPhoto } from "@/data/firebase-data";
import { format } from "date-fns";

const MAX_PHOTOS = 10;
const MAX_FILE_SIZE_MB = 5;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

export default function BoardPhotosPage() {
    const { setIsNavigating } = useAuth();
    const { toast } = useToast();
    const { productConfig } = useOrderFormData();

    const [loading, setLoading] = React.useState(true);
    const [uploading, setUploading] = React.useState(false);
    const [photos, setPhotos] = React.useState<Record<string, BoardPhoto[]>>({});
    const [selectedDesign, setSelectedDesign] = React.useState<string | null>(null);
    const [filesToUpload, setFilesToUpload] = React.useState<File[]>([]);
    const [isPopoverOpen, setIsPopoverOpen] = React.useState(false);
    const [photoToDelete, setPhotoToDelete] = React.useState<BoardPhoto | null>(null);
    const [sharing, setSharing] = React.useState<string | null>(null); // Stores ID of photo being shared

    const fetchPhotos = React.useCallback(async () => {
        setLoading(true);
        try {
            const allPhotos = await getBoardPhotos();
            const groupedPhotos = allPhotos.reduce((acc, photo) => {
                const { designName } = photo;
                if (!acc[designName]) {
                    acc[designName] = [];
                }
                acc[designName].push(photo);
                return acc;
            }, {} as Record<string, BoardPhoto[]>);

            setPhotos(groupedPhotos);
        } catch (error) {
            toast({ title: "Error", description: "Failed to load photos.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    React.useEffect(() => {
        fetchPhotos();
    }, [fetchPhotos]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files) return;
        const newFiles = Array.from(e.target.files);

        if (newFiles.length > MAX_PHOTOS) {
            toast({ title: "Upload Limit Exceeded", description: `You can only upload a maximum of ${MAX_PHOTOS} files at once.`, variant: "destructive" });
            return;
        }

        const oversizedFiles = newFiles.filter(file => file.size > MAX_FILE_SIZE_BYTES);
        if (oversizedFiles.length > 0) {
            toast({ title: "File Too Large", description: `One or more files exceed the ${MAX_FILE_SIZE_MB}MB size limit.`, variant: "destructive"});
            return;
        }
        setFilesToUpload(newFiles);
    };

    const handleUpload = async () => {
        if (!selectedDesign || filesToUpload.length === 0) {
            toast({ title: "Missing Information", description: "Please select a design and choose files to upload.", variant: "destructive" });
            return;
        }

        setUploading(true);
        try {
            await Promise.all(filesToUpload.map(file => uploadBoardPhoto(selectedDesign, file)));
            toast({ title: "Upload Successful", description: `${filesToUpload.length} photo(s) uploaded.` });
            setFilesToUpload([]);
            setSelectedDesign(null);
            fetchPhotos();
        } catch (error) {
            toast({ title: "Upload Failed", description: "Could not upload photos.", variant: "destructive" });
        } finally {
            setUploading(false);
        }
    };
    
    const handleDelete = async () => {
        if (!photoToDelete) return;
        try {
            await deleteBoardPhoto(photoToDelete);
            toast({ title: "Photo Deleted", variant: "destructive" });
            fetchPhotos();
        } catch (error) {
            toast({ title: "Error", description: "Could not delete photo.", variant: "destructive" });
        } finally {
            setPhotoToDelete(null);
        }
    };
    
    const handleShare = async (photo: BoardPhoto) => {
        if (!navigator.share) {
            toast({ title: "Sharing Not Supported", variant: "destructive" });
            return;
        }
        setSharing(photo.id);
        
        const shareData = {
            title: 'Board Design Photo',
            text: `Design: ${photo.designName}`,
            url: photo.url,
        };

        try {
            // First, try to fetch the image and share it as a file
            const response = await fetch(photo.url);
            if (!response.ok) throw new Error("CORS or network issue, falling back to URL share.");

            const blob = await response.blob();
            const file = new File([blob], photo.fileName, { type: blob.type });
            
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({
                    files: [file],
                    title: shareData.title,
                    text: shareData.text,
                });
            } else {
                // If file sharing specifically is not supported, share the URL.
                await navigator.share(shareData);
            }
        } catch (error: any) {
            // If fetching the file fails (e.g., CORS), fallback to sharing the URL.
            // Don't show an error if the user cancels the share dialog
            if (error.name !== 'AbortError') {
                 console.warn("Could not share file directly, falling back to URL:", error);
                try {
                    await navigator.share(shareData);
                } catch (shareError: any) {
                    if (shareError.name !== 'AbortError') {
                        console.error("Error sharing URL:", shareError);
                        toast({ title: "Error", description: "Could not share photo.", variant: "destructive" });
                    }
                }
            }
        } finally {
            setSharing(null);
        }
    };


    return (
        <MainLayout>
             <AlertDialog open={!!photoToDelete} onOpenChange={() => setPhotoToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete this photo. This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <PageHeader
                        title="Board Photo Album"
                        description="Upload and share photos of board designs."
                    />
                    <Button asChild variant="outline" onClick={() => setIsNavigating(true)}>
                        <Link href="/share"><ArrowLeft className="mr-2 h-4 w-4" />Back</Link>
                    </Button>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>Upload New Photos</CardTitle>
                        <CardDescription>Select a design and upload corresponding images.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                         <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
                            <PopoverTrigger asChild>
                                <Button variant="outline" role="combobox" className={cn("w-full justify-between", !selectedDesign && "text-muted-foreground")}>
                                    {selectedDesign || "Select a design"}
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                <Command>
                                    <CommandInput placeholder="Search design..." />
                                    <CommandList><CommandEmpty>No design found.</CommandEmpty><CommandGroup>
                                        {productConfig?.designOptions.map(d => (
                                            <CommandItem value={d.value} key={d.id} onSelect={() => { setSelectedDesign(d.value); setIsPopoverOpen(false); }}>
                                                {d.value}<Check className={cn("ml-auto h-4 w-4", d.value === selectedDesign ? "opacity-100" : "opacity-0")} />
                                            </CommandItem>
                                        ))}
                                    </CommandGroup></CommandList>
                                </Command>
                            </PopoverContent>
                        </Popover>
                         <Input
                            type="file"
                            multiple
                            accept="image/*"
                            onChange={handleFileChange}
                            disabled={uploading}
                        />
                         <Button onClick={handleUpload} disabled={uploading || !selectedDesign || filesToUpload.length === 0}>
                            {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Upload className="mr-2 h-4 w-4"/>}
                            Upload
                         </Button>
                    </CardContent>
                </Card>

                 <div className="space-y-4">
                     {loading ? (
                         <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                     ) : Object.keys(photos).length === 0 ? (
                          <Card>
                            <CardContent className="p-8 text-center text-muted-foreground flex flex-col items-center gap-4">
                                <Images className="h-10 w-10 text-primary" />
                                <h3 className="font-semibold">No Photos Yet</h3>
                                <p className="text-sm">Start by uploading photos for a design above.</p>
                            </CardContent>
                        </Card>
                     ) : Object.entries(photos).map(([designName, photoList]) => (
                         <Card key={designName}>
                             <CardHeader><CardTitle>{designName}</CardTitle></CardHeader>
                             <CardContent className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                                 {photoList.map(photo => (
                                     <div key={photo.id} className="relative group border rounded-lg overflow-hidden">
                                        <img src={photo.url} alt={photo.designName} className="aspect-square w-full object-cover"/>
                                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-2 gap-2">
                                            <Button size="sm" className="w-full" onClick={() => handleShare(photo)} disabled={sharing === photo.id}>
                                                {sharing === photo.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Share2 className="mr-2 h-4 w-4"/>}
                                                Share
                                            </Button>
                                             <Button variant="destructive" size="sm" className="w-full" onClick={() => setPhotoToDelete(photo)}>
                                                <Trash2 className="mr-2 h-4 w-4"/>
                                                Delete
                                            </Button>
                                        </div>
                                     </div>
                                 ))}
                             </CardContent>
                         </Card>
                     ))}
                 </div>

            </div>
        </MainLayout>
    );
}
