

"use client";

import { db, storage, productionPlanRef } from "@/lib/firebase";
import { get, ref, remove, set, update, increment, query, orderByChild, equalTo, push } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";
import { format, parse, parseISO, getDay, isBefore, eachDayOfInterval, isAfter, startOfDay } from "date-fns";
import type { ProductionReportEntry, DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PackingPlanEntry, ReadyBoardStockItem, Order, OrderItem, FulfillPaperInventoryMapping, KettlePlanEntry, ReportChemicalUsage, PlanAttachment, AcRoomPaperStockItem, ProductConfig } from "@/lib/types";
import { addReadyBoardStock, updateReadyBoardStockQuantity, deleteReadyBoardStock, findOrCreateGenericReadyStock, incrementReadyBoardStockQuantity, getStockKeyForRawBoardItem, createStockKey, getPaperRollStock, getAcRoomPaperStock } from "./inventory-data";
import { calculateWeight, findMappingByPlanId, getProductionPlanDates } from "./production-plan-data";
import { getProductConfig, getOrderByIdFirebase, updateOrderFirebase } from "./firebase-data";
import { getDryerPlanEntry, getPress1PlanEntry, getPress2PlanEntry, getPackingPlanEntry, getKettlePlanEntries } from "./production-plan-data";


const productionReportsRef = ref(db, 'production-reports');

export type ReportInfo = {
    url?: string;
    fileName?: string;
    attachments?: Record<string, PlanAttachment>;
    status?: 'shutdown';
    shutdownReason?: string;
    isFrozen?: boolean;
} & Record<string, Record<string, ProductionReportEntry>>;

export async function getProductionReports(): Promise<Record<string, ReportInfo>> {
    try {
        const snapshot = await get(productionReportsRef);
        if (snapshot.exists()) {
            return snapshot.val();
        }
        return {};
    } catch (error) {
        console.error("Firebase read failed for production reports:", error);
        return {};
    }
}

export async function getProductionReportsForMachine(date: string, machine: 'dryer' | 'press1' | 'press2' | 'kettle' | 'packing'): Promise<ProductionReportEntry[]> {
    const machineReportRef = ref(db, `production-reports/${date}/${machine}`);
    try {
        const snapshot = await get(machineReportRef);
        if (snapshot.exists()) {
            return Object.values(snapshot.val());
        }
        return [];
    } catch (error) {
         console.error(`Firebase read failed for ${machine} reports on ${date}:`, error);
        return [];
    }
}

export async function getProductionReportEntry(date: string, machine: string, planId: string): Promise<ProductionReportEntry | null> {
    const entryRef = ref(db, `production-reports/${date}/${machine}/${planId}`);
    try {
        const snapshot = await get(entryRef);
        if(snapshot.exists()) {
            return snapshot.val() as ProductionReportEntry;
        }
        return null;
    } catch (error) {
        return null;
    }
}


export async function addProductionReportEntry(date: string, machine: 'dryer' | 'press1' | 'press2' | 'packing' | 'kettle', planId: string, data: Partial<ProductionReportEntry>, existingReport: ProductionReportEntry | null, planEntry: any): Promise<void> {
    const reportRef = ref(db, `production-reports/${date}/${machine}/${planId}`);
    const now = new Date().toISOString();
    
    const updates: Record<string, any> = {};

    const cleanPlanEntry = { ...planEntry };
    if ('report' in cleanPlanEntry) {
        delete cleanPlanEntry.report;
    }

    let newReportData: ProductionReportEntry = {
        ...existingReport,
        id: planId,
        planId: planId,
        ...data,
        updatedAt: now,
        createdAt: existingReport?.createdAt || now,
        planEntry: cleanPlanEntry,
    };
    
    const oldProducedQty = existingReport?.producedQty || 0;
    const newProducedQty = data.producedQty || 0;
    const producedQtyDiff = newProducedQty - oldProducedQty;
    
    // --- INVENTORY LOGIC ---
    if (machine === 'dryer') {
        const dryerPlan = planEntry as DryerPlanEntry;
        const oldPaperUsed = parseFloat((existingReport?.paperUsed || 0).toFixed(2));
        const oldPaperWastage = parseFloat((existingReport?.paperWastage || 0).toFixed(2));
        const newPaperUsed = parseFloat((data.paperUsed || 0).toFixed(2));
        const newPaperWastage = parseFloat((data.paperWastage || 0).toFixed(2));
        
        const usedDiff = newPaperUsed - oldPaperUsed;
        const wastageDiff = newPaperWastage - oldPaperWastage;
        
        const paperRollKey = `${dryerPlan.design.replace(/[.$#[\]/]/g, '_')}-${dryerPlan.width}`;
        
        // On the first report, release the entire blocked amount. On subsequent reports, only diffs are handled.
        if (!existingReport) {
            const blockedWeight = calculateWeight(dryerPlan);
            if (blockedWeight > 0) {
                 updates[`inventory/paperRollStock/${paperRollKey}/blockedWeight`] = increment(-blockedWeight);
            }
        }

        if (usedDiff !== 0) {
            updates[`inventory/paperRollStock/${paperRollKey}/usedWeight`] = increment(usedDiff);
        }
        if (wastageDiff !== 0) {
             updates[`inventory/paperRollStock/${paperRollKey}/damagedWeight`] = increment(wastageDiff);
        }
        
        // Increment AC-Room paper stock based on the difference in produced quantity
        if (producedQtyDiff !== 0) {
            const acRoomStockKey = createStockKey(dryerPlan.design, dryerPlan.paperSize);
            updates[`inventory/acRoomPaperStock/${acRoomStockKey}/quantity`] = increment(producedQtyDiff);
        }
        
        const stock = await getPaperRollStock();
        const paperStock = stock[paperRollKey];
        let openingWeight = 0;
        if (paperStock) {
            const gross = (paperStock.totalProcured || 0) - (paperStock.usedWeight || 0) - (paperStock.damagedWeight || 0) - (paperStock.inventoryAdjustment || 0);
            openingWeight = gross + oldPaperUsed + oldPaperWastage; 
        }
        const closingWeight = openingWeight - newPaperUsed - newPaperWastage;
        
        newReportData = {
            ...newReportData,
            openingWeight: parseFloat(openingWeight.toFixed(2)),
            closingWeight: parseFloat(closingWeight.toFixed(2)),
        }

    } else if (machine === 'press1' || machine === 'press2') {
        const pressPlan = planEntry as Press1PlanEntry | Press2PlanEntry;
        
        const oldBGradeQty = existingReport?.bGradeQty || 0;
        const newBGradeQty = data.bGradeQty || 0;
        const bGradeDiff = newBGradeQty - oldBGradeQty;

        const rawBoardKey = getStockKeyForRawBoardItem(pressPlan.item);
        
        const isStockCustomer = pressPlan.customerName?.toLowerCase() === 'stock';

        if (isStockCustomer) {
            if (producedQtyDiff !== 0) {
                const genericStockId = await findOrCreateGenericReadyStock(pressPlan.item);
                updates[`inventory/readyBoardStock/${genericStockId}/readyQuantity`] = increment(producedQtyDiff);
                newReportData.readyBoardStockId = genericStockId;
            }
        } else {
            const plannedQuantity = pressPlan.plannedQuantity || 0;
            const oldProducedForOrder = Math.min(oldProducedQty, plannedQuantity);
            const oldExcess = Math.max(0, oldProducedQty - plannedQuantity);

            const newProducedForOrder = Math.min(newProducedQty, plannedQuantity);
            const newExcess = Math.max(0, newProducedQty - plannedQuantity);
            
            const producedForOrderDiff = newProducedForOrder - oldProducedForOrder;
            const excessDiff = newExcess - oldExcess;

            if (producedForOrderDiff !== 0) {
                const q = query(ref(db, 'inventory/readyBoardStock'), orderByChild('orderItemId'), equalTo(pressPlan.item.id!));
                const snapshot = await get(q);
                let readyStockId: string | null = null;
                if (snapshot.exists()) {
                    const stockItems = snapshot.val();
                    readyStockId = Object.keys(stockItems).find(key => stockItems[key].orderId === pressPlan.orderId) || null;
                }

                if (readyStockId) {
                    updates[`inventory/readyBoardStock/${readyStockId}/readyQuantity`] = increment(producedForOrderDiff);
                } else {
                    const newItemRef = push(ref(db, 'inventory/readyBoardStock'));
                    readyStockId = newItemRef.key!;
                    if (!readyStockId) throw new Error("Could not generate new ID for ready stock record.");
                    
                    const newStockItem: ReadyBoardStockItem = {
                        id: readyStockId, orderId: pressPlan.orderId, orderItemId: pressPlan.item.id!, customerName: pressPlan.customerName,
                        boardType: pressPlan.item.boardType, thickness: pressPlan.item.thickness, size: pressPlan.item.size, lamination: pressPlan.item.lamination,
                        laminateFinish: pressPlan.item.laminateFinish, side1Design: pressPlan.item.side1Design, side2Design: pressPlan.item.side2Design,
                        pvc: pressPlan.item.pvc, readyQuantity: newProducedForOrder, orderQuantity: pressPlan.item.quantity, createdAt: new Date().toISOString(),
                    };
                    updates[`inventory/readyBoardStock/${readyStockId}`] = newStockItem;
                }
                newReportData.readyBoardStockId = readyStockId;
            }
            
            if (excessDiff !== 0) {
                const genericStockId = await findOrCreateGenericReadyStock(pressPlan.item);
                updates[`inventory/readyBoardStock/${genericStockId}/readyQuantity`] = increment(excessDiff);
                newReportData.excessStockId = genericStockId;
            }
        }
        
        // Handle paper consumption for presses
        if (producedQtyDiff !== 0) {
            const paperPlan = planEntry as Press1PlanEntry | Press2PlanEntry;
            const mappingResult = await findMappingByPlanId(planId);
            const paperAllocations = mappingResult ? mappingResult.mapping.paperAllocations : paperPlan.selectedPaper;
            
            const paperRequirementDiff = calculatePaperRequirement(producedQtyDiff, paperPlan.item.lamination);

            if (paperAllocations && paperRequirementDiff !== 0) {
                const totalPlannedPaperQty = Object.values(paperAllocations).reduce((sum, stockMap) => sum + Object.values(stockMap).reduce((a, b) => a + b, 0), 0);
                
                if (totalPlannedPaperQty > 0) {
                    for (const designName in paperAllocations) {
                        for (const stockKey in paperAllocations[designName]) {
                            const plannedPaperForThisStock = paperAllocations[designName][stockKey];
                            const ratio = plannedPaperForThisStock / totalPlannedPaperQty;
                            const consumptionDiffForThisStock = paperRequirementDiff * ratio;
    
                            if (consumptionDiffForThisStock !== 0) {
                                // Decrement both quantity and blocked amount.
                                updates[`inventory/acRoomPaperStock/${stockKey}/quantity`] = increment(-consumptionDiffForThisStock);
                                updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(-consumptionDiffForThisStock);
                            }
                        }
                    }
                }
            }
        }
        
        // Revert raw board stock only on first entry
        if (!existingReport) {
            updates[`inventory/rawBoardStock/${rawBoardKey}/totalOrder`] = increment(-pressPlan.plannedQuantity);
            updates[`inventory/rawBoardStock/${rawBoardKey}/totalReady`] = increment(pressPlan.plannedQuantity);
        }

        // Update B-Grade stock for press and packing
        if (bGradeDiff !== 0) {
            updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(bGradeDiff);
        }
        
    } else if (machine === 'packing') {
        if (producedQtyDiff !== 0) {
            const packingPlan = planEntry as PackingPlanEntry;
            const order = await getOrderByIdFirebase(packingPlan.orderId);
            if (order) {
                const itemIndex = order.items.findIndex(i => i.id === packingPlan.item.id);
                if (itemIndex > -1) {
                     const currentItem = order.items[itemIndex];
                    const currentRemaining = currentItem.remainingPackingQuantity ?? 0;
                    const newRemaining = currentRemaining - producedQtyDiff;
                    const newStatus = newRemaining <= 0 ? "Completed" : "Pending Packing";

                    updates[`orders/${order.id}/items/${itemIndex}/remainingPackingQuantity`] = Math.max(0, newRemaining);
                    updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = newStatus;

                    if (newRemaining <= 0) {
                        // All packing is done, update the readyBoardStock item
                        const q = query(ref(db, 'inventory/readyBoardStock'), orderByChild('orderItemId'), equalTo(packingPlan.item.id!));
                        const snapshot = await get(q);
                        if (snapshot.exists()) {
                            const stockItems = snapshot.val();
                            const readyStockId = Object.keys(stockItems).find(key => stockItems[key].orderId === packingPlan.orderId) || null;
                            
                            if (readyStockId) {
                                let finalPvcStatus = 'No PVC';
                                if (packingPlan.side1Pvc && packingPlan.side2Pvc) {
                                    finalPvcStatus = 'Both Side PVC';
                                } else if (packingPlan.side1Pvc || packingPlan.side2Pvc) {
                                    finalPvcStatus = 'One Side PVC';
                                }
                                updates[`inventory/readyBoardStock/${readyStockId}/pvc`] = finalPvcStatus;
                            }
                        }
                    }
                }
            }
        }
    }
    else if (machine === 'kettle') {
        const qtyDiff = newProducedQty - oldProducedQty;
        
        const oldChemicals = existingReport?.chemicalsUsed || [];
        const newChemicals = data.chemicalsUsed || [];
        
        const allChemicalKeys = new Set([...oldChemicals.map(c => c.chemicalName), ...newChemicals.map(c => c.chemicalName)]);
        
        allChemicalKeys.forEach(chemName => {
            const oldChem = oldChemicals.find(c => c.chemicalName === chemName);
            const newChem = newChemicals.find(c => c.chemicalName === chemName);
            const weightDiff = parseFloat(((newChem?.weight || 0) - (oldChem?.weight || 0)).toFixed(2));
            if (weightDiff !== 0) {
                const key = chemName.replace(/ /g, '_');
                updates[`inventory/chemicalStock/${key}/quantity`] = increment(-weightDiff);
            }
        });
        
        // Kettle production adds to chemical stock, so we increment
        if (qtyDiff !== 0) {
             const key = (planEntry as KettlePlanEntry).productionType;
             updates[`inventory/chemicalStock/${key}/quantity`] = increment(qtyDiff);
        }
    }
    
    // Assign final report data to updates, ensuring no undefined properties on nested objects
    updates[`production-reports/${date}/${machine}/${planId}`] = JSON.parse(JSON.stringify(newReportData));


    return update(ref(db), updates);
}

const calculatePaperRequirement = (boardQty: number, laminationType: string): number => {
    if (laminationType === 'BSL') return boardQty * 2;
    if (laminationType === 'OSL') return boardQty;
    return 0;
};

export async function deleteProductionReportEntry(date: string, machine: MachineType, planId: string): Promise<void> {
    const reportRef = ref(db, `production-reports/${date}/${machine}/${planId}`);
    const snapshot = await get(reportRef);
    if (!snapshot.exists()) return;

    const reportToDelete: ProductionReportEntry = snapshot.val();
    const updates: Record<string, any> = {};
    updates[`production-reports/${date}/${machine}/${planId}`] = null;

    const producedQty = reportToDelete.producedQty || 0;
    const bGradeQty = reportToDelete.bGradeQty || 0;

    if (machine === 'dryer') {
        const used = reportToDelete.paperUsed || 0;
        const wastage = reportToDelete.paperWastage || 0;
        const dryerPlan = reportToDelete.planEntry as DryerPlanEntry;

        const paperRollKey = `${dryerPlan.design.replace(/[.$#[\]/]/g, '_')}-${dryerPlan.width}`;
        updates[`inventory/paperRollStock/${paperRollKey}/usedWeight`] = increment(-used);
        updates[`inventory/paperRollStock/${paperRollKey}/damagedWeight`] = increment(-wastage);

        const blockedWeightToRestore = calculateWeight(dryerPlan);
        if (blockedWeightToRestore > 0) {
            updates[`inventory/paperRollStock/${paperRollKey}/blockedWeight`] = increment(blockedWeightToRestore);
        }
        
        if(producedQty > 0) {
            const acRoomStockKey = createStockKey(dryerPlan.design, dryerPlan.paperSize);
            updates[`inventory/acRoomPaperStock/${acRoomStockKey}/quantity`] = increment(-producedQty);
        }

    } else if (machine === 'press1' || machine === 'press2') {
        const pressPlan = reportToDelete.planEntry as Press1PlanEntry | Press2PlanEntry;
        const rawBoardKey = getStockKeyForRawBoardItem(pressPlan.item);
        const isStockCustomer = pressPlan.customerName?.toLowerCase() === 'stock';

        const readyStockId = isStockCustomer ? reportToDelete.excessStockId : reportToDelete.readyBoardStockId;

        // Revert Ready Board Stock
        if (producedQty > 0 && readyStockId) {
            const stockItemRef = ref(db, `inventory/readyBoardStock/${readyStockId}`);
            const stockSnapshot = await get(stockItemRef);
            if (stockSnapshot.exists()) {
                const stockItem = stockSnapshot.val() as ReadyBoardStockItem;
                if (stockItem.readyQuantity === producedQty) {
                    updates[`inventory/readyBoardStock/${readyStockId}`] = null;
                } else {
                    updates[`inventory/readyBoardStock/${readyStockId}/readyQuantity`] = increment(-producedQty);
                }
            }
        }
        
        // Revert Raw Board Stock counts
        updates[`inventory/rawBoardStock/${rawBoardKey}/totalReady`] = increment(-pressPlan.plannedQuantity);
        updates[`inventory/rawBoardStock/${rawBoardKey}/totalOrder`] = increment(pressPlan.plannedQuantity);

        if (bGradeQty > 0) {
            updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(-bGradeQty);
        }
        
        // Revert paper consumption for presses
        if (producedQty > 0) {
            const paperPlan = pressPlan as Press1PlanEntry | Press2PlanEntry;
            const mappingResult = await findMappingByPlanId(planId);
            const paperAllocations = mappingResult ? mappingResult.mapping.paperAllocations : paperPlan.selectedPaper;
            
            if (paperAllocations) {
                const paperRequirement = calculatePaperRequirement(producedQty, paperPlan.item.lamination);
                const totalPlannedPaperQty = Object.values(paperAllocations).reduce((sum, stockMap) => sum + Object.values(stockMap).reduce((a, b) => a + b, 0), 0);
                
                if (totalPlannedPaperQty > 0) {
                    for (const designName in paperAllocations) {
                        for (const stockKey in paperAllocations[designName]) {
                            const plannedPaperForThisStock = paperAllocations[designName][stockKey];
                            const ratio = plannedPaperForThisStock / totalPlannedPaperQty;
                            const paperConsumptionToRevert = paperRequirement * ratio;
    
                            if (paperConsumptionToRevert > 0) {
                                updates[`inventory/acRoomPaperStock/${stockKey}/quantity`] = increment(paperConsumptionToRevert);
                                updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(paperConsumptionToRevert);
                            }
                        }
                    }
                }
            }
        }

    } else if (machine === 'packing') {
        if (producedQty > 0) {
            const packingPlan = reportToDelete.planEntry as PackingPlanEntry;
            const order = await getOrderByIdFirebase(packingPlan.orderId);
            if(order) {
                const itemIndex = order.items.findIndex(i => i.id === packingPlan.item.id);
                if (itemIndex > -1) {
                     updates[`orders/${order.id}/items/${itemIndex}/remainingPackingQuantity`] = increment(producedQty);
                     // If we are deleting a report, the item is no longer completed.
                     updates[`orders/${order.id}/items/${itemIndex}/orderItemStatus`] = "Pending Packing";
                }
            }
        }
    }
    else if (machine === 'kettle') {
        const kettlePlan = reportToDelete.planEntry as KettlePlanEntry;
        const qtyToRevert = reportToDelete.producedQty || 0;
        
        (reportToDelete.chemicalsUsed || []).forEach(chem => {
            const key = chem.chemicalName.replace(/ /g, '_');
            updates[`inventory/chemicalStock/${key}/quantity`] = increment(chem.weight);
        });
        
        if (qtyToRevert > 0) {
            const key = kettlePlan.productionType;
            updates[`inventory/chemicalStock/${key}/quantity`] = increment(-qtyToRevert);
        }
    }
    
    return update(ref(db), updates);
}


export type AttachmentType = 'plan' | 'report';

export async function getReportAttachments(date: Date): Promise<PlanAttachment[]> {
    const dateString = format(date, "yyyy-MM-dd");
    const attachmentsRef = ref(db, `production-reports/${dateString}/attachments`);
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

export async function uploadReportAttachment(date: Date, file: File): Promise<PlanAttachment> {
     const dateString = format(date, "yyyy-MM-dd");
    const newAttachmentRef = push(ref(db, `production-reports/${dateString}/attachments`));
    const newId = newAttachmentRef.key;
    if (!newId) throw new Error("Failed to generate new attachment ID.");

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

    await set(newAttachmentRef, attachment);
    return attachment;
}

export async function deleteReportAttachment(date: Date, attachment: PlanAttachment): Promise<void> {
    const dateString = format(date, "yyyy-MM-dd");
    const fileDbRef = ref(db, `production-reports/${dateString}/attachments/${attachment.id}`);
    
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

export async function setProductionShutdownStatus(date: Date, isShutdown: boolean, reason?: string): Promise<void> {
    const dateString = format(date, "yyyy-MM-dd");
    const reportRef = ref(db, `production-reports/${dateString}`);
    const updates = {
        status: isShutdown ? 'shutdown' : null,
        shutdownReason: isShutdown ? reason : null,
    };
    return update(reportRef, updates);
}

export async function importLegacyProductionReport(
    file: File, 
    dataType: 'dryer' | 'press',
    setProgress: (progress: { processed: number; total: number } | null) => void
): Promise<{ processed: number }> {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
    if (lines.length < 2) throw new Error("CSV file is empty or has no data rows.");
    
    const headers = lines[0].trim().split(',').map(h => h.trim());
    const dataRows = lines.slice(1);
    
    setProgress({ processed: 0, total: dataRows.length });

    const allUpdates: Record<string, any> = {};
    const processedDates = new Set<string>();

    if (dataType === 'dryer') {
        // Headers: Date, Design Name, Width, Paper Size, Produced Qty, Paper Used, Paper Wastage, Notes
        for (const [i, line] of dataRows.entries()) {
            const values = line.trim().split(',');
            const row = headers.reduce((obj, header, index) => {
                obj[header] = values[index];
                return obj;
            }, {} as Record<string, string>);

            const dateStr = row['Date'];
            const date = new Date(dateStr);
            if (isNaN(date.getTime())) {
                throw new Error(`Invalid time value for date on row ${i + 2}: "${dateStr}"`);
            }
            const dateString = format(date, 'yyyy-MM-dd');
            processedDates.add(dateString);

            const safeDesignName = row['Design Name'].replace(/[.\s]/g, '_');
            const planId = `legacy-dryer-${dateString}-${safeDesignName}-${row['Width']}-${row['Paper Size']}`.replace(/[.\s]/g, '_');

            const reportEntry: Partial<ProductionReportEntry> = {
                id: planId,
                planId: planId,
                producedQty: Number(row['Produced Qty']),
                paperUsed: Number(row['Paper Used']),
                paperWastage: Number(row['Paper Wastage']),
                notes: row['Notes'],
            };

            const planEntry: DryerPlanEntry = {
                id: planId,
                design: row['Design Name'],
                width: Number(row['Width']),
                paperSize: row['Paper Size'],
                quantity: Number(row['Produced Qty']),
                createdAt: date.toISOString(),
                date: dateString,
            };

            allUpdates[`production-reports/${dateString}/dryer/${planId}`] = { ...reportEntry, planEntry };
            allUpdates[`productionPlan/${dateString}/dryer/${planId}`] = planEntry;
            
            setProgress({ processed: i + 1, total: dataRows.length });
        }

    } else if (dataType === 'press') {
        // Headers: Date, Machine, Board Type, Thickness, Size, Lamination, Design 1, Design 2, Finish, PVC, Produced Qty, B-Grade Qty, Notes
        for (const [i, line] of dataRows.entries()) {
            const values = line.trim().split(',');
            const row = headers.reduce((obj, header, index) => {
                obj[header] = values[index];
                return obj;
            }, {} as Record<string, string>);

            const dateStr = row['Date'];
            const date = new Date(dateStr);
            if (isNaN(date.getTime())) {
                throw new Error(`Invalid time value for date on row ${i + 2}: "${dateStr}"`);
            }

            const dateString = format(date, 'yyyy-MM-dd');
            processedDates.add(dateString);

            const machine = row['Machine'].toLowerCase().replace(' ', '');
            if (machine !== 'press1' && machine !== 'press2') continue;

            const itemSpec: Omit<OrderItem, 'orderId' | 'quantity'> = {
                boardType: row['Board Type'],
                thickness: Number(row['Thickness']),
                size: row['Size'],
                lamination: row['Lamination'],
                side1Design: row['Design 1'],
                side2Design: row['Design 2'],
                laminateFinish: row['Finish'],
                pvc: row['PVC'],
            };
            const safeDesignName = (itemSpec.side1Design || '').replace(/[.\s]/g, '_');
            const planId = `legacy-press-${dateString}-${machine}-${itemSpec.boardType}-${itemSpec.thickness}-${itemSpec.size}-${safeDesignName}`.replace(/[.\s]/g, '_');

            const reportEntry: Partial<ProductionReportEntry> = {
                id: planId,
                planId: planId,
                producedQty: Number(row['Produced Qty']),
                bGradeQty: Number(row['B-Grade Qty']),
                notes: row['Notes'],
            };
            
             const planEntry: Partial<Press1PlanEntry> = {
                id: planId,
                orderId: 'legacy',
                customerName: 'Stock',
                item: { ...itemSpec, quantity: reportEntry.producedQty!, orderId: 'legacy' },
                plannedQuantity: reportEntry.producedQty!,
                plannedLamination: itemSpec.lamination,
                shift: 'Day',
            };

            allUpdates[`production-reports/${dateString}/${machine}/${planId}`] = { ...reportEntry, planEntry };
            allUpdates[`productionPlan/${dateString}/${machine}/${planId}`] = planEntry;

            setProgress({ processed: i + 1, total: dataRows.length });
        }
    }
    
    // Freeze all processed dates
    processedDates.forEach(dateString => {
        allUpdates[`productionPlan/${dateString}/isFrozen`] = true;
        allUpdates[`production-reports/${dateString}/isFrozen`] = true;
    });

    await update(ref(db), allUpdates);
    
    return { processed: dataRows.length };
}


export async function markUnreportedDaysAsShutdown(): Promise<{ markedCount: number }> {
    const allReportsSnapshot = await get(productionReportsRef);
    const allPlanSnapshot = await get(productionPlanRef);
    const allReports = allReportsSnapshot.exists() ? allReportsSnapshot.val() : {};
    const allPlanDates = allPlanSnapshot.exists() ? allPlanSnapshot.val() : {};
    let markedCount = 0;

    const updates: Promise<void>[] = [];
    const startDate = new Date('2023-10-01');
    const today = startOfDay(new Date());

    const datesToCheck = eachDayOfInterval({ start: startDate, end: today });

    for (const date of datesToCheck) {
        const dateString = format(date, 'yyyy-MM-dd');
        const dailyPlan = allPlanDates[dateString];
        
        if (dailyPlan && !dailyPlan.isFrozen) {
            // Check if there are any machine entries
            const hasPlanEntries = dailyPlan.dryer || dailyPlan.press1 || dailyPlan.press2 || dailyPlan.kettle || dailyPlan.packing;
            
            // Check for reports
            const dailyReport = allReports[dateString];
            const hasDryerReport = dailyReport && dailyReport.dryer && Object.keys(dailyReport.dryer).length > 0;
            const hasPress1Report = dailyReport && dailyReport.press1 && Object.keys(dailyReport.press1).length > 0;
            const hasPress2Report = dailyReport && dailyReport.press2 && Object.keys(dailyReport.press2).length > 0;

            if (hasPlanEntries && !hasDryerReport && !hasPress1Report && !hasPress2Report) {
                if (dailyReport?.status !== 'shutdown') {
                    const dayOfWeek = getDay(date); // 0 = Sunday, 1 = Monday
                    const reason = dayOfWeek === 1 ? "Holiday" : "Shut Down";
                    updates.push(setProductionShutdownStatus(date, true, reason));
                    markedCount++;
                }
            }
        }
    }

    await Promise.all(updates);
    return { markedCount };
}

```
- src/data/production-plan-data.ts
```ts

"use client";

import { db, productionPlanRef } from "@/lib/firebase";
import { DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PaperRollStockItem, PackingPlanEntry, OrderItem, ProductionShift, RawBoardStockItem, AcRoomPaperStockItem, FulfillPaperInventoryMapping, Order, KettlePlanEntry } from "@/lib/types";
import { get, ref, remove, set, push, update, increment, query, orderByChild, equalTo } from "firebase/database";
import { getOrderByIdFirebase, updateOrderFirebase } from "./firebase-data";
import { getProductionReports } from "./production-reports-data";

const getDryerPlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/dryer`);
const getPress1PlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/press1`);
const getPress2PlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/press2`);
const getPackingPlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/packing`);
const getKettlePlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/kettle`);
const paperRollStockRef = ref(db, 'inventory/paperRollStock');
const acRoomPaperStockRef = ref(db, 'inventory/acRoomPaperStock');
const rawBoardStockRef = ref(db, 'inventory/rawBoardStock');
const fulfillPaperInventoryMappingRef = ref(db, 'fulfillPaperInventoryMapping');

function updateBlockedPaperForPress(updates: Record<string, any>, selectedPapers: Record<string, Record<string, number>>, incrementValue: number) {
    if (!selectedPapers || Object.keys(selectedPapers).length === 0) return;
    
    for (const designName in selectedPapers) {
        const safeDesignName = designName.replace(/[.$#[\]/]/g, '_');
        for (const stockKey in selectedPapers[designName]) {
            const qty = selectedPapers[designName][stockKey];
            if(qty > 0) {
                // For adding a plan, incrementValue is 1 (blocks stock).
                // For deleting a plan, incrementValue is -1 (releases stock).
                updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(qty * incrementValue);
            }
        }
    }
}


// --- Dryer Plan ---

export const calculateWeight = (entry: { quantity?: number; paperSize?: string }): number => {
    if (!entry.quantity || !entry.paperSize) return 0;
    const parts = entry.paperSize.split('x');
    if (parts.length !== 2) return 0;
    const length = parseFloat(parts[0]);
    const width = parseFloat(parts[1]);
    if (isNaN(length) || isNaN(width)) return 0;
    const areaPerPiece = length * width;
    // Round to 2 decimal places to avoid floating point issues
    const weightPerSqFt = 0.00625;
    const totalWeight = entry.quantity * areaPerPiece * weightPerSqFt;
    return Math.round(totalWeight * 100) / 100;
};

export async function addDryerPlanEntry(date: string, entry: Omit<DryerPlanEntry, 'id' | 'createdAt' | 'date'>): Promise<DryerPlanEntry> {
    const dryerPlanRef = getDryerPlanRefForDate(date);
    const newEntryRef = push(dryerPlanRef);
    const newId = newEntryRef.key;
    if (!newId) throw new Error("Failed to generate a new plan entry ID.");

    const newEntry: DryerPlanEntry = {
        ...entry,
        id: newId,
        date: date,
        createdAt: new Date().toISOString(),
    };
    
    // Block the required weight in inventory
    const weightToBlock = calculateWeight(newEntry);
    if (weightToBlock > 0) {
        await updateBlockedWeightForDesign(newEntry.design, weightToBlock, newEntry.width);
    }
    
    await set(newEntryRef, newEntry);
    return newEntry;
}

export async function getDryerPlanEntries(date: string): Promise<DryerPlanEntry[]> {
    const dryerPlanRef = getDryerPlanRefForDate(date);
    try {
        const snapshot = await get(dryerPlanRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const entries = Object.entries(data).map(([id, entryData]) => ({
                ...(entryData as Omit<DryerPlanEntry, 'id'>),
                id
            }));
            // Sort by creation date descending
            return entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        } else {
            return [];
        }
    } catch (error) {
        console.error("Firebase read failed for dryer plan:", error);
        return [];
    }
}

export async function getDryerPlanEntry(date: string, entryId: string): Promise<DryerPlanEntry | null> {
    const entryRef = ref(db, `productionPlan/${date}/dryer/${entryId}`);
    try {
        const snapshot = await get(entryRef);
        if (snapshot.exists()) {
            return snapshot.val() as DryerPlanEntry;
        }
        return null;
    } catch (error) {
        console.error("Firebase read failed for single dryer plan entry:", error);
        return null;
    }
}


export async function deleteDryerPlanEntry(date: string, entryId: string): Promise<void> {
    const entryToDeleteRef = ref(db, `productionPlan/${date}/dryer/${entryId}`);
    const snapshot = await get(entryToDeleteRef);
    if (!snapshot.exists()) {
        console.warn(`Dryer plan entry ${entryId} not found for deletion.`);
        return;
    }
    const entryToDelete: DryerPlanEntry = snapshot.val();
            
    // Revert the blocked weight from inventory
    const weightToRevert = calculateWeight(entryToDelete);
    if (weightToRevert > 0) {
        await updateBlockedWeightForDesign(entryToDelete.design, -weightToRevert, entryToDelete.width);
    }

    // Delete the plan entry
    return remove(entryToDeleteRef);
}


export async function updateDryerPlanEntry(date: string, originalEntry: DryerPlanEntry, newEntryData: Omit<DryerPlanEntry, 'id' | 'createdAt' | 'date'>): Promise<void> {
    const entryToUpdateRef = ref(db, `productionPlan/${date}/dryer/${originalEntry.id}`);

    const originalWeight = calculateWeight(originalEntry);
    const newWeight = calculateWeight(newEntryData);
    const weightDifference = newWeight - originalWeight;

    const designOrWidthChanged = originalEntry.design !== newEntryData.design || originalEntry.width !== newEntryData.width;

    const updates: Promise<any>[] = [];

    if (designOrWidthChanged) {
        updates.push(updateBlockedWeightForDesign(originalEntry.design, -originalWeight, originalEntry.width));
        updates.push(updateBlockedWeightForDesign(newEntryData.design, newWeight, newEntryData.width));
    } else if (weightDifference !== 0) {
        updates.push(updateBlockedWeightForDesign(newEntryData.design, weightDifference, newEntryData.width));
    }

    updates.push(update(entryToUpdateRef, newEntryData));

    await Promise.all(updates);
}


export async function updateBlockedWeightForDesign(designName: string, weightToBlock: number, width: number): Promise<void> {
    const key = `${designName.replace(/[.$#[\]/]/g, '_')}-${width}`;
    const stockRef = ref(db, `inventory/paperRollStock/${key}`);

    const snap = await get(stockRef);
    
    if (snap.exists()) {
        await update(stockRef, { blockedWeight: increment(weightToBlock) });
    } else {
        await set(stockRef, {
            designName: designName,
            width: width,
            totalProcured: 0,
            usedWeight: 0,
            damagedWeight: 0,
            blockedWeight: weightToBlock,
        });
    }
}

const getStockKeyForItem = (item: { boardType: string; thickness: number; size: string; }) => {
    return `${item.boardType}-${String(item.thickness).replace('.', '_')}-${item.size}`;
}

const sanitizeItem = (item: OrderItem): OrderItem => {
    // Firebase RTDB does not allow `undefined` values.
    return {
        ...item,
        laminateFinish: item.laminateFinish || '',
        pvc: item.pvc || '',
        side1Design: item.side1Design || '',
        side2Design: item.side2Design || '',
        orderItemStatus: item.orderItemStatus || '',
        remainingqty: item.remainingqty ?? item.quantity,
        isFulfilledFromStock: item.isFulfilledFromStock || false,
        fulfilledFromStockId: item.fulfilledFromStockId || '',
        weight: item.weight || 0,
        side1Pvc: item.side1Pvc || '',
        side2Pvc: item.side2Pvc || '',
    };
};

const createFulfillmentMapping = async (
    orderId: string, 
    orderItem: OrderItem, 
    planId: string, 
    date: string, 
    machine: 'press1' | 'press2',
    paperAllocations: Record<string, Record<string, number>>
): Promise<void> => {
    const newMappingRef = push(fulfillPaperInventoryMappingRef);
    const mappingId = newMappingRef.key;
    if (!mappingId) throw new Error("Failed to create mapping ID.");
    
    const mapping: FulfillPaperInventoryMapping = {
        mappingId,
        orderId,
        orderItemId: orderItem.id,
        orderItem,
        productionPlanId: planId,
        productionPlanDate: date,
        machine,
        paperAllocations,
        createdAt: new Date().toISOString(),
    };
    
    await set(newMappingRef, mapping);
}

// --- Press 1 Plan ---

export async function addPress1PlanEntry(date: string, entry: Omit<Press1PlanEntry, 'id' | 'createdAt' | 'date'>): Promise<Press1PlanEntry> {
    const press1PlanRef = getPress1PlanRefForDate(date);
    const newEntryRef = push(press1PlanRef);
    const newId = newEntryRef.key;
    if (!newId) {
        throw new Error("Failed to generate a new Press 1 plan entry ID.");
    }
    
    const sanitizedSelectedPaper = Object.entries(entry.selectedPaper || {}).reduce((acc, [key, value]) => {
        acc[key.replace(/[.$#[\]/]/g, '_')] = value;
        return acc;
    }, {} as Record<string, Record<string, number>>);

    const newEntry: Press1PlanEntry = {
        ...entry,
        id: newId,
        date: date,
        createdAt: new Date().toISOString(),
        item: sanitizeItem(entry.item),
        selectedPaper: sanitizedSelectedPaper,
    };
    
    const stockUpdates: Record<string, any> = {};
    if (newEntry.selectedPaper) {
        updateBlockedPaperForPress(stockUpdates, newEntry.selectedPaper, 1);
    }
    
    await Promise.all([
        set(newEntryRef, newEntry),
        createFulfillmentMapping(newEntry.orderId, newEntry.item, newId, date, 'press1', newEntry.selectedPaper || {}),
        Object.keys(stockUpdates).length > 0 ? update(ref(db), stockUpdates) : Promise.resolve(),
    ]);
    
    return newEntry;
}

export async function getPress1PlanEntries(date: string): Promise<Record<string, Press1PlanEntry>> {
    const press1PlanRef = getPress1PlanRefForDate(date);
    try {
        const snapshot = await get(press1PlanRef);
        if (snapshot.exists()) {
            return snapshot.val();
        } else {
            return {};
        }
    } catch (error) {
        console.error("Firebase read failed for Press 1 plan:", error);
        return {};
    }
}

export async function getPress1PlanEntry(date: string, entryId: string): Promise<Press1PlanEntry | null> {
    const entryRef = ref(db, `productionPlan/${date}/press1/${entryId}`);
    try {
        const snapshot = await get(entryRef);
        if (snapshot.exists()) {
            return snapshot.val() as Press1PlanEntry;
        }
        return null;
    } catch (error) {
        console.error("Firebase read failed for single press 1 plan entry:", error);
        return null;
    }
}


export async function findMappingByPlanId(planId: string): Promise<{key: string, mapping: FulfillPaperInventoryMapping} | null> {
    const queryRef = query(fulfillPaperInventoryMappingRef, orderByChild('productionPlanId'), equalTo(planId));
    const snapshot = await get(queryRef);
    if (snapshot.exists()) {
        const mappings = snapshot.val();
        const key = Object.keys(mappings)[0];
        return { key, mapping: mappings[key] };
    }
    return null;
}

export async function deletePress1PlanEntry(date: string, entryId: string): Promise<void> {
    const entryRef = ref(db, `productionPlan/${date}/press1/${entryId}`);
    const snapshot = await get(entryRef);
    if (!snapshot.exists()) {
        throw new Error(`Plan entry ${entryId} not found for deletion.`);
    }
    const entryToDelete: Press1PlanEntry = snapshot.val();
    const stockUpdates: Record<string, any> = {};

    const mappingResult = await findMappingByPlanId(entryId);

    let paperAllocations: Record<string, Record<string, number>> | undefined;
    let orderId: string;
    let orderItemId: string;
    let plannedQuantity: number;

    if (mappingResult) {
        const { key: mappingKey, mapping } = mappingResult;
        paperAllocations = mapping.paperAllocations;
        orderId = mapping.orderId;
        orderItemId = mapping.orderItemId;
        plannedQuantity = mapping.orderItem?.plannedQuantity ?? entryToDelete.plannedQuantity;
        // Mark the mapping for deletion
        stockUpdates[`fulfillPaperInventoryMapping/${mappingKey}`] = null;
    } else {
        // Fallback for older entries without a mapping
        paperAllocations = entryToDelete.selectedPaper;
        orderId = entryToDelete.orderId;
        orderItemId = entryToDelete.item.id!;
        plannedQuantity = entryToDelete.plannedQuantity;
    }
        
    // Revert AC Room paper stock
    if (paperAllocations) {
        updateBlockedPaperForPress(stockUpdates, paperAllocations, -1);
    }

    // Revert order item quantity and status
    const order = await getOrderByIdFirebase(orderId);
    if (order) {
        let itemUpdated = false;
        const updatedItems = order.items.map(item => {
            if (item.id === orderItemId) {
                itemUpdated = true;
                const currentRemaining = typeof item.remainingqty === 'number' ? item.remainingqty : item.quantity;
                const qtyToRevert = typeof plannedQuantity === 'number' ? plannedQuantity : 0;
                
                const newRemainingQty = currentRemaining + qtyToRevert;

                if (isNaN(newRemainingQty)) {
                    console.error("NaN detected in remaining quantity calculation.", { currentRemaining, plannedQuantity });
                    throw new Error("Calculation for remaining quantity resulted in NaN.");
                }

                const newStatus = newRemainingQty >= item.quantity ? 'Draft' : item.orderItemStatus;
                return { ...item, remainingqty: newRemainingQty, orderItemStatus: newStatus };
            }
            return item;
        });

        if (itemUpdated) {
            await updateOrderFirebase(order.id, { items: updatedItems }, order);
        }
    } else {
        console.warn(`Original order ${orderId} not found for item update during plan deletion.`);
    }
    
    // Delete the plan entry itself
    stockUpdates[`productionPlan/${date}/press1/${entryId}`] = null;

    if (Object.keys(stockUpdates).length > 0) {
        await update(ref(db), stockUpdates);
    } else {
        await remove(entryRef);
    }
}

export async function updatePress1PlanEntry(date: string, entryId: string, updates: { plannedQuantity: number; plannedLamination: string; shift?: ProductionShift }): Promise<void> {
    const entryToUpdateRef = ref(db, `productionPlan/${date}/press1/${entryId}`);
    return update(entryToUpdateRef, updates);
}

// --- Press 2 Plan ---

export async function addPress2PlanEntry(date: string, entry: Omit<Press2PlanEntry, 'id' | 'createdAt' | 'date'>): Promise<Press2PlanEntry> {
    const press2PlanRef = getPress2PlanRefForDate(date);
    const newEntryRef = push(press2PlanRef);
    const newId = newEntryRef.key;
    if (!newId) {
        throw new Error("Failed to generate a new Press 2 plan entry ID.");
    }
    
    const sanitizedSelectedPaper = Object.entries(entry.selectedPaper || {}).reduce((acc, [key, value]) => {
        acc[key.replace(/[.$#[\]/]/g, '_')] = value;
        return acc;
    }, {} as Record<string, Record<string, number>>);

    const newEntry: Press2PlanEntry = {
        ...entry,
        id: newId,
        date: date,
        createdAt: new Date().toISOString(),
        item: sanitizeItem(entry.item),
        selectedPaper: sanitizedSelectedPaper,
    };
    
    const stockUpdates: Record<string, any> = {};
    if (newEntry.selectedPaper) {
        updateBlockedPaperForPress(stockUpdates, newEntry.selectedPaper, 1);
    }
    
    await Promise.all([
        set(newEntryRef, newEntry),
        createFulfillmentMapping(newEntry.orderId, newEntry.item, newId, date, 'press2', newEntry.selectedPaper || {}),
        Object.keys(stockUpdates).length > 0 ? update(ref(db), stockUpdates) : Promise.resolve(),
    ]);
    
    return newEntry;
}

export async function getPress2PlanEntries(date: string): Promise<Record<string, Press2PlanEntry>> {
    const press2PlanRef = getPress2PlanRefForDate(date);
    try {
        const snapshot = await get(press2PlanRef);
        if (snapshot.exists()) {
            return snapshot.val();
        } else {
            return {};
        }
    } catch (error) {
        console.error("Firebase read failed for Press 2 plan:", error);
        return {};
    }
}

export async function getPress2PlanEntry(date: string, entryId: string): Promise<Press2PlanEntry | null> {
    const entryRef = ref(db, `productionPlan/${date}/press2/${entryId}`);
    try {
        const snapshot = await get(entryRef);
        if (snapshot.exists()) {
            return snapshot.val() as Press2PlanEntry;
        }
        return null;
    } catch (error) {
        console.error("Firebase read failed for single press 2 plan entry:", error);
        return null;
    }
}


export async function deletePress2PlanEntry(date: string, entryId: string): Promise<void> {
    const entryRef = ref(db, `productionPlan/${date}/press2/${entryId}`);
    const snapshot = await get(entryRef);
    if (!snapshot.exists()) {
        throw new Error(`Plan entry ${entryId} not found for deletion.`);
    }
    const entryToDelete: Press2PlanEntry = snapshot.val();
    const stockUpdates: Record<string, any> = {};

    const mappingResult = await findMappingByPlanId(entryId);

    let paperAllocations: Record<string, Record<string, number>> | undefined;
    let orderId: string;
    let orderItemId: string;
    let plannedQuantity: number;

    if (mappingResult) {
        const { key: mappingKey, mapping } = mappingResult;
        paperAllocations = mapping.paperAllocations;
        orderId = mapping.orderId;
        orderItemId = mapping.orderItemId;
        plannedQuantity = mapping.orderItem?.plannedQuantity ?? entryToDelete.plannedQuantity;
        // Mark the mapping for deletion
        stockUpdates[`fulfillPaperInventoryMapping/${mappingKey}`] = null;
    } else {
        // Fallback for older entries without a mapping
        paperAllocations = entryToDelete.selectedPaper;
        orderId = entryToDelete.orderId;
        orderItemId = entryToDelete.item.id!;
        plannedQuantity = entryToDelete.plannedQuantity;
    }
        
    // Revert AC Room paper stock
    if (paperAllocations) {
        updateBlockedPaperForPress(stockUpdates, paperAllocations, -1);
    }

    // Revert order item quantity and status
    const order = await getOrderByIdFirebase(orderId);
    if (order) {
        let itemUpdated = false;
        const updatedItems = order.items.map(item => {
            if (item.id === orderItemId) {
                itemUpdated = true;
                const currentRemaining = typeof item.remainingqty === 'number' ? item.remainingqty : item.quantity;
                const qtyToRevert = typeof plannedQuantity === 'number' ? plannedQuantity : 0;
                
                const newRemainingQty = currentRemaining + qtyToRevert;

                if (isNaN(newRemainingQty)) {
                    console.error("NaN detected in remaining quantity calculation.", { currentRemaining, plannedQuantity });
                    throw new Error("Calculation for remaining quantity resulted in NaN.");
                }
                
                const newStatus = newRemainingQty >= item.quantity ? 'Draft' : item.orderItemStatus;
                return { ...item, remainingqty: newRemainingQty, orderItemStatus: newStatus };
            }
            return item;
        });

        if (itemUpdated) {
            await updateOrderFirebase(order.id, { items: updatedItems }, order);
        }
    } else {
        console.warn(`Original order ${orderId} not found for item update during plan deletion.`);
    }
    
    // Delete the plan entry itself
    stockUpdates[`productionPlan/${date}/press2/${entryId}`] = null;

    if (Object.keys(stockUpdates).length > 0) {
        await update(ref(db), stockUpdates);
    } else {
        await remove(entryRef);
    }
}

export async function updatePress2PlanEntry(date: string, entryId: string, updates: { plannedQuantity: number; plannedLamination: string; shift?: ProductionShift }): Promise<void> {
    const entryToUpdateRef = ref(db, `productionPlan/${date}/press2/${entryId}`);
    return update(entryToUpdateRef, updates);
}

// --- Kettle Plan ---
export async function addKettlePlanEntry(date: string, entry: Omit<KettlePlanEntry, 'id' | 'createdAt' | 'date'>): Promise<KettlePlanEntry> {
    const kettlePlanRef = getKettlePlanRefForDate(date);
    const newEntryRef = push(kettlePlanRef);
    const newId = newEntryRef.key;
    if (!newId) throw new Error("Failed to generate a new Kettle plan entry ID.");
    
    const newEntry: KettlePlanEntry = {
        ...entry,
        id: newId,
        date: date,
        createdAt: new Date().toISOString(),
    };
    
    await set(newEntryRef, newEntry);
    return newEntry;
}

export async function getKettlePlanEntries(date: string): Promise<KettlePlanEntry[]> {
    const kettlePlanRef = getKettlePlanRefForDate(date);
    try {
        const snapshot = await get(kettlePlanRef);
        if (snapshot.exists()) {
            return Object.values(snapshot.val());
        }
        return [];
    } catch (error) {
        console.error("Firebase read failed for kettle plan:", error);
        return [];
    }
}

export async function updateKettlePlanEntry(date: string, entryId: string, updates: Partial<Omit<KettlePlanEntry, 'id' | 'createdAt' | 'date'>>): Promise<void> {
    const entryRef = ref(db, `productionPlan/${date}/kettle/${entryId}`);
    return update(entryRef, updates);
}

export async function deleteKettlePlanEntry(date: string, entryId: string): Promise<void> {
    const entryRef = ref(db, `productionPlan/${date}/kettle/${entryId}`);
    return remove(entryRef);
}


// --- Packing Plan ---

export async function addPackingPlanEntry(date: string, entry: Omit<PackingPlanEntry, 'id' | 'createdAt' | 'date'>): Promise<PackingPlanEntry> {
    const packingPlanRef = getPackingPlanRefForDate(date);
    
    // If not, create a new entry
    const newEntryRef = push(packingPlanRef);
    const newId = newEntryRef.key;
    if (!newId) throw new Error("Failed to generate a new Packing plan entry ID.");
    
    const newEntry: PackingPlanEntry = {
        ...entry,
        id: newId,
        date: date,
        createdAt: new Date().toISOString(),
        item: sanitizeItem(entry.item),
    };
    
    await set(newEntryRef, newEntry);
    return newEntry;
}

export async function updatePackingPlanEntry(date: string, entryId: string, updates: Partial<Omit<PackingPlanEntry, 'id'| 'createdAt' | 'date'>>): Promise<PackingPlanEntry> {
    const entryRef = ref(db, `productionPlan/${date}/packing/${entryId}`);
    await update(entryRef, updates);
    const snapshot = await get(entryRef);
    return snapshot.val();
}


export async function getPackingPlanEntries(date: string): Promise<PackingPlanEntry[]> {
    const packingPlanRef = getPackingPlanRefForDate(date);
    try {
        const snapshot = await get(packingPlanRef);
        if (snapshot.exists()) {
            return Object.values(snapshot.val());
        }
        return [];
    } catch (error) {
        console.error("Firebase read failed for Packing plan:", error);
        return [];
    }
}

export async function getPackingPlanEntry(date: string, entryId: string): Promise<PackingPlanEntry | null> {
    const entryRef = ref(db, `productionPlan/${date}/packing/${entryId}`);
    try {
        const snapshot = await get(entryRef);
        if (snapshot.exists()) {
            return snapshot.val() as PackingPlanEntry;
        }
        return null;
    } catch (error) {
        console.error("Firebase read failed for single packing plan entry:", error);
        return null;
    }
}


export async function deletePackingPlanEntry(date: string, entryId: string): Promise<void> {
    const entryToDeleteRef = ref(db, `productionPlan/${date}/packing/${entryId}`);
    return remove(entryToDeleteRef);
}

// --- General ---

export async function getProductionPlanDates(): Promise<Record<string, boolean>> {
    try {
        const snapshot = await get(productionPlanRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const datesWithPlans: Record<string, boolean> = {};
            Object.keys(data).forEach(dateStr => {
                const dayData = data[dateStr];
                // Check if any machine has entries for that day
                if (
                    (dayData.dryer && Object.keys(dayData.dryer).length > 0) ||
                    (dayData.press1 && Object.keys(dayData.press1).length > 0) ||
                    (dayData.press2 && Object.keys(dayData.press2).length > 0) ||
                    (dayData.kettle && Object.keys(dayData.kettle).length > 0) ||
                    (dayData.packing && Object.keys(dayData.packing).length > 0) ||
                    (dayData.attachments && Object.keys(dayData.attachments).length > 0)
                ) {
                    datesWithPlans[dateStr] = true;
                }
            });
            return datesWithPlans;
        }
        return {};
    } catch (error) {
        console.error("Firebase: Could not fetch production plan dates", error);
        return {};
    }
}

export async function freezeDay(dateString: string): Promise<void> {
    const reportRef = ref(db, `production-reports/${dateString}`);
    const reportsSnapshot = await get(reportRef);
    const dailyReports = reportsSnapshot.exists() ? reportsSnapshot.val() : {};

    const updates: Record<string, any> = {};

    updates[`productionPlan/${dateString}/isFrozen`] = true;
    updates[`production-reports/${dateString}/isFrozen`] = true;

    // Dryer: Release blocked paper roll stock for unproduced items
    const dryerEntriesSnapshot = await get(getDryerPlanRefForDate(dateString));
    if (dryerEntriesSnapshot.exists()) {
        const dryerEntries: Record<string, DryerPlanEntry> = dryerEntriesSnapshot.val();
        for (const entryId in dryerEntries) {
            const report = dailyReports.dryer?.[entryId];
            const producedQty = report?.producedQty || 0;
            const entry = dryerEntries[entryId];
            const unproducedQty = entry.quantity - producedQty;

            if (unproducedQty > 0) {
                const weightToRelease = calculateWeight({ quantity: unproducedQty, paperSize: entry.paperSize });
                if (weightToRelease > 0) {
                    const key = `${entry.design.replace(/[.$#[\]/]/g, '_')}-${entry.width}`;
                    updates[`inventory/paperRollStock/${key}/blockedWeight`] = increment(-weightToRelease);
                }
            }
        }
    }

    // Press 1 & 2: Release blocked AC-Room paper for unproduced quantities
    const press1EntriesSnapshot = await get(getPress1PlanRefForDate(dateString));
    if (press1EntriesSnapshot.exists()) {
        const press1Entries: Record<string, Press1PlanEntry> = press1EntriesSnapshot.val();
        for (const entryId in press1Entries) {
            const entry = press1Entries[entryId];
            const report = dailyReports.press1?.[entryId];
            const producedQty = report?.producedQty || 0;
            const unproducedQty = entry.plannedQuantity - producedQty;

            if (unproducedQty > 0) {
                const mappingResult = await findMappingByPlanId(entryId);
                if (mappingResult?.mapping.paperAllocations) {
                    const paperRequirementRatio = unproducedQty / entry.plannedQuantity;
                    const paperToRelease = Object.entries(mappingResult.mapping.paperAllocations).reduce((acc, [design, stockMap]) => {
                        for (const stockKey in stockMap) {
                            acc[stockKey] = (acc[stockKey] || 0) + (stockMap[stockKey] * paperRequirementRatio);
                        }
                        return acc;
                    }, {} as Record<string, number>);

                    for (const stockKey in paperToRelease) {
                        updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(-paperToRelease[stockKey]);
                    }
                }
            }
        }
    }

    const press2EntriesSnapshot = await get(getPress2PlanRefForDate(dateString));
    if (press2EntriesSnapshot.exists()) {
        const press2Entries: Record<string, Press2PlanEntry> = press2EntriesSnapshot.val();
        for (const entryId in press2Entries) {
            const entry = press2Entries[entryId];
            const report = dailyReports.press2?.[entryId];
            const producedQty = report?.producedQty || 0;
            const unproducedQty = entry.plannedQuantity - producedQty;
            
            if (unproducedQty > 0) {
                const mappingResult = await findMappingByPlanId(entryId);
                 if (mappingResult?.mapping.paperAllocations) {
                    const paperRequirementRatio = unproducedQty / entry.plannedQuantity;
                    const paperToRelease = Object.entries(mappingResult.mapping.paperAllocations).reduce((acc, [design, stockMap]) => {
                        for (const stockKey in stockMap) {
                            acc[stockKey] = (acc[stockKey] || 0) + (stockMap[stockKey] * paperRequirementRatio);
                        }
                        return acc;
                    }, {} as Record<string, number>);
                    
                    for (const stockKey in paperToRelease) {
                        updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(-paperToRelease[stockKey]);
                    }
                }
            }
        }
    }
    
    return update(ref(db), updates);
}


export async function unfreezeDay(dateString: string): Promise<void> {
    const updates: Record<string, any> = {};
    updates[`productionPlan/${dateString}/isFrozen`] = null;
    updates[`production-reports/${dateString}/isFrozen`] = null;
    return update(ref(db), updates);
}

```
- src/lib/firebase.ts
```ts


// @ts-nocheck
import { initializeApp, getApp, getApps } from "firebase/app";
import { getDatabase, ref } from "firebase/database";
import { getStorage } from "firebase/storage";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
    projectId: "juordermanagement",
    appId: "1:17922625383:web:2e1494fd84054c9e89a9c2",
    storageBucket: "gs://juordermanagement.firebasestorage.app",
    apiKey: "AIzaSyAzwtwQ27qwr497NXSNflpWcusXUznoR3I",
    authDomain: "juordermanagement.firebaseapp.com",
    measurementId: "G-WH2MD49058",
    messagingSenderId: "17922625383",
    databaseURL: "https://juordermanagement-default-rtdb.firebaseio.com",
};

// Initialize Firebase
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const db = getDatabase(app);
const storage = getStorage(app);
const auth = getAuth(app);
const productionPlanRef = ref(db, 'productionPlan');


export { db, storage, auth, productionPlanRef };

```