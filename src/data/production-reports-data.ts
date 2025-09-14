

import { db, storage } from "@/lib/firebase";
import { get, ref, remove, set, update, increment, query, orderByChild, equalTo, push } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";
import { format } from "date-fns";
import type { ProductionReportEntry, DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PackingPlanEntry, ReadyBoardStockItem, Order, OrderItem, FulfillPaperInventoryMapping, KettlePlanEntry, ReportChemicalUsage, PlanAttachment } from "@/lib/types";
import { addReadyBoardStock, updateReadyBoardStockQuantity, deleteReadyBoardStock, findOrCreateGenericReadyStock, incrementReadyBoardStockQuantity, getStockKeyForRawBoardItem } from "./inventory-data";
import { getPaperRollStock, calculateWeight } from "./production-plan-data";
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
  isFrozen?: boolean;
  dryer?: Record<string, ProductionReportEntry>;
  press1?: Record<string, ProductionReportEntry>;
  press2?: Record<string, ProductionReportEntry>;
  packing?: Record<string, ProductionReportEntry>;
  kettle?: Record<string, ProductionReportEntry>;
  attachments?: Record<string, PlanAttachment>;
};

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
    
    if (existingData?.isFrozen) {
        throw new Error("This day's records are frozen and cannot be modified.");
    }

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
        // If un-checking shutdown, and there's no report URL or attachments, just delete the entry.
        if (existingData && !existingData.url && !existingData.attachments) {
            await remove(reportDbRef);
        } else if (existingData?.status === 'shutdown') {
            // If we are un-marking shutdown, but there is a report or attachment, just remove the status field.
            const { status, shutdownReason, ...rest } = existingData;
            await set(reportDbRef, rest);
        }
    }
}


// --- Report Attachments ---
const getReportAttachmentsRefForDate = (date: string) => ref(db, `production-reports/${date}/attachments`);

export async function uploadReportAttachment(date: Date, file: File): Promise<PlanAttachment> {
    const dateString = format(date, "yyyy-MM-dd");
    
    const reportDateRef = ref(db, `production-reports/${dateString}`);
    const snapshot = await get(reportDateRef);
    if(snapshot.exists() && snapshot.val().isFrozen) {
        throw new Error("This day's records are frozen and cannot be modified.");
    }

    const attachmentsRef = getReportAttachmentsRefForDate(dateString);
    const newAttachmentRef = push(attachmentsRef);
    const newId = newAttachmentRef.key;
    if (!newId) throw new Error("Failed to generate new attachment ID.");
    
    // Store in a dedicated folder in storage
    const filePath = `production-report-attachments/${dateString}/${newId}/${file.name}`;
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
    
    // Create the DB entry for the attachment.
    // This also ensures the parent date node exists.
    const updates: Record<string, any> = {};
    updates[`production-reports/${dateString}/attachments/${newId}`] = attachment;

    
    if (!snapshot.exists()) {
        updates[`production-reports/${dateString}/date`] = dateString;
        updates[`production-reports/${dateString}/uploadedAt`] = new Date().toISOString();
    }
    
    await update(ref(db), updates);
    return attachment;
}

export async function getReportAttachments(date: Date): Promise<PlanAttachment[]> {
    const dateString = format(date, "yyyy-MM-dd");
    const attachmentsRef = getReportAttachmentsRefForDate(dateString);
    try {
        const snapshot = await get(attachmentsRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const attachments = Object.values(data) as PlanAttachment[];
            return attachments.sort((a,b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
        }
        return [];
    } catch (error) {
        console.error(`Firebase read failed for report attachments on ${dateString}:`, error);
        return [];
    }
}

export async function deleteReportAttachment(date: Date, attachment: PlanAttachment): Promise<void> {
    const dateString = format(date, "yyyy-MM-dd");

    const reportDateRef = ref(db, `production-reports/${dateString}`);
    const snapshot = await get(reportDateRef);
    if(snapshot.exists() && snapshot.val().isFrozen) {
        throw new Error("This day's records are frozen and cannot be modified.");
    }
    
    const fileDbRef = ref(db, `production-reports/${dateString}/attachments/${attachment.id}`);
    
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
    await remove(fileDbRef);
}



// --- Machine-specific Production Report Entries ---
export async function addProductionReportEntry(
  date: string,
  machine: 'dryer' | 'press1' | 'press2' | 'packing' | 'kettle',
  planId: string,
  entry: Omit<ProductionReportEntry, 'id'>,
  existingReport: ProductionReportEntry | null,
  planItem: ItemType
): Promise<void> {
  const reportEntryRef = ref(db, `production-reports/${date}/${machine}/${planId}`);
  let reportEntryData: ProductionReportEntry;
  const updates: Record<string, any> = {};
  
  if (machine === 'dryer') {
    const dryerItem = planItem as DryerPlanEntry;
    const numericProduced = entry.producedQty || 0;
    const numericPaperUsed = entry.paperUsed || 0;
    const numericPaperWastage = entry.paperWastage || 0;
    const openingWeight = entry.openingWeight || 0;
    const closingWeight = entry.closingWeight || 0;
    
    const paperUsedChange = numericPaperUsed - (existingReport?.paperUsed || 0);
    const paperWastageChange = numericPaperWastage - (existingReport?.paperWastage || 0);
    
    const availablePaperStock = openingWeight;

    if (paperUsedChange + paperWastageChange > availablePaperStock + 0.1) { // Add a small buffer for floating point issues
        throw new Error("Paper stock is not enough for production. Available: " + availablePaperStock.toFixed(2) + " kgs");
    }

    if (numericProduced <= 0 || numericPaperUsed <= 0) {
        throw new Error("Produced Quantity and Paper Used must be greater than zero.");
    }
    
    const oldProducedQty = existingReport?.producedQty || 0;
    const producedQtyDiff = numericProduced - oldProducedQty;
    
    if (producedQtyDiff !== 0) {
        const stockKey = `${dryerItem.design.replace(/[.$#[\]/]/g, '_')}-${dryerItem.paperSize.replace(/\*/g, 'x')}`;
        updates[`inventory/acRoomPaperStock/${stockKey}/quantity`] = increment(producedQtyDiff);
        
        updates[`inventory/acRoomPaperStock/${stockKey}/designName`] = dryerItem.design;
        updates[`inventory/acRoomPaperStock/${stockKey}/size`] = dryerItem.paperSize;
        updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(0);
    }

    const paperRollStockKey = `${dryerItem.design.replace(/[.$#[\]/]/g, '_')}-${dryerItem.width}`;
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
        if(blockedWeight > 0) {
            updates[`inventory/paperRollStock/${paperRollStockKey}/blockedWeight`] = increment(-blockedWeight);
        }
    }

    reportEntryData = {
        id: planItem.id,
        planId: planItem.id,
        producedQty: numericProduced,
        paperUsed: numericPaperUsed,
        paperWastage: numericPaperWastage,
        openingWeight: openingWeight,
        closingWeight: closingWeight,
        notes: entry.notes || "",
    };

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
      
      reportEntryData = {
          id: planItem.id,
          planId: planItem.id,
          producedQty: numericProduced,
          batchWeight: (planItem as KettlePlanEntry).batchWeight,
          chemicalsUsed: entry.chemicalsUsed?.map(c => ({...c, weight: Number(c.weight)})).filter(c => c.chemicalName && c.weight > 0),
          notes: entry.notes || "",
          phValue: entry.phValue,
          waterTolerance: entry.waterTolerance,
          flowTime: entry.flowTime,
      };
      
  } else { 
    const pressOrPackingItem = planItem as Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;
    const newProducedQty = entry.producedQty || 0;
    const newBGradeQty = entry.bGradeQty || 0;
    const oldProducedQty = existingReport?.producedQty || 0;
    const oldBGradeQty = existingReport?.bGradeQty || 0;
    
    const producedDifference = newProducedQty - oldProducedQty;
    const bGradeDifference = newBGradeQty - oldBGradeQty;
    
    const rawBoardKey = `${pressOrPackingItem.item.boardType}-${String(pressOrPackingItem.item.thickness).replace(/\./g, '_')}-${pressOrPackingItem.item.size}`;
    
    if (bGradeDifference !== 0) {
        updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(bGradeDifference);
    }
    
    if (producedDifference !== 0) {
        updates[`inventory/rawBoardStock/${rawBoardKey}/totalOrder`] = increment(-producedDifference);
        updates[`inventory/rawBoardStock/${rawBoardKey}/totalReady`] = increment(producedDifference);
    }

    if ((machine === 'press1' || machine === 'press2')) {
        const calculatePaperRequired = (qty: number) => {
            const reqs: Record<string, number> = {};
            if (pressOrPackingItem.item.lamination !== 'Plain') {
                if(pressOrPackingItem.item.side1Design) reqs[pressOrPackingItem.item.side1Design] = (reqs[pressOrPackingItem.item.side1Design] || 0) + qty;
                if(pressOrPackingItem.item.side2Design && pressOrPackingItem.item.lamination === 'BSL') {
                    reqs[pressOrPackingItem.item.side2Design] = (reqs[pressOrPackingItem.item.side2Design] || 0) + qty;
                }
            }
            return reqs;
        }

        const oldPaperReq = calculatePaperRequired(oldProducedQty);
        const newPaperReq = calculatePaperRequired(newProducedQty);
        
        const allPaperDesigns = new Set([...Object.keys(oldPaperReq), ...Object.keys(newPaperReq)]);
        
        allPaperDesigns.forEach(designName => {
            const oldQty = oldPaperReq[designName] || 0;
            const newQty = newPaperReq[designName] || 0;
            const diff = newQty - oldQty;
            if(diff !== 0) {
                const stockKey = `${designName}-${pressOrPackingItem.item.size}`;
                updates[`inventory/acRoomPaperStock/${stockKey}/quantity`] = increment(-diff);
            }
        });
        
        if (!existingReport) {
            const mappingResult = await findMappingByPlanId(planId);
            if (mappingResult && mappingResult.mapping.paperAllocations) {
                for (const designName in mappingResult.mapping.paperAllocations) {
                    for (const stockKey in mappingResult.mapping.paperAllocations[designName]) {
                        const qtyUsed = mappingResult.mapping.paperAllocations[designName][stockKey];
                        if (qtyUsed > 0) {
                            updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(-qtyUsed);
                        }
                    }
                }
            }
        }
    }
    
    // Handle changes in excess quantity.
    if (existingReport?.excessQuantity && existingReport.excessQuantity > 0 && existingReport.excessStockId) {
        updates[`inventory/readyBoardStock/${existingReport.excessStockId}/readyQuantity`] = increment(-existingReport.excessQuantity);
    }
    
    const isGenericStockProd = pressOrPackingItem.customerName.toLowerCase() === 'stock';
    const orderQty = pressOrPackingItem.item.quantity;
    const producedForOrder = isGenericStockProd ? 0 : Math.min(newProducedQty, orderQty);
    const excessQuantity = isGenericStockProd ? newProducedQty : Math.max(0, newProducedQty - orderQty);
    
    const planEntrySnapshot = { ...pressOrPackingItem };
    // @ts-ignore
    delete planEntrySnapshot.report;

    const baseReportData: Omit<ProductionReportEntry, 'id'> = {
        planId: planItem.id,
        planEntry: planEntrySnapshot,
        producedQty: entry.producedQty,
        notes: entry.notes || "",
        excessQuantity: excessQuantity,
        bGradeQty: newBGradeQty,
        boardType: pressOrPackingItem.item.boardType,
        thickness: pressOrPackingItem.item.thickness,
        size: pressOrPackingItem.item.size,
    };
    
    if (producedForOrder > 0) {
        if(machine === 'packing') {
            throw new Error("A packing report should never create a new ready stock item. The press report should do this first.");
        }
        
        const q = query(ref(db, 'inventory/readyBoardStock'), orderByChild('orderItemId'), equalTo(pressOrPackingItem.item.id));
        const snapshot = await get(q);
        
        let existingStockId: string | null = null;
        if(snapshot.exists()) {
            const stockItems = snapshot.val();
            existingStockId = Object.keys(stockItems).find(key => stockItems[key].orderId === pressOrPackingItem.orderId) || null;
        }

        if (existingStockId) {
            updates[`inventory/readyBoardStock/${existingStockId}/readyQuantity`] = increment(producedDifference);
            baseReportData.readyBoardStockId = existingStockId;
        } else {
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
                pvc: "No PVC",
                readyQuantity: producedForOrder,
                orderQuantity: pressOrPackingItem.item.quantity
            });
            baseReportData.readyBoardStockId = newStockItem.id;
        }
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
      baseReportData.excessStockId = genericStockId;
    }
    
    reportEntryData = { id: planItem.id, ...baseReportData };

    if (!isGenericStockProd) {
        const order = await getOrderByIdFirebase(pressOrPackingItem.orderId);
        if (order) {
            const itemIndex = order.items.findIndex(i => i.id === pressOrPackingItem.item.id);
            if(itemIndex > -1) {
                const currentItem = order.items[itemIndex];
                
                if (machine === 'packing') {
                    const currentPackingRemaining = currentItem.remainingPackingQuantity ?? 0;
                    const newPackingRemaining = currentPackingRemaining - producedDifference;
                    updates[`orders/${order.id}/items/${itemIndex}/remainingPackingQuantity`] = Math.max(0, newPackingRemaining);
                    if (newPackingRemaining <= 0) {
                        updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = 'Completed';
                    } else {
                        updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = 'Pending Packing';
                    }
                } else { // press1 or press2
                    const currentRemaining = currentItem.remainingqty ?? 0;
                    const newRemaining = currentRemaining - producedDifference;
                    updates[`orders/${order.id}/items/${itemIndex}/remainingqty`] = Math.max(0, newRemaining);
                     if (newRemaining <= 0) {
                        const newStatus = (currentItem.pvc && currentItem.pvc !== 'No PVC') ? 'Pending Packing' : 'Completed';
                        updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = newStatus;
                    } else {
                        updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = 'In Production';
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
            const stockKey = `${dryerItem.design.replace(/[.$#[\]/]/g, '_')}-${dryerItem.paperSize.replace(/\*/g, 'x')}`;
            updates[`inventory/acRoomPaperStock/${stockKey}/quantity`] = increment(-reportData.producedQty);
        }
        const paperRollStockKey = `${dryerItem.design.replace(/[.$#[\]/]/g, '_')}-${dryerItem.width}`;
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
        const producedQtyToRevert = reportData.producedQty || 0;
        const bGradeQtyToRevert = reportData.bGradeQty || 0;
        const excessQtyToRevert = reportData.excessQuantity || 0;

        const rawBoardKey = `${reportData.boardType}-${String(reportData.thickness).replace(/\./g, '_')}-${reportData.size}`;
        
        if (bGradeQtyToRevert > 0) {
            updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(-bGradeQtyToRevert);
        }
        
        if (producedQtyToRevert > 0) {
            // Put the quantity back into the "on order" state
            updates[`inventory/rawBoardStock/${rawBoardKey}/totalOrder`] = increment(producedQtyToRevert);
            updates[`inventory/rawBoardStock/${rawBoardKey}/totalReady`] = increment(-producedQtyToRevert);
        }
  
        if (reportData.readyBoardStockId) {
            updates[`inventory/readyBoardStock/${reportData.readyBoardStockId}`] = null;
        }
        
        if (excessQtyToRevert > 0 && reportData.excessStockId) {
            updates[`inventory/readyBoardStock/${reportData.excessStockId}/readyQuantity`] = increment(-excessQtyToRevert);
        }

        const pressOrPackingItem = planItem as Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;
        const isGenericStockProd = pressOrPackingItem.customerName.toLowerCase() === 'stock';

        if (!isGenericStockProd) {
            const order = await getOrderByIdFirebase(pressOrPackingItem.orderId);
            if(order) {
                const itemIndex = order.items.findIndex(i => i.id === pressOrPackingItem.item.id);
                if(itemIndex > -1) {
                    const currentItem = order.items[itemIndex];
                    
                    if(machine === 'packing') {
                        const currentPackingRemaining = currentItem.remainingPackingQuantity ?? 0;
                        const newPackingRemaining = currentPackingRemaining + producedQtyToRevert;
                        updates[`orders/${order.id}/items/${itemIndex}/remainingPackingQuantity`] = newPackingRemaining;
                        // If it's no longer completed, revert status
                        if (currentItem.orderItemStatus === 'Completed') {
                            updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = 'Pending Packing';
                        }
                    } else { // press1 or press2
                        const currentRemaining = currentItem.remainingqty ?? 0;
                        const newRemaining = currentRemaining + producedQtyToRevert;
                        updates[`orders/${order.id}/items/${itemIndex}/remainingqty`] = Math.min(currentItem.quantity, newRemaining);

                         if (newRemaining <= 0) {
                            const newStatus = (currentItem.pvc && currentItem.pvc !== 'No PVC') ? 'Pending Packing' : 'Completed';
                            updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = newStatus;
                        } else {
                            updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = 'In Production';
                        }
                    }
                }
            }
        }
         // Re-block AC room paper stock on deletion
        if ((machine === 'press1' || machine === 'press2')) {
            const mappingResult = await findMappingByPlanId(planId);
            if (mappingResult && mappingResult.mapping.paperAllocations) {
                for (const designName in mappingResult.mapping.paperAllocations) {
                    for (const stockKey in mappingResult.mapping.paperAllocations[designName]) {
                        const qtyUsed = mappingResult.mapping.paperAllocations[designName][stockKey];
                        if (qtyUsed > 0) {
                            const path = `inventory/acRoomPaperStock/${stockKey}`;
                            updates[`${path}/blocked`] = increment(qtyUsed);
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
    







    









    

