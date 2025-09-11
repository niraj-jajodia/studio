

import { db, storage } from "@/lib/firebase";
import { PlanAttachment } from "@/lib/types";
import { get, ref, remove, set, push } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";
import { format } from "date-fns";

const getAttachmentsRefForDate = (date: string) => ref(db, `productionPlan/${date}/attachments`);

export async function uploadPlanAttachment(date: Date, file: File): Promise<PlanAttachment> {
    const dateString = format(date, "yyyy-MM-dd");
    const newAttachmentRef = push(getAttachmentsRefForDate(dateString));
    const newId = newAttachmentRef.key;
    if (!newId) throw new Error("Failed to generate new attachment ID.");

    const filePath = `production-plan-attachments/${dateString}/${newId}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);

    const attachment: PlanAttachment = {
        id: newId,
        name: file.name,
        url: downloadUrl,
        type: file.type,
        uploadedAt: new Date().toISOString(),
    };

    await set(newAttachmentRef, attachment);
    return attachment;
}

export async function getPlanAttachments(date: Date): Promise<PlanAttachment[]> {
    const dateString = format(date, "yyyy-MM-dd");
    const attachmentsRef = getAttachmentsRefForDate(dateString);
    try {
        const snapshot = await get(attachmentsRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const attachments = Object.values(data) as PlanAttachment[];
            return attachments.sort((a,b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
        }
        return [];
    } catch (error) {
        console.error(`Firebase read failed for attachments on ${dateString}:`, error);
        return [];
    }
}

export async function deletePlanAttachment(date: Date, attachment: PlanAttachment): Promise<void> {
    const dateString = format(date, "yyyy-MM-dd");
    const fileDbRef = ref(db, `productionPlan/${dateString}/attachments/${attachment.id}`);
    
    // Delete from Storage first
    try {
        const fileStorageRef = storageRef(storage, attachment.url);
        await deleteObject(fileStorageRef);
    } catch (error: any) {
        // If file doesn't exist in storage, we can still delete the DB record.
        if (error.code !== 'storage/object-not-found') {
            console.error("Failed to delete attachment from Storage:", error);
            throw error;
        }
    }

    // Then delete from Database
    await remove(fileDbRef);
}
