

import { db, storage } from "@/lib/firebase";
import { get, ref, remove, set, update, increment, query, orderByChild, equalTo } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL } from "firebase/storage";
import { format } from "date-fns";
import type { ProductionReportEntry, DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PackingPlanEntry, ReadyBoardStockItem, Order } from "@/lib/types";
import { addReadyBoardStock, updateReadyBoardStockQuantity, deleteReadyBoardStock, findOrCreateGenericReadyStock, incrementReadyBoardStockQuantity } from "./inventory-data";
import { getPaperRollStock } from "./inventory-data";
import { getDryerPlanEntry, getPress1PlanEntry, getPress2PlanEntry, getPackingPlanEntry } from "./production-plan-data";
import { getOrderByIdFirebase, updateOrderFirebase } from "./firebase-data";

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

  const reportEntryData: ProductionReportEntry = {
    id: planItem.id,
    ...entry,
    planId: planItem.id
  };

  const updates: Record<string, any> = {};
  
  if (machine === 'dryer') {
    const dryerItem = planItem as DryerPlanEntry;
    const numericProduced = Number(entry.producedQty) || 0;
    const numericPaperUsed = Number(entry.paperUsed) || 0;
    const numericPaperWastage = Number(entry.paperWastage) || 0;

    if (numericProduced <= 0 || numericPaperUsed <= 0) {
        throw new Error("Produced Quantity and Paper Used must be greater than zero.");
    }
    
    const oldProducedQty = existingReport?.producedQty || 0;
    const producedQtyDiff = numericProduced - oldProducedQty;
    
    // Add the produced quantity to the AC Room paper stock
    if (producedQtyDiff !== 0) {
        const safeDesign = dryerItem.design.replace(/[.$#\[\]\/]/g, '_');
        const safeSize = dryerItem.paperSize.replace(/\*/g, 'x');
        const stockKey = `${safeDesign}-${safeSize}`;
        updates[`inventory/acRoomPaperStock/${stockKey}/quantity`] = increment(producedQtyDiff);
        
        // Ensure the design/size entry exists
        updates[`inventory/acRoomPaperStock/${stockKey}/designName`] = dryerItem.design;
        updates[`inventory/acRoomPaperStock/${stockKey}/size`] = dryerItem.paperSize;
        updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(0); // Ensure it's not null
    }

    const paperRollStockKey = `${dryerItem.design.replace(/[.$#\[\]\/]/g, '_')}-${dryerItem.width}`;
    const oldPaperWastage = existingReport?.paperWastage || 0;
    const paperWastageDiff = numericPaperWastage - oldPaperWastage;
    if (paperWastageDiff !== 0) {
        updates[`inventory/paperRollStock/${paperRollStockKey}/damagedWeight`] = increment(paperWastageDiff);
    }
    
    const oldPaperUsed = existingReport?.paperUsed || 0;
    const paperUsedDiff = numericPaperUsed - oldPaperUsed;
    if (paperUsedDiff !== 0) {
        updates[`inventory/paperRollStock/${paperRollStockKey}/usedWeight`] = increment(paperUsedDiff);
    }


    reportEntryData.producedQty = numericProduced;
    reportEntryData.paperUsed = numericPaperUsed;
    reportEntryData.paperWastage = numericPaperWastage;
    reportEntryData.openingWeight = entry.openingWeight || 0;
    reportEntryData.closingWeight = entry.closingWeight || 0;
    reportEntryData.notes = entry.notes || "";

  } else if (machine === 'press1' || machine === 'press2' || machine === 'packing') {
      const pressOrPackingItem = planItem as Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;
      const orderQty = pressOrPackingItem.item.quantity;
      const newProducedQty = entry.producedQty || 0;
      const newBGradeQty = entry.bGradeQty || 0;
      const oldBGradeQty = existingReport?.bGradeQty || 0;
      
      const bGradeDifference = newBGradeQty - oldBGradeQty;
      if (bGradeDifference !== 0) {
        const rawBoardKey = `${pressOrPackingItem.item.boardType}-${String(pressOrPackingItem.item.thickness).replace(/\./g, '_')}-${pressOrPackingItem.item.size}`;
        updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(bGradeDifference);
      }
      
      // First, revert any previous excess quantity if it existed
      if (existingReport?.excessQuantity && existingReport.excessQuantity > 0 && existingReport.excessStockId) {
          const revertAmount = -existingReport.excessQuantity;
          updates[`inventory/readyBoardStock/${existingReport.excessStockId}/readyQuantity`] = increment(revertAmount);
      }
      
      const producedForOrder = Math.min(newProducedQty, orderQty);
      const excessQuantity = Math.max(0, newProducedQty - orderQty);
      
      reportEntryData.excessQuantity = excessQuantity;
      reportEntryData.boardType = pressOrPackingItem.item.boardType;
      reportEntryData.thickness = pressOrPackingItem.item.thickness;
      reportEntryData.size = pressOrPackingItem.item.size;
      delete reportEntryData.excessStockId;

      if (existingReport && existingReport.readyBoardStockId) {
          updates[`inventory/readyBoardStock/${existingReport.readyBoardStockId}/readyQuantity`] = producedForOrder;
          reportEntryData.readyBoardStockId = existingReport.readyBoardStockId;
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
          reportEntryData.readyBoardStockId = newStockItem.id;
      }
      
      if (excessQuantity > 0) {
        const itemSpec = {
            boardType: pressOrPackingItem.item.boardType,
            thickness: pressOrPackingItem.item.thickness,
            size: pressOrPackingItem.item.size,
            lamination: pressOrPackingItem.item.lamination,
            side1Design: pressOrPackingItem.item.side1Design,
            side2Design: pressOrPackingItem.item.side2Design,
            laminateFinish: pressOrPackingItem.item.laminateFinish,
            pvc: "No PVC",
        };
        const genericStockId = await findOrCreateGenericReadyStock(itemSpec);
        updates[`inventory/readyBoardStock/${genericStockId}/readyQuantity`] = increment(excessQuantity);
        reportEntryData.excessStockId = genericStockId;
      }

      // After calculating stock, check and update order item status
      const order = await getOrderByIdFirebase(pressOrPackingItem.orderId);
      if (order) {
        const itemIndex = order.items.findIndex(i => i.id === pressOrPackingItem.item.id);
        if(itemIndex > -1) {
            const currentItem = order.items[itemIndex];
            const oldProduced = existingReport?.producedQty || 0;
            const productionDifference = newProducedQty - oldProduced;
            
            const newRemaining = (currentItem.remainingqty ?? currentItem.quantity) - productionDifference;
            
            updates[`orders/${order.id}/items/${itemIndex}/remainingqty`] = newRemaining;
            
            if (newRemaining <= 0) {
                 updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = 'Pending Packing';
            } else {
                 updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = 'In Production';
            }
        }
      }
  }

  updates[`production-reports/${date}/${machine}/${planId}`] = reportEntryData;
  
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
      
      let planItem: ItemType | null = null;
      if (machine === 'dryer') planItem = await getDryerPlanEntry(date, planId);
      if (machine === 'press1') planItem = await getPress1PlanEntry(date, planId);
      if (machine === 'press2') planItem = await getPress2PlanEntry(date, planId);
      if (machine === 'packing') planItem = await getPackingPlanEntry(date, planId);

      if (!planItem) {
        throw new Error(`Could not find original plan item ${planId} to revert inventory.`);
      }
      
      if (machine === 'dryer') {
        const dryerItem = planItem as DryerPlanEntry;
        // Revert AC Room paper stock
        if(reportData.producedQty) {
            const safeDesign = dryerItem.design.replace(/[.$#\[\]\/]/g, '_');
            const safeSize = dryerItem.paperSize.replace(/\*/g, 'x');
            const stockKey = `${safeDesign}-${safeSize}`;
            updates[`inventory/acRoomPaperStock/${stockKey}/quantity`] = increment(-reportData.producedQty);
        }
        // Revert Paper Roll wastage and used weight
        const paperRollStockKey = `${dryerItem.design.replace(/[.$#\[\]\/]/g, '_')}-${dryerItem.width}`;
        if (reportData.paperWastage && reportData.paperWastage > 0) {
             updates[`inventory/paperRollStock/${paperRollStockKey}/damagedWeight`] = increment(-reportData.paperWastage);
        }
        if (reportData.paperUsed && reportData.paperUsed > 0) {
            updates[`inventory/paperRollStock/${paperRollStockKey}/usedWeight`] = increment(-reportData.paperUsed);
       }
      } else { // For press or packing
        const pressOrPackingItem = planItem as Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;
        // Revert B-Grade quantity if it exists.
        if (reportData.bGradeQty && reportData.bGradeQty > 0 && reportData.boardType && reportData.thickness && reportData.size) {
            const rawBoardKey = `${reportData.boardType}-${String(reportData.thickness).replace(/\./g, '_')}-${reportData.size}`;
            updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(-(reportData.bGradeQty));
        }
  
        // Revert ready board stock for the order-specific item
        if (reportData.readyBoardStockId) {
            updates[`inventory/readyBoardStock/${reportData.readyBoardStockId}`] = null;
        }
        
        // Revert excess production from generic stock
        if (reportData.excessQuantity && reportData.excessQuantity > 0 && reportData.excessStockId) {
            updates[`inventory/readyBoardStock/${reportData.excessStockId}/readyQuantity`] = increment(-reportData.excessQuantity);
        }

        // Revert remaining quantity on the order item
        const order = await getOrderByIdFirebase(pressOrPackingItem.orderId);
        if(order) {
            const itemIndex = order.items.findIndex(i => i.id === pressOrPackingItem.item.id);
            if(itemIndex > -1) {
                const currentItem = order.items[itemIndex];
                const productionToRevert = reportData.producedQty || 0;
                const newRemaining = (currentItem.remainingqty ?? currentItem.quantity) + productionToRevert;
                updates[`orders/${order.id}/items/${itemIndex}/remainingqty`] = newRemaining;
                 if (newRemaining > 0) {
                    updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = 'In Production';
                }
            }
        }

      }
      
      // Finally, mark the report for deletion
      updates[`production-reports/${date}/${machine}/${planId}`] = null;
      
      // Execute all updates and deletions in one batch
      if (Object.keys(updates).length > 0) {
          await update(ref(db), updates);
      }
  } else {
    throw new Error(`Report entry with planId: ${planId} not found for deletion.`);
  }
}
