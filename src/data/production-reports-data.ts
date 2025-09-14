
import { db, storage } from "@/lib/firebase";
import { get, ref, remove, set, update, increment, query, orderByChild, equalTo, push } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";
import { format } from "date-fns";
import type { ProductionReportEntry, DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PackingPlanEntry, ReadyBoardStockItem, Order, OrderItem, FulfillPaperInventoryMapping, KettlePlanEntry, ReportChemicalUsage, PlanAttachment } from "@/lib/types";
import { addReadyBoardStock, updateReadyBoardStockQuantity, deleteReadyBoardStock, findOrCreateGenericReadyStock, incrementReadyBoardStockQuantity, getStockKeyForRawBoardItem } from "./inventory-data";
import { getPaperRollStock, calculateWeight } from "./production-plan-data";
import { getDryerPlanEntry, getPress1PlanEntry, getPress2PlanEntry, getPackingPlanEntry, getKettlePlanEntries, findMappingByPlanId } from "./production-plan-data";
import { getOrderByIdFirebase, updateOrderFirebase } from "./firebase-data";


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

    const newReportData: ProductionReportEntry = {
        ...existingReport,
        id: planId,
        planId: planId,
        ...data,
        updatedAt: now,
        createdAt: existingReport?.createdAt || now,
        planEntry: planEntry
    };
    updates[`production-reports/${date}/${machine}/${planId}`] = newReportData;
    
    // --- INVENTORY LOGIC ---
    if (machine === 'dryer') {
        const dryerPlan = planEntry as DryerPlanEntry;
        const oldPaperUsed = existingReport?.paperUsed || 0;
        const oldPaperWastage = existingReport?.paperWastage || 0;
        const newPaperUsed = data.paperUsed || 0;
        const newPaperWastage = data.paperWastage || 0;
        
        const usedDiff = newPaperUsed - oldPaperUsed;
        const wastageDiff = newPaperWastage - oldPaperWastage;
        
        const key = `${dryerPlan.design.replace(/[.$#[\]/]/g, '_')}-${dryerPlan.width}`;
        
        // This is the first report, so release the blocked amount
        if (!existingReport) {
            const blockedWeight = calculateWeight(dryerPlan);
            updates[`inventory/paperRollStock/${key}/blockedWeight`] = increment(-blockedWeight);
        }

        if (usedDiff !== 0) {
            updates[`inventory/paperRollStock/${key}/usedWeight`] = increment(usedDiff);
        }
        if (wastageDiff !== 0) {
             updates[`inventory/paperRollStock/${key}/damagedWeight`] = increment(wastageDiff);
        }
        
        // Also update ready board stock for plain boards
        if (dryerPlan.paperSize.toLowerCase().includes('plain')) {
             const readyStockKey = getStockKeyForRawBoardItem({
                boardType: 'Plain Board',
                thickness: Number(dryerPlan.design.split(' ')[0]),
                size: dryerPlan.paperSize,
            });
            const qtyDiff = (data.producedQty || 0) - (existingReport?.producedQty || 0);
             if (qtyDiff !== 0) {
                updates[`inventory/readyBoardStock/${readyStockKey}/orderId`] = 'Stock';
                updates[`inventory/readyBoardStock/${readyStockKey}/readyQuantity`] = increment(qtyDiff);
            }
        }

    } else if (machine === 'press1' || machine === 'press2' || machine === 'packing') {
        const pressPlan = planEntry as Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;
        const oldQty = existingReport?.producedQty || 0;
        const newQty = data.producedQty || 0;
        const qtyDiff = newQty - oldQty;
        
        if (qtyDiff !== 0) {
            // Create/update the order-specific ready board stock item
            const q = query(ref(db, 'inventory/readyBoardStock'), orderByChild('orderItemId'), equalTo(pressPlan.item.id!));
            const snapshot = await get(q);
            
            let readyStockId: string | null = null;
            if (snapshot.exists()) {
                const stockItems = snapshot.val();
                readyStockId = Object.keys(stockItems).find(key => stockItems[key].orderId === pressPlan.orderId) || null;
            }

            if (readyStockId) {
                updates[`inventory/readyBoardStock/${readyStockId}/readyQuantity`] = increment(qtyDiff);
            } else {
                const newItemRef = push(ref(db, 'inventory/readyBoardStock'));
                readyStockId = newItemRef.key!;
                const newStockItem: ReadyBoardStockItem = {
                    id: readyStockId,
                    orderId: pressPlan.orderId,
                    orderItemId: pressPlan.item.id!,
                    customerName: pressPlan.customerName,
                    boardType: pressPlan.item.boardType,
                    thickness: pressPlan.item.thickness,
                    size: pressPlan.item.size,
                    lamination: pressPlan.item.lamination,
                    laminateFinish: pressPlan.item.laminateFinish,
                    side1Design: pressPlan.item.side1Design,
                    side2Design: pressPlan.item.side2Design,
                    pvc: pressPlan.item.pvc,
                    readyQuantity: newQty,
                    orderQuantity: pressPlan.item.quantity,
                    createdAt: new Date().toISOString(),
                };
                updates[`inventory/readyBoardStock/${readyStockId}`] = newStockItem;
                updates[`production-reports/${date}/${machine}/${planId}/readyBoardStockId`] = readyStockId;
            }
        }
        
         if (qtyDiff !== 0 && (machine === 'press1' || machine === 'press2')) {
            const paperPlan = pressPlan as Press1PlanEntry | Press2PlanEntry;
            const mappingResult = await findMappingByPlanId(planId);
            
            const paperAllocations = mappingResult ? mappingResult.mapping.paperAllocations : paperPlan.selectedPaper;
            
            if (paperAllocations) {
                for (const designName in paperAllocations) {
                    for (const stockKey in paperAllocations[designName]) {
                        const plannedPaperQty = paperAllocations[designName][stockKey];
                        const paperQtyPerBoard = plannedPaperQty / pressPlan.plannedQuantity;
                        const paperQtyDiff = qtyDiff * paperQtyPerBoard;

                        // This is the first report being filed for this plan item
                        if (!existingReport) {
                            // Unblock the originally planned amount
                            const initialBlockedAmount = plannedPaperQty;
                            updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(-initialBlockedAmount);
                            
                            // Consume the actual amount used
                            const actualConsumedAmount = newQty * paperQtyPerBoard;
                            updates[`inventory/acRoomPaperStock/${stockKey}/quantity`] = increment(-actualConsumedAmount);
                        } else {
                            // This is an edit of an existing report, only adjust consumption
                            updates[`inventory/acRoomPaperStock/${stockKey}/quantity`] = increment(-paperQtyDiff);
                        }
                    }
                }
            }
        }


        // Update B-Grade stock for press and packing
        const oldBGrade = existingReport?.bGradeQty || 0;
        const newBGrade = data.bGradeQty || 0;
        const bGradeDiff = newBGrade - oldBGrade;
        if (bGradeDiff !== 0) {
            const rawBoardKey = getStockKeyForRawBoardItem(pressPlan.item);
            updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(bGradeDiff);
        }
        
    } else if (machine === 'kettle') {
        const oldQty = existingReport?.producedQty || 0;
        const newQty = data.producedQty || 0;
        const qtyDiff = newQty - oldQty;
        
        const oldChemicals = existingReport?.chemicalsUsed || [];
        const newChemicals = data.chemicalsUsed || [];
        
        const allChemicalKeys = new Set([...oldChemicals.map(c => c.chemicalName), ...newChemicals.map(c => c.chemicalName)]);
        
        allChemicalKeys.forEach(chemName => {
            const oldChem = oldChemicals.find(c => c.chemicalName === chemName);
            const newChem = newChemicals.find(c => c.chemicalName === chemName);
            const weightDiff = (newChem?.weight || 0) - (oldChem?.weight || 0);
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
    
    return update(ref(db), updates);
}

export async function deleteProductionReportEntry(date: string, machine: MachineType, planId: string): Promise<void> {
    const reportRef = ref(db, `production-reports/${date}/${machine}/${planId}`);
    const snapshot = await get(reportRef);
    if (!snapshot.exists()) return;
    
    const reportToDelete: ProductionReportEntry = snapshot.val();
    const updates: Record<string, any> = {};
    updates[`production-reports/${date}/${machine}/${planId}`] = null;

    if (machine === 'dryer') {
        const used = reportToDelete.paperUsed || 0;
        const wastage = reportToDelete.paperWastage || 0;
        const totalRevert = used + wastage;

        if (totalRevert > 0) {
            const dryerPlan = reportToDelete.planEntry as DryerPlanEntry;
            const key = `${dryerPlan.design.replace(/[.$#[\]/]/g, '_')}-${dryerPlan.width}`;
            updates[`inventory/paperRollStock/${key}/usedWeight`] = increment(-used);
            updates[`inventory/paperRollStock/${key}/damagedWeight`] = increment(-wastage);
        }

    } else if (machine === 'press1' || machine === 'press2' || machine === 'packing') {
        const pressPlan = reportToDelete.planEntry as Press1PlanEntry | Press2PlanEntry | PackingPlanEntry;
        const producedQty = reportToDelete.producedQty || 0;
        const bGradeQty = reportToDelete.bGradeQty || 0;

        // Revert Ready Board Stock
        if (reportToDelete.readyBoardStockId && producedQty > 0) {
            updates[`inventory/readyBoardStock/${reportToDelete.readyBoardStockId}/readyQuantity`] = increment(-producedQty);
        }

        // Revert B-Grade Stock
        if (bGradeQty > 0) {
            const rawBoardKey = getStockKeyForRawBoardItem(pressPlan.item);
            updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(-bGradeQty);
        }

        if ((machine === 'press1' || machine === 'press2') && producedQty > 0) {
            const paperPlan = pressPlan as Press1PlanEntry | Press2PlanEntry;
            const mappingResult = await findMappingByPlanId(planId);
            const paperAllocations = mappingResult ? mappingResult.mapping.paperAllocations : paperPlan.selectedPaper;
            
            if (paperAllocations) {
                // Since this is a deletion, we unblock the original planned amount and add back the consumed amount
                const initialBlockedAmount = Object.values(paperAllocations).flatMap(Object.values).reduce((a,b)=>a+b, 0);
                
                for (const designName in paperAllocations) {
                    for (const stockKey in paperAllocations[designName]) {
                        const plannedPaperQty = paperAllocations[designName][stockKey];
                        const paperQtyPerBoard = plannedPaperQty / pressPlan.plannedQuantity;
                        const consumedAmount = producedQty * paperQtyPerBoard;

                        // On deletion, we add back the consumed quantity to total stock
                        updates[`inventory/acRoomPaperStock/${stockKey}/quantity`] = increment(consumedAmount);
                        // And we also add back the planned amount to the blocked quantity, as if it was never reported
                        updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(initialBlockedAmount);
                    }
                }
            }
        }

    } else if (machine === 'kettle') {
        const kettlePlan = reportToDelete.planEntry as KettlePlanEntry;
        const producedQty = reportToDelete.producedQty || 0;
        
        // Revert chemicals used
        (reportToDelete.chemicalsUsed || []).forEach(chem => {
            const key = chem.chemicalName.replace(/ /g, '_');
            updates[`inventory/chemicalStock/${key}/quantity`] = increment(chem.weight);
        });
        
        // Decrement the produced chemical stock
        if (producedQty > 0) {
            const key = kettlePlan.productionType;
            updates[`inventory/chemicalStock/${key}/quantity`] = increment(-producedQty);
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
