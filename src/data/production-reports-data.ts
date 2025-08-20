
import { db, storage } from "@/lib/firebase";
import { get, ref, remove, set } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL } from "firebase/storage";
import { format } from "date-fns";

const reportsRef = ref(db, 'production-reports');

export type ReportInfo = {
  date: string;
  uploadedAt: string;
  url?: string;
  name?: string;
  status?: 'shutdown';
  shutdownReason?: string;
};

/**
 * Uploads a production report for a specific date.
 * @param date The date of the report.
 * @param file The PDF file to upload.
 * @returns The download URL of the uploaded file.
 */
export async function uploadProductionReport(date: Date, file: File): Promise<string> {
    const dateString = format(date, "yyyy-MM-dd");
    const filePath = `production-reports/${dateString}/report.pdf`;
    const fileStorageRef = storageRef(storage, filePath);

    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);

    const reportInfo: ReportInfo = {
        date: dateString,
        url: downloadUrl,
        name: file.name,
        uploadedAt: new Date().toISOString(),
    };

    // This will overwrite any existing data (e.g. shutdown status) for the day
    const reportDbRef = ref(db, `production-reports/${dateString}`);
    await set(reportDbRef, reportInfo);
    
    return downloadUrl;
}

/**
 * Retrieves a map of all production reports, with the date string as the key.
 * @returns A record mapping "yyyy-MM-dd" to the report info.
 */
export async function getProductionReports(): Promise<Record<string, ReportInfo>> {
    try {
        const snapshot = await get(reportsRef);
        if (snapshot.exists()) {
            return snapshot.val();
        }
        return {};
    } catch (error) {
        console.error("Firebase read failed for production reports:", error);
        return {};
    }
}

/**
 * Sets the production status for a given day (e.g., shutdown).
 * @param date The date to update.
 * @param isShutdown True to mark as shutdown, false to mark as active (removes the record if no report).
 * @param reason Optional reason for the shutdown.
 */
export async function setProductionShutdownStatus(date: Date, isShutdown: boolean, reason?: string): Promise<void> {
    const dateString = format(date, "yyyy-MM-dd");
    const reportDbRef = ref(db, `production-reports/${dateString}`);

    const snapshot = await get(reportDbRef);
    const existingData: ReportInfo | null = snapshot.val();

    if (isShutdown) {
        if (existingData?.url) {
            throw new Error("Cannot mark as shutdown. A report has already been uploaded for this day.");
        }
        const shutdownInfo: Partial<ReportInfo> = {
            status: 'shutdown',
            date: dateString,
            uploadedAt: new Date().toISOString(),
            shutdownReason: reason || '',
        };
        await set(reportDbRef, shutdownInfo);
    } else {
        // If un-checking shutdown, and there's no report URL, just delete the entry.
        if (existingData && !existingData.url) {
            await remove(reportDbRef);
        } else if (existingData?.status === 'shutdown') {
            // If we are un-marking shutdown, but there is a report, just remove the status field.
            const { status, shutdownReason, ...rest } = existingData;
            await set(reportDbRef, rest);
        }
    }
}


/**
 * Gets the URL of a production report for a specific date.
 * @param date The date to get the report for.
 * @returns The URL string, or null if no report exists.
 */
export async function getProductionReportUrl(date: Date): Promise<string | null> {
    const dateString = format(date, "yyyy-MM-dd");
    try {
        const reportDbRef = ref(db, `production-reports/${dateString}/url`);
        const snapshot = await get(reportDbRef);
        if (snapshot.exists()) {
            return snapshot.val();
        }
        return null;
    } catch (error) {
        console.error("Firebase read failed for production report URL:", error);
        return null;
    }
}
