

import { db, storage } from "@/lib/firebase";
import { get, ref, remove, set, update, increment, query, orderByChild, equalTo } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";
import { format } from "date-fns";
import type { ProductionReportEntry, DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PackingPlanEntry, ReadyBoardStockItem, Order, OrderItem, FulfillPaperInventoryMapping, KettlePlanEntry, ReportChemicalUsage } from "@/lib/types";
import { addReadyBoardStock, updateReadyBoardStockQuantity, deleteReadyBoardStock, findOrCreateGenericReadyStock, incrementReadyBoardStockQuantity } from "./inventory-data";
import { getPaperRollStock } from "./inventory-data";
import { getDryerPlanEntry, getPress1PlanEntry, getPress2PlanEntry, getPackingPlanEntry, getKettlePlanEntries, findMappingByPlanId } from "./production-plan-data";
import { getOrderByIdFirebase, updateOrderFirebase } from "./firebase-data";

type ItemType = DryerPlanEntry | Press1PlanEntry | Press2PlanEntry | PackingPlanEntry | KettlePlanEntry;

const reportsRef = ref(db, 'production-reports');
const chemicalStockRef = ref(db, 'inventory/chemicalStock');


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
  kettle?: Record<string, ProductionReportEntry>;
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
  machine: 'dryer' | 'press1' | 'press2' | 'packing' | 'kettle',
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
    const numericProduced = entry.producedQty || 0;
    const numericPaperUsed = entry.paperUsed || 0;
    const numericPaperWastage = entry.paperWastage || 0;
    const openingWeight = entry.openingWeight || 0;
    const closingWeight = entry.closingWeight || 0;

    if (!existingReport && openingWeight <= 0) {
        throw new Error("Paper stock is not available for production.");
    }
    if (!existingReport && closingWeight < 0) {
        throw new Error("Paper stock not enough for production.");
    }

    if (numericProduced <= 0 || numericPaperUsed <= 0) {
        throw new Error("Produced Quantity and Paper Used must be greater than zero.");
    }
    
    const oldProducedQty = existingReport?.producedQty || 0;
    const producedQtyDiff = numericProduced - oldProducedQty;
    
    if (producedQtyDiff !== 0) {
        const safeDesign = dryerItem.design.replace(/[.$#\[\]\/]/g, '_');
        const safeSize = dryerItem.paperSize.replace(/\*/g, 'x');
        const stockKey = `${safeDesign}-${safeSize}`;
        updates[`inventory/acRoomPaperStock/${stockKey}/quantity`] = increment(producedQtyDiff);
        
        updates[`inventory/acRoomPaperStock/${stockKey}/designName`] = dryerItem.design;
        updates[`inventory/acRoomPaperStock/${stockKey}/size`] = dryerItem.paperSize;
        updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(0);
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

    if (!existingReport) { // This is a new report, so un-block the weight
        const blockedWeight = calculateWeight(dryerItem);
        updates[`inventory/paperRollStock/${paperRollStockKey}/blockedWeight`] = increment(-blockedWeight);
    }


    reportEntryData.producedQty = numericProduced;
    reportEntryData.paperUsed = numericPaperUsed;
    reportEntryData.paperWastage = numericPaperWastage;
    reportEntryData.openingWeight = openingWeight;
    reportEntryData.closingWeight = closingWeight;
    reportEntryData.notes = entry.notes || "";

  } else if (machine === 'kettle') {
      const numericProduced = entry.producedQty || 0;
      if (numericProduced <= 0) {
          throw new Error("Please enter a valid production quantity.");
      }
      if (!entry.phValue || !entry.waterTolerance || !entry.flowTime) {
          throw new Error("pH, Water Tolerance, and Flow Time are mandatory.");
      }

      const oldChemicals = new Map((existingReport?.chemicalsUsed || []).map(c => [c.chemicalName, c.weight]));
      const newChemicals = new Map((entry.chemicalsUsed || []).map(c => [c.chemicalName, c.weight]));
      const allChemicalKeys = new Set([...oldChemicals.keys(), ...newChemicals.keys()]);
      
      allChemicalKeys.forEach(chemName => {
          const oldWeight = oldChemicals.get(chemName) || 0;
          const newWeight = newChemicals.get(chemName) || 0;
          const diff = newWeight - oldWeight;
          if (diff !== 0) {
              const stockKey = chemName.replace(/ /g, '_');
              updates[`inventory/chemicalStock/${stockKey}/quantity`] = increment(-diff); // Decrement stock
          }
      });
      
      reportEntryData.producedQty = numericProduced;
      reportEntryData.batchWeight = (planItem as KettlePlanEntry).batchWeight;
      reportEntryData.chemicalsUsed = entry.chemicalsUsed?.map(c => ({...c, weight: Number(c.weight)})).filter(c => c.chemicalName && c.weight > 0);
      reportEntryData.notes = entry.notes || "";
      reportEntryData.phValue = entry.phValue;
      reportEntryData.waterTolerance = entry.waterTolerance;
      reportEntryData.flowTime = entry.flowTime;
      
  } else { 
    const pressOrPackingItem = planItem as Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;
    const newProducedQty = entry.producedQty || 0;
    const newBGradeQty = entry.bGradeQty || 0;
    const oldBGradeQty = existingReport?.bGradeQty || 0;
    
    const bGradeDifference = newBGradeQty - oldBGradeQty;
    if (bGradeDifference !== 0) {
      const rawBoardKey = `${pressOrPackingItem.item.boardType}-${String(pressOrPackingItem.item.thickness).replace(/\./g, '_')}-${pressOrPackingItem.item.size}`;
      updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(bGradeDifference);
    }
    
    if (existingReport?.excessQuantity && existingReport.excessQuantity > 0 && existingReport.excessStockId) {
        const revertAmount = -existingReport.excessQuantity;
        updates[`inventory/readyBoardStock/${existingReport.excessStockId}/readyQuantity`] = increment(revertAmount);
    }
    
    const orderQty = pressOrPackingItem.item.quantity;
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
            pvc: "No PVC", // As requested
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

    // Update order item status and remaining quantity
    const order = await getOrderByIdFirebase(pressOrPackingItem.orderId);
    if (order) {
      const itemIndex = order.items.findIndex(i => i.id === pressOrPackingItem.item.id);
      if(itemIndex > -1) {
          const currentItem = order.items[itemIndex];
          const oldProduced = existingReport?.producedQty || 0;
          const productionDifference = newProducedQty - oldProduced;
          
          const currentRemaining = currentItem.remainingqty ?? currentItem.quantity;
          const newRemaining = currentRemaining - productionDifference;

          updates[`orders/${order.id}/items/${itemIndex}/remainingqty`] = Math.max(0, newRemaining);
          
          if (newRemaining <= 0) {
              const newStatus = (currentItem.pvc === 'No PVC') ? 'Completed' : 'Pending Packing';
              updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = newStatus;
          } else {
                updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = 'In Production';
          }
      }
    }

    // Unblock and deduct AC room paper stock
    if (machine === 'press1' || machine === 'press2') {
      const mappingResult = await findMappingByPlanId(planId);
      if (mappingResult && mappingResult.mapping.paperAllocations) {
          for (const designName in mappingResult.mapping.paperAllocations) {
              for (const stockKey in mappingResult.mapping.paperAllocations[designName]) {
                  const qtyUsed = mappingResult.mapping.paperAllocations[designName][stockKey];
                  if (qtyUsed > 0) {
                      const path = `inventory/acRoomPaperStock/${stockKey}`;
                      updates[`${path}/blocked`] = increment(-qtyUsed);
                      updates[`${path}/quantity`] = increment(-qtyUsed);
                  }
              }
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
  machine: 'dryer' | 'press1' | 'press2' | 'packing' | 'kettle',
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
  machine: 'dryer' | 'press1' | 'press2' | 'packing' | 'kettle'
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
  machine: 'dryer' | 'press1' | 'press2' | 'packing' | 'kettle',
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
      if (machine === 'kettle') {
          const kettlePlans = await getKettlePlanEntries(date);
          planItem = kettlePlans.find(p => p.id === planId) || null;
      }


      if (!planItem) {
        throw new Error(`Could not find original plan item ${planId} to revert inventory.`);
      }
      
      if (machine === 'dryer') {
        const dryerItem = planItem as DryerPlanEntry;
        if(reportData.producedQty) {
            const safeDesign = dryerItem.design.replace(/[.$#\[\]\/]/g, '_');
            const safeSize = dryerItem.paperSize.replace(/\*/g, 'x');
            const stockKey = `${safeDesign}-${safeSize}`;
            updates[`inventory/acRoomPaperStock/${stockKey}/quantity`] = increment(-reportData.producedQty);
        }
        const paperRollStockKey = `${dryerItem.design.replace(/[.$#\[\]\/]/g, '_')}-${dryerItem.width}`;
        if (reportData.paperWastage && reportData.paperWastage > 0) {
             updates[`inventory/paperRollStock/${paperRollStockKey}/damagedWeight`] = increment(-reportData.paperWastage);
        }
        if (reportData.paperUsed && reportData.paperUsed > 0) {
            updates[`inventory/paperRollStock/${paperRollStockKey}/usedWeight`] = increment(-reportData.paperUsed);
       }
       // On deleting a report, revert the blocked weight as well
        const blockedWeight = calculateWeight(dryerItem);
        if (blockedWeight > 0) {
            updates[`inventory/paperRollStock/${paperRollStockKey}/blockedWeight`] = increment(blockedWeight);
        }

      } else if (machine === 'kettle') {
        // Revert chemical stock
        (reportData.chemicalsUsed || []).forEach(chemical => {
          if (chemical.chemicalName && chemical.weight > 0) {
            const stockKey = chemical.chemicalName.replace(/ /g, '_');
            updates[`inventory/chemicalStock/${stockKey}/quantity`] = increment(chemical.weight);
          }
        });

      } else { 
        const pressOrPackingItem = planItem as Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;
        if (reportData.bGradeQty && reportData.bGradeQty > 0 && reportData.boardType && reportData.thickness && reportData.size) {
            const rawBoardKey = `${reportData.boardType}-${String(reportData.thickness).replace(/\./g, '_')}-${reportData.size}`;
            updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(-(reportData.bGradeQty));
        }
  
        if (reportData.readyBoardStockId) {
            updates[`inventory/readyBoardStock/${reportData.readyBoardStockId}`] = null;
        }
        
        if (reportData.excessQuantity && reportData.excessQuantity > 0 && reportData.excessStockId) {
            updates[`inventory/readyBoardStock/${reportData.excessStockId}/readyQuantity`] = increment(-reportData.excessQuantity);
        }

        const order = await getOrderByIdFirebase(pressOrPackingItem.orderId);
        if(order) {
            const itemIndex = order.items.findIndex(i => i.id === pressOrPackingItem.item.id);
            if(itemIndex > -1) {
                const currentItem = order.items[itemIndex];
                const productionToRevert = reportData.producedQty || 0;
                const newRemainingQty = (currentItem.remainingqty ?? currentItem.quantity) + productionToRevert;
                updates[`orders/${order.id}/items/${itemIndex}/remainingqty`] = newRemainingQty;

                if (newRemainingQty <= 0) {
                    const newStatus = (currentItem.pvc === 'No PVC') ? 'Completed' : 'Pending Packing';
                    updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = newStatus;
                } else {
                    updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = 'In Production';
                }
            }
        }
         // Re-block AC room paper stock on deletion
        if (machine === 'press1' || machine === 'press2') {
            const mappingResult = await findMappingByPlanId(planId);
            if (mappingResult && mappingResult.mapping.paperAllocations) {
                for (const designName in mappingResult.mapping.paperAllocations) {
                    for (const stockKey in mappingResult.mapping.paperAllocations[designName]) {
                        const qtyUsed = mappingResult.mapping.paperAllocations[designName][stockKey];
                        if (qtyUsed > 0) {
                            const path = `inventory/acRoomPaperStock/${stockKey}`;
                            updates[`${path}/blocked`] = increment(qtyUsed);
                            updates[`${path}/quantity`] = increment(qtyUsed);
                        }
                    }
                }
            }
        }
      }
      
      updates[`production-reports/${date}/${machine}/${planId}`] = null;
      
      if (Object.keys(updates).length > 0) {
          await update(ref(db), updates);
      }
  } else {
    throw new Error(`Report entry with planId: ${planId} not found for deletion.`);
  }
}

const calculateWeight = (entry: { quantity?: number; paperSize?: string }): number => {
    if (!entry.quantity || !entry.paperSize) return 0;
    const parts = entry.paperSize.split('x');
    if (parts.length !== 2) return 0;
    const length = parseFloat(parts[0]);
    const width = parseFloat(parts[1]);
    if (isNaN(length) || isNaN(width)) return 0;
    const areaPerPiece = length * width;
    const weightPerSqFt = 0.00625;
    return entry.quantity * areaPerPiece * weightPerSqFt;
};




    
