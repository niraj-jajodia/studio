

import { db, storage } from "@/lib/firebase";
import { get, ref, remove, set, update } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL } from "firebase/storage";
import { format } from "date-fns";
import type { ProductionReportEntry, DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PackingPlanEntry } from "@/lib/types";
import { addReadyBoardStock, updateReadyBoardStockQuantity, deleteReadyBoardStock, findOrCreateGenericReadyStock, incrementReadyBoardStockQuantity } from "./inventory-data";

type ItemType = DryerPlanEntry | Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;

const reportsRef = ref(db, 'production-reports');

export type ReportInfo = {
  date: string;
  uploadedAt: string;
  url?: string;
  name?: string;
  status?: 'shutdown';
  shutdownReason?: string;
  dryer?: Record<string, ProductionReportEntry>;
  press1?: Record<string, ProductionReportEntry>;
  press2?: Record<string, ProductionReportEntry>;
  packing?: Record<string, ProductionReportEntry>;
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


// --- Machine-specific Production Report Entries ---
export async function addProductionReportEntry(
  date: string,
  machine: 'dryer' | 'press1' | 'press2' | 'packing',
  planId: string,
  entry: Omit<ProductionReportEntry, 'id'>,
  planItem: ItemType
): Promise<void> {
  const reportEntryRef = ref(db, `production-reports/${date}/${machine}/${planId}`);
  const existingReportSnap = await get(reportEntryRef);
  const existingReport: ProductionReportEntry | null = existingReportSnap.val();

  const newEntry: ProductionReportEntry = {
    id: planId, // Use plan ID as the report ID for 1-to-1 mapping
    ...entry,
  };

  // If this is for a press or packing, create or update a ready board stock item
  if ((machine === 'press1' || machine === 'press2' || machine === 'packing') && entry.producedQty > 0) {
      const pressOrPackingItem = planItem as Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;
      const orderQty = pressOrPackingItem.item.quantity;
      const producedForOrder = Math.min(entry.producedQty, orderQty);
      const excessQty = entry.producedQty - producedForOrder;

      if (existingReport && existingReport.readyBoardStockId) {
          // Report exists, update the ready stock for the order
          await updateReadyBoardStockQuantity(existingReport.readyBoardStockId, producedForOrder);
          newEntry.readyBoardStockId = existingReport.readyBoardStockId;
      } else {
          // Report is new, create new ready stock for the order
          const readyStockItem = await addReadyBoardStock({
              orderId: pressOrPackingItem.orderId,
              orderItemId: pressOrPackingItem.item.id,
              customerName: pressOrPackingItem.customerName,
              boardType: pressOrPackingItem.item.boardType,
              thickness: pressOrPackingItem.item.thickness,
              size: pressOrPackingItem.item.size,
              lamination: pressOrPackingItem.item.lamination,
              side1Design: pressOrPackingItem.item.side1Design,
              side2Design: pressOrPackingItem.item.side2Design,
              laminateFinish: pressOrPackingItem.item.laminateFinish,
              pvc: pressOrPackingItem.item.pvc,
              readyQuantity: producedForOrder,
              orderQuantity: pressOrPackingItem.item.quantity
          });
          newEntry.readyBoardStockId = readyStockItem.id;
      }
      
      // Handle excess quantity
      if(excessQty > 0) {
        const itemSpec = {
            boardType: pressOrPackingItem.item.boardType,
            thickness: pressOrPackingItem.item.thickness,
            size: pressOrPackingItem.item.size,
            lamination: pressOrPackingItem.item.lamination,
            side1Design: pressOrPackingItem.item.side1Design,
            side2Design: pressOrPackingItem.item.side2Design,
            laminateFinish: pressOrPackingItem.item.laminateFinish,
            pvc: pressOrPackingItem.item.pvc,
        };
        const genericStockId = await findOrCreateGenericReadyStock(itemSpec);
        if (!genericStockId) {
            throw new Error(`Could not find or create a generic stock item for the excess quantity of ${itemSpec.boardType}.`);
        }
        await incrementReadyBoardStockQuantity(genericStockId, excessQty);
      }
  } else if ((machine === 'press1' || machine === 'press2' || machine === 'packing') && existingReport?.readyBoardStockId) {
    // If the new quantity is 0 but there was an old report, delete the old stock item
    await deleteReadyBoardStock(existingReport.readyBoardStockId);
  }

  await set(reportEntryRef, newEntry);
}


export async function getProductionReportEntry(
  date: string,
  machine: 'dryer' | 'press1' | 'press2' | 'packing',
  planId: string
): Promise<ProductionReportEntry | null> {
  const reportEntryRef = ref(db, `production-reports/${date}/${machine}/${planId}`);
  try {
    const snapshot = await get(reportEntryRef);
    if (snapshot.exists()) {
      return snapshot.val() as ProductionReportEntry;
    }
    return null;
  } catch (error) {
    console.error(`Error fetching report entry for ${machine} on ${date}:`, error);
    return null;
  }
}

export async function getProductionReportsForMachine(
  date: string,
  machine: 'dryer' | 'press1' | 'press2' | 'packing'
): Promise<ProductionReportEntry[]> {
    const machineReportRef = ref(db, `production-reports/${date}/${machine}`);
    try {
        const snapshot = await get(machineReportRef);
        if (snapshot.exists()) {
            return Object.values(snapshot.val()) as ProductionReportEntry[];
        }
        return [];
    } catch (error) {
        console.error(`Error fetching all report entries for ${machine} on ${date}:`, error);
        return [];
    }
}


export async function deleteProductionReportEntry(
  date: string,
  machine: 'dryer' | 'press1' | 'press2' | 'packing',
  planId: string
): Promise<void> {
  const reportEntryRef = ref(db, `production-reports/${date}/${machine}/${planId}`);
  
  const reportSnapshot = await get(reportEntryRef);
  if (reportSnapshot.exists()) {
      const reportData = reportSnapshot.val() as ProductionReportEntry;
      if (reportData.readyBoardStockId) {
          // If there's a linked stock item, delete it first
          await deleteReadyBoardStock(reportData.readyBoardStockId);
      }
  }
  
  // Finally, delete the report entry itself
  return remove(reportEntryRef);
}
