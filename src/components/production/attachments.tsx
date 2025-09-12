

"use client";

import * as React from "react";
import { format } from "date-fns";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { uploadPlanAttachment, getPlanAttachments, deletePlanAttachment } from "@/data/production-attachments-data";
import { getReportAttachments, uploadReportAttachment, deleteReportAttachment } from "@/data/production-reports-data";
import { PlanAttachment } from "@/lib/types";
import { Loader2, Upload, FileText, Image as ImageIcon, Download, Trash2, Link as LinkIcon } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Tooltip, TooltipProvider, TooltipContent, TooltipTrigger } from "../ui/tooltip";

interface AttachmentsProps {
    selectedDate: Date;
    type: 'plan' | 'report';
    isFrozen?: boolean;
}

export function Attachments({ selectedDate, type, isFrozen = false }: AttachmentsProps) {
    const { toast } = useToast();
    const [attachments, setAttachments] = React.useState<PlanAttachment[]>([]);
    const [filesToUpload, setFilesToUpload] = React.useState<File[]>([]);
    const [loading, setLoading] = React.useState(false);
    const [loadingAttachments, setLoadingAttachments] = React.useState(true);
    const [attachmentToDelete, setAttachmentToDelete] = React.useState<PlanAttachment | null>(null);
    
    const isReport = type === 'report';
    const MAX_FILES = isReport ? 1 : 5;
    const MAX_FILE_SIZE_MB = 2; // Always 2MB now
    const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
    const ACCEPTED_FILES = isReport ? ".pdf" : "image/*,.pdf";
    const DESCRIPTION_TEXT = isReport 
        ? `Max 1 file. Max ${MAX_FILE_SIZE_MB}MB. PDF only.`
        : `Max ${MAX_FILES} files. Max ${MAX_FILE_SIZE_MB}MB each. PDF and images accepted.`;

    const fetchAttachments = React.useCallback(async (date: Date) => {
        setLoadingAttachments(true);
        try {
            const fetchedAttachments = type === 'plan' 
                ? await getPlanAttachments(date)
                : await getReportAttachments(date);
            setAttachments(fetchedAttachments);
        } catch (error) {
            toast({ title: "Error", description: `Could not load ${type} attachments.`, variant: "destructive" });
        } finally {
            setLoadingAttachments(false);
        }
    }, [toast, type]);
    
    React.useEffect(() => {
        if(selectedDate) {
            fetchAttachments(selectedDate);
        }
    }, [selectedDate, fetchAttachments]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files) return;

        const newFiles = Array.from(e.target.files);
        const totalFiles = attachments.length + filesToUpload.length + newFiles.length;

        if (totalFiles > MAX_FILES) {
            toast({ title: "Upload Limit Exceeded", description: `You can only upload a maximum of ${MAX_FILES} file(s).`, variant: "destructive" });
            return;
        }

        const oversizedFiles = newFiles.filter(file => file.size > MAX_FILE_SIZE_BYTES);
        if (oversizedFiles.length > 0) {
            toast({ title: "File Too Large", description: `The following files exceed the ${MAX_FILE_SIZE_MB}MB size limit: ${oversizedFiles.map(f => f.name).join(', ')}`, variant: "destructive"});
            return;
        }

        setFilesToUpload(isReport ? newFiles.slice(0,1) : prev => [...prev, ...newFiles]);
    };

    const handleUpload = async () => {
        if (filesToUpload.length === 0) return;
        setLoading(true);

        const uploadFn = type === 'plan' ? uploadPlanAttachment : uploadReportAttachment;

        try {
            await Promise.all(filesToUpload.map(file => uploadFn(selectedDate, file)));
            toast({ title: "Success", description: `${filesToUpload.length} file(s) uploaded successfully.` });
            setFilesToUpload([]);
            fetchAttachments(selectedDate); // Refresh attachments list
        } catch (error) {
            toast({ title: "Upload Failed", description: "There was a problem uploading your files.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!attachmentToDelete) return;
        setLoading(true);

        const deleteFn = type === 'plan' ? deletePlanAttachment : deleteReportAttachment;

        try {
            await deleteFn(selectedDate, attachmentToDelete);
            toast({ title: "Attachment Deleted", description: `"${attachmentToDelete.name}" has been deleted.` });
            fetchAttachments(selectedDate);
        } catch (error) {
            toast({ title: "Error", description: "Failed to delete attachment.", variant: "destructive" });
        } finally {
            setAttachmentToDelete(null);
            setLoading(false);
        }
    };


    const renderFileIcon = (fileType: string) => {
        if (fileType.startsWith('image/')) return <ImageIcon className="h-5 w-5 text-primary" />;
        if (fileType === 'application/pdf') return <FileText className="h-5 w-5 text-destructive" />;
        return <LinkIcon className="h-5 w-5 text-muted-foreground" />;
    };

    return (
        <TooltipProvider>
            <AlertDialog open={!!attachmentToDelete} onOpenChange={(open) => !open && setAttachmentToDelete(null)}>
                <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                    <AlertDialogDescription>
                    This action cannot be undone. This will permanently delete the file <span className="font-semibold">{attachmentToDelete?.name}</span>.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
                </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <Card>
                <CardHeader>
                    <CardTitle>Attachments</CardTitle>
                    <CardDescription>Upload relevant documents or images for this day's {type}.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {!isFrozen && (
                        <>
                            <div className="grid w-full items-center gap-1.5">
                                <Label htmlFor={`attachments-upload-${type}`}>Upload Files</Label>
                                <Input 
                                    id={`attachments-upload-${type}`}
                                    type="file" 
                                    multiple={!isReport}
                                    accept={ACCEPTED_FILES}
                                    onChange={handleFileChange}
                                    disabled={loading || isFrozen || attachments.length >= MAX_FILES}
                                />
                                <p className="text-xs text-muted-foreground">
                                    {DESCRIPTION_TEXT}
                                </p>
                            </div>

                            {filesToUpload.length > 0 && (
                                <div className="space-y-2">
                                     <h4 className="text-sm font-medium">Files to upload:</h4>
                                     <ul className="list-disc list-inside text-sm text-muted-foreground">
                                        {filesToUpload.map((file, i) => <li key={i}>{file.name}</li>)}
                                     </ul>
                                     <Button onClick={handleUpload} disabled={loading || isFrozen}>
                                        {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                                        Upload {filesToUpload.length} file(s)
                                    </Button>
                                </div>
                            )}
                        </>
                    )}
                    
                    <div className="space-y-2">
                        <h4 className="text-sm font-medium">Uploaded Files:</h4>
                         {loadingAttachments ? (
                            <div className="flex items-center justify-center p-4"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
                        ) : attachments.length > 0 ? (
                            <div className="space-y-2">
                                {attachments.map(attachment => (
                                    <div key={attachment.id} className="flex items-center justify-between rounded-md border p-2 bg-muted/30">
                                        <div className="flex items-center gap-3 flex-1 truncate">
                                            {renderFileIcon(attachment.type)}
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <span className="text-sm font-medium truncate">{attachment.name}</span>
                                                </TooltipTrigger>
                                                <TooltipContent>
                                                    <p>{attachment.name}</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </div>
                                        <div className="flex gap-1">
                                             <Button asChild variant="ghost" size="icon">
                                                <a href={attachment.url} target="_blank" rel="noopener noreferrer">
                                                    <Download className="h-4 w-4" />
                                                </a>
                                             </Button>
                                             {!isFrozen && (
                                             <Button variant="ghost" size="icon" onClick={() => setAttachmentToDelete(attachment)} disabled={loading}>
                                                <Trash2 className="h-4 w-4 text-destructive" />
                                             </Button>
                                             )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-sm text-center text-muted-foreground py-4">No attachments found.</p>
                        )}
                    </div>
                </CardContent>
            </Card>
        </TooltipProvider>
    );
}
