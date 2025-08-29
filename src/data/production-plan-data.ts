

import { db } from "@/lib/firebase";
import { DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PaperRollStockItem, PackingPlanEntry, OrderItem, ProductionShift, RawBoardStockItem, AcRoomPaperStockItem, FulfillPaperInventoryMapping, Order } from "@/lib/types";
import { get, ref, remove, set, push, update, increment, query, orderByChild, equalTo } from "firebase/database";
import { getOrderByIdFirebase, updateOrderFirebase } from "./firebase-data";

const getDryerPlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/dryer`);
const getPress1PlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/press1`);
const getPress2PlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/press2`);
const getPackingPlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/packing`);
const paperRollStockRef = ref(db, 'inventory/paperRollStock');
const acRoomPaperStockRef = ref(db, 'inventory/acRoomPaperStock');
const rawBoardStockRef = ref(db, 'inventory/rawBoardStock');
const fulfillPaperInventoryMappingRef = ref(db, 'fulfillPaperInventoryMapping');


// --- Dryer Plan ---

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
    const key = `${designName.replace(/[.$#\[\]\/]/g, '_')}-${width}`;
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

async function updateBlockedPaperForPress(updates: Record<string, any>, selectedPapers: Record<string, Record<string, number>>, incrementValue: number) {
    if (!selectedPapers || Object.keys(selectedPapers).length === 0) return;
    
    for (const designName in selectedPapers) {
        for (const stockKey in selectedPapers[designName]) {
            const qty = selectedPapers[designName][stockKey];
            if(qty > 0) {
                updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = increment(qty * incrementValue);
            }
        }
    }
}

const getStockKeyForItem = (item: { boardType: string; thickness: number; size: string; }) => {
    return `${item.boardType}-${String(item.thickness).replace(/\./g, '_')}-${item.size}`;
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

    const newEntry: Press1PlanEntry = {
        ...entry,
        id: newId,
        date: date,
        createdAt: new Date().toISOString(),
        item: sanitizeItem(entry.item),
        selectedPaper: entry.selectedPaper || {},
    };

    const stockUpdates: Record<string, any> = {};
    if (newEntry.selectedPaper) {
        await updateBlockedPaperForPress(stockUpdates, newEntry.selectedPaper, 1);
    }
    
    await Promise.all([
        set(newEntryRef, newEntry),
        createFulfillmentMapping(newEntry.orderId, newEntry.item, newId, date, 'press1', newEntry.selectedPaper || {}),
        Object.keys(stockUpdates).length > 0 ? update(ref(db), stockUpdates) : Promise.resolve(),
    ]);
    
    return newEntry;
}

export async function getPress1PlanEntries(date: string): Promise<Press1PlanEntry[]> {
    const press1PlanRef = getPress1PlanRefForDate(date);
    try {
        const snapshot = await get(press1PlanRef);
        if (snapshot.exists()) {
            return Object.values(snapshot.val());
        } else {
            return [];
        }
    } catch (error) {
        console.error("Firebase read failed for Press 1 plan:", error);
        return [];
    }
}

async function findMappingByPlanId(planId: string): Promise<{key: string, mapping: FulfillPaperInventoryMapping} | null> {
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
    console.log(`[DELETE_PRESS_1] Starting deletion for plan entry ID: ${entryId} on date: ${date}`);
    const entryRef = ref(db, `productionPlan/${date}/press1/${entryId}`);
    const snapshot = await get(entryRef);
    if (!snapshot.exists()) {
        console.warn(`[DELETE_PRESS_1] Plan entry ${entryId} not found for deletion.`);
        return;
    }
    
    const stockUpdates: Record<string, any> = {};

    console.log(`[DELETE_PRESS_1] Searching for fulfillment mapping for plan ID: ${entryId}`);
    const mappingResult = await findMappingByPlanId(entryId);
    
    if (mappingResult) {
        const { key: mappingKey, mapping } = mappingResult;
        console.log(`[DELETE_PRESS_1] Found mapping: ${mappingKey}`);
        
        // Revert AC Room paper stock
        if (mapping.paperAllocations) {
            console.log(`[DELETE_PRESS_1] Reverting paper stock allocations:`, mapping.paperAllocations);
            await updateBlockedPaperForPress(stockUpdates, mapping.paperAllocations, -1);
        }

        // Revert order item quantity and status
        const order = await getOrderByIdFirebase(mapping.orderId);
        if (order) {
            console.log(`[DELETE_PRESS_1] Found original order: ${order.id}`);
            let itemUpdated = false;
            const updatedItems = order.items.map(item => {
                if (item.id === mapping.orderItemId) {
                    itemUpdated = true;
                    const newRemainingQty = (item.remainingqty ?? item.quantity) + mapping.orderItem.plannedQuantity;
                    const newStatus = newRemainingQty === item.quantity ? 'Draft' : item.orderItemStatus;
                    console.log(`[DELETE_PRESS_1] Updating item ${item.id}. New remaining: ${newRemainingQty}, New status: ${newStatus}`);
                    return { ...item, remainingqty: newRemainingQty, orderItemStatus: newStatus };
                }
                return item;
            });

            if (itemUpdated) {
                await updateOrderFirebase(order.id, { items: updatedItems }, order);
                console.log(`[DELETE_PRESS_1] Order ${order.id} updated.`);
            }
        } else {
             console.warn(`[DELETE_PRESS_1] Original order ${mapping.orderId} not found for item update.`);
        }
        // Delete the mapping record
        stockUpdates[`fulfillPaperInventoryMapping/${mappingKey}`] = null;
        console.log(`[DELETE_PRESS_1] Marked mapping ${mappingKey} for deletion.`);
    } else {
        console.warn(`[DELETE_PRESS_1] No fulfillment mapping found for plan ID: ${entryId}. Stock may not be reverted correctly.`);
    }
    
    // Delete the plan entry itself
    stockUpdates[`productionPlan/${date}/press1/${entryId}`] = null;
     console.log(`[DELETE_PRESS_1] Marked plan entry ${entryId} for deletion.`);

    if (Object.keys(stockUpdates).length > 0) {
        console.log(`[DELETE_PRESS_1] Applying all database updates...`, stockUpdates);
        await update(ref(db), stockUpdates);
        console.log(`[DELETE_PRESS_1] Deletion process complete for ${entryId}.`);
    } else {
         console.log(`[DELETE_PRESS_1] No database updates were necessary. Process finished.`);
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
    
    const newEntry: Press2PlanEntry = {
        ...entry,
        id: newId,
        date: date,
        createdAt: new Date().toISOString(),
        item: sanitizeItem(entry.item),
        selectedPaper: entry.selectedPaper || {},
    };
    
    const stockUpdates: Record<string, any> = {};
    if (newEntry.selectedPaper) {
        await updateBlockedPaperForPress(stockUpdates, newEntry.selectedPaper, 1);
    }
    
    await Promise.all([
        set(newEntryRef, newEntry),
        createFulfillmentMapping(newEntry.orderId, newEntry.item, newId, date, 'press2', newEntry.selectedPaper || {}),
        Object.keys(stockUpdates).length > 0 ? update(ref(db), stockUpdates) : Promise.resolve(),
    ]);
    
    return newEntry;
}

export async function getPress2PlanEntries(date: string): Promise<Press2PlanEntry[]> {
    const press2PlanRef = getPress2PlanRefForDate(date);
    try {
        const snapshot = await get(press2PlanRef);
        if (snapshot.exists()) {
            return Object.values(snapshot.val());
        } else {
            return [];
        }
    } catch (error) {
        console.error("Firebase read failed for Press 2 plan:", error);
        return [];
    }
}

export async function deletePress2PlanEntry(date: string, entryId: string): Promise<void> {
    console.log(`[DELETE_PRESS_2] Starting deletion for plan entry ID: ${entryId} on date: ${date}`);
    const entryRef = ref(db, `productionPlan/${date}/press2/${entryId}`);
    const snapshot = await get(entryRef);
    if (!snapshot.exists()) {
        console.warn(`[DELETE_PRESS_2] Plan entry ${entryId} not found for deletion.`);
        return;
    }
    
    const stockUpdates: Record<string, any> = {};

    console.log(`[DELETE_PRESS_2] Searching for fulfillment mapping for plan ID: ${entryId}`);
    const mappingResult = await findMappingByPlanId(entryId);
    
    if (mappingResult) {
        const { key: mappingKey, mapping } = mappingResult;
        console.log(`[DELETE_PRESS_2] Found mapping: ${mappingKey}`);
        
        // Revert AC Room paper stock
        if (mapping.paperAllocations) {
            console.log(`[DELETE_PRESS_2] Reverting paper stock allocations:`, mapping.paperAllocations);
            await updateBlockedPaperForPress(stockUpdates, mapping.paperAllocations, -1);
        }

        // Revert order item quantity and status
        const order = await getOrderByIdFirebase(mapping.orderId);
        if (order) {
            console.log(`[DELETE_PRESS_2] Found original order: ${order.id}`);
            let itemUpdated = false;
            const updatedItems = order.items.map(item => {
                if (item.id === mapping.orderItemId) {
                    itemUpdated = true;
                    const newRemainingQty = (item.remainingqty ?? item.quantity) + mapping.orderItem.plannedQuantity;
                    const newStatus = newRemainingQty === item.quantity ? 'Draft' : item.orderItemStatus;
                    console.log(`[DELETE_PRESS_2] Updating item ${item.id}. New remaining: ${newRemainingQty}, New status: ${newStatus}`);
                    return { ...item, remainingqty: newRemainingQty, orderItemStatus: newStatus };
                }
                return item;
            });

            if (itemUpdated) {
                await updateOrderFirebase(order.id, { items: updatedItems }, order);
                console.log(`[DELETE_PRESS_2] Order ${order.id} updated.`);
            }
        } else {
             console.warn(`[DELETE_PRESS_2] Original order ${mapping.orderId} not found for item update.`);
        }
        // Delete the mapping record
        stockUpdates[`fulfillPaperInventoryMapping/${mappingKey}`] = null;
        console.log(`[DELETE_PRESS_2] Marked mapping ${mappingKey} for deletion.`);
    } else {
        console.warn(`[DELETE_PRESS_2] No fulfillment mapping found for plan ID: ${entryId}. Stock may not be reverted correctly.`);
    }
    
    // Delete the plan entry itself
    stockUpdates[`productionPlan/${date}/press2/${entryId}`] = null;
    console.log(`[DELETE_PRESS_2] Marked plan entry ${entryId} for deletion.`);

    if (Object.keys(stockUpdates).length > 0) {
        console.log(`[DELETE_PRESS_2] Applying all database updates...`, stockUpdates);
        await update(ref(db), stockUpdates);
        console.log(`[DELETE_PRESS_2] Deletion process complete for ${entryId}.`);
    } else {
         console.log(`[DELETE_PRESS_2] No database updates were necessary. Process finished.`);
    }
}

export async function updatePress2PlanEntry(date: string, entryId: string, updates: { plannedQuantity: number; plannedLamination: string; shift?: ProductionShift }): Promise<void> {
    const entryToUpdateRef = ref(db, `productionPlan/${date}/press2/${entryId}`);
    return update(entryToUpdateRef, updates);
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
    };
    
    const rawBoardKey = getStockKeyForItem(newEntry.item);
    const stockUpdates: Record<string, any> = {
        [`inventory/rawBoardStock/${rawBoardKey}/totalOrder`]: increment(newEntry.plannedQuantity)
    };
    
    await Promise.all([
        set(newEntryRef, newEntry),
        update(ref(db), stockUpdates)
    ]);

    return newEntry;
}

export async function getPackingPlanEntries(date: string): Promise<PackingPlanEntry[]> {
    const packingPlanRef = getPackingPlanRefForDate(date);
    try {
        const snapshot = await get(packingPlanRef);
        if (snapshot.exists()) {
            return Object.values(snapshot.val());
        } else {
            return [];
        }
    } catch (error) {
        console.error("Firebase read failed for Packing plan:", error);
        return [];
    }
}

export async function deletePackingPlanEntry(date: string, entryId: string): Promise<void> {
    const entryToDeleteRef = ref(db, `productionPlan/${date}/packing/${entryId}`);
    const snapshot = await get(entryToDeleteRef);
    if (!snapshot.exists()) {
        return;
    }
    const entryToDelete: PackingPlanEntry = snapshot.val();
    const rawBoardKey = getStockKeyForItem(entryToDelete.item);
    const stockUpdates: Record<string, any> = {
        [`inventory/rawBoardStock/${rawBoardKey}/totalOrder`]: increment(-entryToDelete.plannedQuantity)
    };

    await Promise.all([
        remove(entryToDeleteRef),
        update(ref(db), stockUpdates)
    ]);
}
