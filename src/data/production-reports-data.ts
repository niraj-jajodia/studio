

"use client";

import { db, storage } from "@/lib/firebase";
import { get, ref, remove, set, update, increment, query, orderByChild, equalTo, push } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";
import { format, parse, parseISO } from "date-fns";
import type { ProductionReportEntry, DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PackingPlanEntry, ReadyBoardStockItem, Order, OrderItem, FulfillPaperInventoryMapping, KettlePlanEntry, ReportChemicalUsage, PlanAttachment, AcRoomPaperStockItem, ProductConfig } from "@/lib/types";
import { addReadyBoardStock, updateReadyBoardStockQuantity, deleteReadyBoardStock, findOrCreateGenericReadyStock, incrementReadyBoardStockQuantity, getStockKeyForRawBoardItem, createStockKey, getPaperRollStock, getAcRoomPaperStock } from "./inventory-data";
import { calculateWeight, findMappingByPlanId } from "./production-plan-data";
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
    machineType: 'dryer' | 'press',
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

    if (machineType === 'dryer') {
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

            // Update inventory
            const paperRollKey = `${row['Design Name'].replace(/[.$#[\]/]/g, '_')}-${row['Width']}`;
            allUpdates[`inventory/paperRollStock/${paperRollKey}/usedWeight`] = increment(reportEntry.paperUsed || 0);
            allUpdates[`inventory/paperRollStock/${paperRollKey}/damagedWeight`] = increment(reportEntry.paperWastage || 0);
            const acRoomStockKey = createStockKey(row['Design Name'], row['Paper Size']);
            allUpdates[`inventory/acRoomPaperStock/${acRoomStockKey}/quantity`] = increment(reportEntry.producedQty || 0);
            
            setProgress({ processed: i + 1, total: dataRows.length });
        }

    } else if (machineType === 'press') {
        const productConfig = await getProductConfig();
        const readyStockSnapshot = await get(query(ref(db, 'inventory/readyBoardStock'), orderByChild('orderId'), equalTo('Stock')));
        const genericStockItems: Record<string, ReadyBoardStockItem> = readyStockSnapshot.exists() ? readyStockSnapshot.val() : {};
        
        const genericStockMap = new Map<string, string>(); // specKey -> stockId
        for(const id in genericStockItems) {
            const item = genericStockItems[id];
            const specKey = `${item.boardType}-${item.thickness}-${item.size}-${item.lamination}-${item.laminateFinish || ''}-${item.pvc || ''}-${item.side1Design || ''}-${item.side2Design || ''}`;
            genericStockMap.set(specKey, id);
        }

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

            // Update Inventory (optimized)
            const specKey = `${itemSpec.boardType}-${itemSpec.thickness}-${itemSpec.size}-${itemSpec.lamination}-${itemSpec.laminateFinish || ''}-${itemSpec.pvc || ''}-${itemSpec.side1Design || ''}-${itemSpec.side2Design || ''}`;
            let genericStockId = genericStockMap.get(specKey);

            if (!genericStockId) {
                const newStockRef = push(ref(db, 'inventory/readyBoardStock'));
                genericStockId = newStockRef.key!;
                genericStockMap.set(specKey, genericStockId); // Cache it for next rows
                const newStockItem: ReadyBoardStockItem = {
                    ...itemSpec,
                    id: genericStockId,
                    orderId: 'Stock',
                    readyQuantity: 0,
                    orderQuantity: 0,
                    createdAt: new Date().toISOString(),
                };
                allUpdates[`inventory/readyBoardStock/${genericStockId}`] = newStockItem;
            }
            
            allUpdates[`inventory/readyBoardStock/${genericStockId}/readyQuantity`] = increment(reportEntry.producedQty || 0);
            
            const rawBoardKey = getStockKeyForRawBoardItem(itemSpec);
            allUpdates[`inventory/rawBoardStock/${rawBoardKey}/totalReady`] = increment(reportEntry.producedQty || 0);
            allUpdates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(reportEntry.bGradeQty || 0);
            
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