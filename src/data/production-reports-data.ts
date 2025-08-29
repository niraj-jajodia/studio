

import { db, storage } from "@/lib/firebase";
import { get, ref, remove, set, update, increment } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL } from "firebase/storage";
import { format } from "date-fns";
import type { ProductionReportEntry, DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PackingPlanEntry, ReadyBoardStockItem } from "@/lib/types";
import { addReadyBoardStock, updateReadyBoardStockQuantity, deleteReadyBoardStock, findOrCreateGenericReadyStock, incrementReadyBoardStockQuantity } from "./inventory-data";
import { getPaperRollStock } from "./inventory-data";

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

  const newEntryData: ProductionReportEntry = {
    id: planId,
    ...entry,
  };

  const updates: Record<string, any> = {};

  // Handle inventory adjustments for Press/Packing
  if ((machine === 'press1' || machine === 'press2' || machine === 'packing') && entry.producedQty !== undefined) {
      const pressOrPackingItem = planItem as Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;
      const orderQty = pressOrPackingItem.item.quantity;
      const newProducedQty = entry.producedQty || 0;
      const newBGradeQty = entry.bGradeQty || 0;
      const oldBGradeQty = existingReport?.bGradeQty || 0;

      // 1. Adjust B-Grade Raw Board Stock
      const bGradeDifference = newBGradeQty - oldBGradeQty;
      if (bGradeDifference !== 0) {
        const rawBoardKey = `${pressOrPackingItem.item.boardType}-${String(pressOrPackingItem.item.thickness).replace(/\./g, '_')}-${pressOrPackingItem.item.size}`;
        updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(bGradeDifference);
      }
      
      // 2. Revert previous excess stock if it exists
      if (existingReport?.excessQuantity && existingReport.excessQuantity > 0 && existingReport.excessStockId) {
          const revertAmount = -existingReport.excessQuantity;
          updates[`inventory/readyBoardStock/${existingReport.excessStockId}/readyQuantity`] = increment(revertAmount);
      }
      
      // 3. Determine quantities for order-specific stock and excess stock
      const producedForOrder = Math.min(newProducedQty, orderQty);
      const excessQuantity = Math.max(0, newProducedQty - orderQty);
      
      newEntryData.excessQuantity = excessQuantity;
      delete newEntryData.excessStockId; // Clear old one if it exists

      // 4. Update or create the order-specific ready board stock item
      if (existingReport && existingReport.readyBoardStockId) {
          updates[`inventory/readyBoardStock/${existingReport.readyBoardStockId}/readyQuantity`] = producedForOrder;
          newEntryData.readyBoardStockId = existingReport.readyBoardStockId;
      } else if (producedForOrder > 0) {
          const newStockItem = await addReadyBoardStock({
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
          newEntryData.readyBoardStockId = newStockItem.id;
      }
      
      // 5. Handle excess quantity by adding to generic stock
      if (excessQuantity > 0) {
        const itemSpec = {
            boardType: pressOrPackingItem.item.boardType,
            thickness: pressOrPackingItem.item.thickness,
            size: pressOrPackingItem.item.size,
            lamination: pressOrPackingItem.item.lamination,
            side1Design: pressOrPackingItem.item.side1Design,
            side2Design: pressOrPackingItem.item.side2Design,
            laminateFinish: pressOrPackingItem.item.laminateFinish,
            pvc: "No PVC", // Generic stock is always without PVC
        };
        const genericStockId = await findOrCreateGenericReadyStock(itemSpec);
        updates[`inventory/readyBoardStock/${genericStockId}/readyQuantity`] = increment(excessQuantity);
        newEntryData.excessStockId = genericStockId;
      }
  }

  // 6. Finally, set the new production report entry
  updates[`production-reports/${date}/${machine}/${planId}`] = newEntryData;
  
  if (Object.keys(updates).length > 0) {
      await update(ref(db), updates);
  }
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
      
      const updates: Record<string, any> = {};

      // Revert B-Grade from raw board stock
      if (reportData.bGradeQty && reportData.bGradeQty > 0) {
        const pressOrPackingItem = reportData.planItem as Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;
        if(pressOrPackingItem?.item) {
          const rawBoardKey = `${pressOrPackingItem.item.boardType}-${String(pressOrPackingItem.item.thickness).replace(/\./g, '_')}-${pressOrPackingItem.item.size}`;
          updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(-reportData.bGradeQty);
        }
      }

      // Revert order-specific ready stock by deleting the record
      if (reportData.readyBoardStockId) {
          updates[`inventory/readyBoardStock/${reportData.readyBoardStockId}`] = null;
      }
      
      // Revert excess stock if it exists
      if (reportData.excessQuantity && reportData.excessQuantity > 0 && reportData.excessStockId) {
          updates[`inventory/readyBoardStock/${reportData.excessStockId}/readyQuantity`] = increment(-reportData.excessQuantity);
      }
      
      // Finally, delete the report entry itself
      updates[`production-reports/${date}/${machine}/${planId}`] = null;
      
      if (Object.keys(updates).length > 0) {
          await update(ref(db), updates);
      }
  }
}
