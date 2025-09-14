

import { db } from "@/lib/firebase";
import { DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PaperRollStockItem, PackingPlanEntry, OrderItem, ProductionShift, RawBoardStockItem, AcRoomPaperStockItem, FulfillPaperInventoryMapping, Order, KettlePlanEntry } from "@/lib/types";
import { get, ref, remove, set, push, update, increment, query, orderByChild, equalTo } from "firebase/database";
import { getOrderByIdFirebase, updateOrderFirebase } from "./firebase-data";
import { getProductionReportEntry } from "./production-reports-data";

const getDryerPlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/dryer`);
const getPress1PlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/press1`);
const getPress2PlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/press2`);
const getPackingPlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/packing`);
const getKettlePlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/kettle`);
const productionPlanRef = ref(db, 'productionPlan');
const paperRollStockRef = ref(db, 'inventory/paperRollStock');
const acRoomPaperStockRef = ref(db, 'inventory/acRoomPaperStock');
const rawBoardStockRef = ref(db, 'inventory/rawBoardStock');
const fulfillPaperInventoryMappingRef = ref(db, 'fulfillPaperInventoryMapping');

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
        for (const designName in newEntry.selectedPaper) {
            for (const stockKey in newEntry.selectedPaper[designName]) {
                const qty = newEntry.selectedPaper[designName][stockKey];
                if (qty > 0) {
                    stockUpdates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(qty * 1);
                }
            }
        }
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
    const updates: Record<string, any> = {};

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
        updates[`fulfillPaperInventoryMapping/${mappingKey}`] = null;
    } else {
        // Fallback for older entries without a mapping
        paperAllocations = entryToDelete.selectedPaper;
        orderId = entryToDelete.orderId;
        orderItemId = entryToDelete.item.id!;
        plannedQuantity = entryToDelete.plannedQuantity;
    }
        
    // Revert AC Room paper stock
    if (paperAllocations) {
        for (const designName in paperAllocations) {
            for (const stockKey in paperAllocations[designName]) {
                const qty = paperAllocations[designName][stockKey];
                if (qty > 0) {
                    updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(qty * -1);
                }
            }
        }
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
    updates[`productionPlan/${date}/press1/${entryId}`] = null;

    if (Object.keys(updates).length > 0) {
        await update(ref(db), updates);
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
        for (const designName in newEntry.selectedPaper) {
            for (const stockKey in newEntry.selectedPaper[designName]) {
                const qty = newEntry.selectedPaper[designName][stockKey];
                if (qty > 0) {
                    stockUpdates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(qty * 1);
                }
            }
        }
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
    const updates: Record<string, any> = {};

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
        updates[`fulfillPaperInventoryMapping/${mappingKey}`] = null;
    } else {
        // Fallback for older entries without a mapping
        paperAllocations = entryToDelete.selectedPaper;
        orderId = entryToDelete.orderId;
        orderItemId = entryToDelete.item.id!;
        plannedQuantity = entryToDelete.plannedQuantity;
    }
        
    // Revert AC Room paper stock
    if (paperAllocations) {
        for (const designName in paperAllocations) {
            for (const stockKey in paperAllocations[designName]) {
                const qty = paperAllocations[designName][stockKey];
                if (qty > 0) {
                    updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(qty * -1);
                }
            }
        }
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
    updates[`productionPlan/${date}/press2/${entryId}`] = null;

    if (Object.keys(updates).length > 0) {
        await update(ref(db), updates);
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
    
    const updates: Record<string, any> = {};
    updates[`productionPlan/${date}/packing/${newId}`] = newEntry;

    // Decrement the remainingPackingQuantity on the order item
    const order = await getOrderByIdFirebase(newEntry.orderId);
    if(order) {
        const itemIndex = order.items.findIndex(i => i.id === newEntry.item.id);
        if (itemIndex > -1) {
            const currentItem = order.items[itemIndex];
            const currentRemaining = currentItem.remainingPackingQuantity ?? 0;
            const newRemaining = currentRemaining - newEntry.plannedQuantity;
            updates[`orders/${order.id}/items/${itemIndex}/remainingPackingQuantity`] = Math.max(0, newRemaining);
            updates[`orders/${order.id}/items/${itemIndex}/side1Pvc`] = newEntry.side1Pvc || '';
            updates[`orders/${order.id}/items/${itemIndex}/side2Pvc`] = newEntry.side2Pvc || '';
        }
    }
    
    await update(ref(db), updates);

    return newEntry;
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
    const snapshot = await get(entryToDeleteRef);
    if (!snapshot.exists()) {
        return;
    }
    const entryToDelete: PackingPlanEntry = snapshot.val();
    const updates: Record<string, any> = {};

    updates[`productionPlan/${date}/packing/${entryId}`] = null; // Mark for deletion

    // Revert the remainingPackingQuantity on the order item
    const order = await getOrderByIdFirebase(entryToDelete.orderId);
    if (order) {
        const itemIndex = order.items.findIndex(i => i.id === entryToDelete.item.id);
        if (itemIndex > -1) {
            const currentItem = order.items[itemIndex];
            updates[`orders/${order.id}/items/${itemIndex}/remainingPackingQuantity`] = increment(entryToDelete.plannedQuantity);
        }
    }

    await update(ref(db), updates);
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
    

    
