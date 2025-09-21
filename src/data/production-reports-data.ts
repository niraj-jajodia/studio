

// @ts-nocheck
import { db, storage, productionPlanRef } from "@/lib/firebase";
import { get, ref, remove, set, update, increment, query, orderByChild, equalTo, onValue, push } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";
import { format, parse, parseISO, getDay, isBefore, eachDayOfInterval, isAfter, startOfDay } from "date-fns";
import type { ProductionReportEntry, DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PackingPlanEntry, ReadyBoardStockItem, Order, OrderItem, FulfillInventoryMapping, KettlePlanEntry, ReportChemicalUsage, PlanAttachment, ProductConfig } from "@/lib/types";
import { addReadyBoardStock, updateReadyBoardStockQuantity, deleteReadyBoardStock, findOrCreateGenericReadyStock, incrementReadyBoardStockQuantity, getStockKeyForRawBoardItem, createStockKey, getPaperRollStock, getAcRoomPaperStock } from "./inventory-data";
import { calculateWeight, findMappingByPlanId, getProductionPlanEntries } from "./production-plan-data";
import { getProductConfig, getOrderByIdFirebase, updateOrderFirebase } from "./firebase-data";
import { getDryerPlanEntry, getPress1PlanEntry, getPress2PlanEntry, getPackingPlanEntry } from "./production-plan-data";


const productionReportsRef = ref(db, 'production-reports');
const fulfillInventoryMappingRef = ref(db, 'fulfillInventoryMapping');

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

    const { report: _report, ...cleanPlanEntry } = planEntry || {};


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

        if (producedQtyDiff !== 0) {
            const isStockCustomer = pressPlan.customerName?.toLowerCase() === 'stock';

            if (isStockCustomer) {
                const stockId = await findOrCreateGenericReadyStock(pressPlan.item);
                updates[`inventory/readyBoardStock/${stockId}/readyQuantity`] = increment(producedQtyDiff);
            } else {
                const order = await getOrderByIdFirebase(pressPlan.orderId);
                if (!order) throw new Error(`Order ${pressPlan.orderId} not found, cannot file report.`);
                
                const planItemSpec = pressPlan.item;
                const orderItem = order.items.find(i => 
                     i.boardType === planItemSpec.boardType &&
                     i.thickness === planItemSpec.thickness &&
                     i.size === planItemSpec.size &&
                     i.lamination === planItemSpec.lamination &&
                     i.side1Design === planItemSpec.side1Design
                );
                
                if (!orderItem || !orderItem.id) {
                     throw new Error(`Could not find a valid item ID for order ${pressPlan.orderId}. The plan may be out of date.`);
                }

                const mappingQuery = query(fulfillInventoryMappingRef, orderByChild('orderItemId'), equalTo(orderItem.id));
                const mappingSnapshot = await get(mappingQuery);
                let mapping: FulfillInventoryMapping | null = null;
                let mappingKey: string | null = null;
                if (mappingSnapshot.exists()) {
                    const mappings = mappingSnapshot.val();
                    mappingKey = Object.keys(mappings).find(key => mappings[key].orderId === pressPlan.orderId) || null;
                    if(mappingKey) mapping = mappings[mappingKey];
                }
                
                let readyBoardStockId: string | null = existingReport?.readyBoardStockId || mapping?.fulfilledRecordId || null;

                if (existingReport && producedQtyDiff < 0) { // Quantity is being reduced
                    const reduction = Math.abs(producedQtyDiff);
                    const excessMappingQuery = query(fulfillInventoryMappingRef, orderByChild('sourceStockItem/orderItemId'), equalTo(orderItem.id));
                    const excessMappingSnapshot = await get(excessMappingQuery);
                    
                    let reducedFromExcess = 0;
                    if (excessMappingSnapshot.exists()) {
                        const excessMappings = excessMappingSnapshot.val();
                        for (const excessKey in excessMappings) {
                            const excessMapping = excessMappings[excessKey];
                            if (excessMapping.isExcess) {
                                const genericStockId = excessMapping.fulfilledRecordId;
                                const amountToPull = Math.min(reduction - reducedFromExcess, excessMapping.fulfilledQuantity);
                                if(amountToPull > 0) {
                                    updates[`inventory/readyBoardStock/${genericStockId}/readyQuantity`] = increment(-amountToPull);
                                    updates[`fulfillInventoryMapping/${excessKey}/fulfilledQuantity`] = increment(-amountToPull);
                                    reducedFromExcess += amountToPull;
                                }
                                if (reducedFromExcess >= reduction) break;
                            }
                        }
                    }
                    const remainingReduction = reduction - reducedFromExcess;
                    if (remainingReduction > 0 && readyBoardStockId) {
                         updates[`inventory/readyBoardStock/${readyBoardStockId}/readyQuantity`] = increment(-remainingReduction);
                    }

                } else if (producedQtyDiff > 0) { // Quantity is being added
                    const readyStockItemRef = readyBoardStockId ? ref(db, `inventory/readyBoardStock/${readyBoardStockId}`) : null;
                    const readyStockSnapshot = readyStockItemRef ? await get(readyStockItemRef) : null;
                    const existingReadyQty = readyStockSnapshot && readyStockSnapshot.exists() ? readyStockSnapshot.val().readyQuantity : 0;
                    const newTotalReadyQty = existingReadyQty + producedQtyDiff;
                    
                    let finalOrderSpecificQty = newTotalReadyQty;
                    let excessQuantity = 0;
                    
                    if (newTotalReadyQty > orderItem.quantity) {
                        excessQuantity = newTotalReadyQty - orderItem.quantity;
                        finalOrderSpecificQty = orderItem.quantity;
                    }
                    
                    if (readyBoardStockId) {
                         // Update existing ready stock record
                        updates[`inventory/readyBoardStock/${readyBoardStockId}/readyQuantity`] = finalOrderSpecificQty;
                    } else {
                        // Create a new ready stock record
                        const newItemRef = push(ref(db, 'inventory/readyBoardStock'));
                        readyBoardStockId = newItemRef.key!;
                        const { report: _r, ...cleanExistingPlanEntry } = existingReport?.planEntry || {};

                        const newStockItem: ReadyBoardStockItem = { 
                            id: readyBoardStockId, orderId: pressPlan.orderId, orderItemId: orderItem.id, customerName: pressPlan.customerName,
                            boardType: pressPlan.item.boardType, thickness: pressPlan.item.thickness, size: pressPlan.item.size, lamination: pressPlan.item.lamination,
                            laminateFinish: pressPlan.item.laminateFinish, side1Design: pressPlan.item.side1Design, side2Design: pressPlan.item.side2Design,
                            pvc: pressPlan.item.pvc, readyQuantity: finalOrderSpecificQty, orderQuantity: orderItem.quantity, createdAt: new Date().toISOString(),
                        };
                        updates[`inventory/readyBoardStock/${readyBoardStockId}`] = newStockItem;
                        
                        // Create the mapping record for this new item
                        const newMappingRef = push(fulfillInventoryMappingRef);
                        updates[`fulfillInventoryMapping/${newMappingRef.key}`] = { 
                            fulfillmentId: newMappingRef.key, orderId: pressPlan.orderId, orderItemId: orderItem.id,
                            timestamp: new Date().toISOString(), fulfilledQuantity: 0, 
                            sourceStockItem: { id: 'production', orderItemId: orderItem.id, ...orderItem},
                            fulfilledRecordId: readyBoardStockId,
                            planEntry: cleanExistingPlanEntry,
                        };
                    }
                    
                    if (excessQuantity > 0) {
                        const genericStockId = await findOrCreateGenericReadyStock(orderItem);
                        updates[`inventory/readyBoardStock/${genericStockId}/readyQuantity`] = increment(excessQuantity);
                        
                        const newExcessMappingRef = push(fulfillInventoryMappingRef);
                        const { report: _r, ...cleanExistingPlanEntry } = existingReport?.planEntry || {};
                        const { report: __r, ...cleanCurrentPlanEntry } = planEntry || {};
                        const planEntryForMapping = Object.keys(cleanExistingPlanEntry).length > 0 ? cleanExistingPlanEntry : cleanCurrentPlanEntry;
                        
                        updates[`fulfillInventoryMapping/${newExcessMappingRef.key}`] = {
                            fulfillmentId: newExcessMappingRef.key,
                            orderId: order.id,
                            orderItemId: orderItem.id,
                            timestamp: new Date().toISOString(),
                            fulfilledQuantity: excessQuantity,
                            isExcess: true,
                            sourceStockItem: { id: 'production-excess', orderItemId: orderItem.id, ...orderItem},
                            fulfilledRecordId: genericStockId,
                            planEntry: planEntryForMapping
                        };
                    }
                     newReportData.readyBoardStockId = readyBoardStockId;
                }

               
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
                            const readyBoardStockId = Object.keys(stockItems).find(key => stockItems[key].orderId === packingPlan.orderId) || null;
                            
                            if (readyBoardStockId) {
                                let finalPvcStatus = 'No PVC';
                                if (packingPlan.side1Pvc && packingPlan.side2Pvc) {
                                    finalPvcStatus = 'Both Side PVC';
                                } else if (packingPlan.side1Pvc || packingPlan.side2Pvc) {
                                    finalPvcStatus = 'One Side PVC';
                                }
                                updates[`inventory/readyBoardStock/${readyBoardStockId}/pvc`] = finalPvcStatus;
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
        
        // Revert Ready Board Stock
        if (producedQty > 0 && reportToDelete.readyBoardStockId) {
            updates[`inventory/readyBoardStock/${reportToDelete.readyBoardStockId}/readyQuantity`] = increment(-producedQty);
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

export async function markUnreportedDaysAsShutdown(): Promise<{ markedCount: number }> {
    const planDatesSnapshot = await get(productionPlanRef);
    const planDates = planDatesSnapshot.exists() ? planDatesSnapshot.val() : {};

    let markedCount = 0;
    const updates: Record<string, any> = {};

    const startDate = new Date('2023-10-01');
    const today = startOfDay(new Date());

    const datesToCheck = eachDayOfInterval({ start: startDate, end: today });

    for (const date of datesToCheck) {
        const dateString = format(date, 'yyyy-MM-dd');
        
        if (!planDates[dateString]) {
            const dayOfWeek = getDay(date); // 0 = Sunday, 1 = Monday
            const reason = dayOfWeek === 1 ? "Holiday" : "Shut Down";
            updates[`production-reports/${dateString}/status`] = 'shutdown';
            updates[`production-reports/${dateString}/shutdownReason`] = reason;
            updates[`production-reports/${dateString}/isFrozen`] = true;
            updates[`productionPlan/${dateString}/isFrozen`] = true;
            markedCount++;
        }
    }

    if (Object.keys(updates).length > 0) {
        await update(ref(db), updates);
    }

    return { markedCount };
}
