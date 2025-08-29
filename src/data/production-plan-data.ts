

import { db } from "@/lib/firebase";
import { DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PaperRollStockItem, PackingPlanEntry, OrderItem, ProductionShift, RawBoardStockItem } from "@/lib/types";
import { get, ref, remove, set, push, update, increment } from "firebase/database";

const getDryerPlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/dryer`);
const getPress1PlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/press1`);
const getPress2PlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/press2`);
const getPackingPlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/packing`);
const paperRollStockRef = ref(db, 'inventory/paperRollStock');
const acRoomPaperStockRef = ref(db, 'inventory/acRoomPaperStock');
const rawBoardStockRef = ref(db, 'inventory/rawBoardStock');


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

async function updateBlockedPaperForPress(updates: Record<string, any>, selectedPapers: Record<string, Record<string, number>>, incrementValue: number): Promise<void> {
    if (!selectedPapers || Object.keys(selectedPapers).length === 0) return;

    const stockKeys = Object.values(selectedPapers).flatMap(sp => Object.keys(sp));
    if (stockKeys.length === 0) return;
    
    const stockSnapshots: Promise<any>[] = [];
    stockKeys.forEach(key => stockSnapshots.push(get(ref(db, `inventory/acRoomPaperStock/${key}`))));

    const results = await Promise.all(stockSnapshots);
    const currentStocks: Record<string, AcRoomPaperStockItem> = {};
    results.forEach((snapshot, index) => {
        currentStocks[stockKeys[index]] = snapshot.val() || { blocked: 0 };
    });

    for (const designName in selectedPapers) {
        for (const stockKey in selectedPapers[designName]) {
            const qty = selectedPapers[designName][stockKey];
            if(qty > 0) {
                const currentStock = currentStocks[stockKey];
                updates[`inventory/acRoomPaperStock/${stockKey}/blocked`] = (currentStock.blocked || 0) + (qty * incrementValue);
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

// --- Press 1 Plan ---

export async function addPress1PlanEntry(date: string, entry: Omit<Press1PlanEntry, 'id' | 'createdAt' | 'date'> & { selectedPaper?: Record<string, Record<string, number>> }): Promise<Press1PlanEntry> {
    const press1PlanRef = getPress1PlanRefForDate(date);
    const newEntryRef = push(press1PlanRef);
    const newId = newEntryRef.key;
    if (!newId) throw new Error("Failed to generate a new Press 1 plan entry ID.");

    const { selectedPaper, ...planData } = entry;

    const newEntry: Press1PlanEntry = {
        ...planData,
        id: newId,
        date: date,
        createdAt: new Date().toISOString(),
        item: sanitizeItem(planData.item),
        selectedPaper: selectedPaper || {},
    };
    
    const updates: Record<string, any> = {};
    updates[`productionPlan/${date}/press1/${newId}`] = newEntry;
    
    // Get current stock values before building updates
    const rawBoardKey = getStockKeyForItem(newEntry.item);
    const currentRawStockSnap = await get(ref(db, `inventory/rawBoardStock/${rawBoardKey}`));
    const currentRawStock = currentRawStockSnap.val() || { totalOrder: 0 };
    updates[`inventory/rawBoardStock/${rawBoardKey}/totalOrder`] = (currentRawStock.totalOrder || 0) + newEntry.plannedQuantity;

    // This function now internally reads stock before updating, making it safe
    await updateBlockedPaperForPress(updates, selectedPaper || {}, 1);
    
    await update(ref(db), updates);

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

export async function deletePress1PlanEntry(date: string, entryId: string): Promise<void> {
    const entryRef = ref(db, `productionPlan/${date}/press1/${entryId}`);
    const snapshot = await get(entryRef);
    if (!snapshot.exists()) return;

    const entryToDelete: Press1PlanEntry = snapshot.val();
    
    const updates: Record<string, any> = {};

    // Revert blocked raw board stock
    const rawBoardKey = getStockKeyForItem(entryToDelete.item);
    updates[`inventory/rawBoardStock/${rawBoardKey}/totalOrder`] = increment(-entryToDelete.plannedQuantity);

    // Revert blocked AC room paper stock
    if (entryToDelete.selectedPaper) {
        await updateBlockedPaperForPress(updates, entryToDelete.selectedPaper, -1);
    }

    // Delete the plan entry itself
    updates[`productionPlan/${date}/press1/${entryId}`] = null;
    
    return update(ref(db), updates);
}

export async function updatePress1PlanEntry(date: string, entryId: string, updates: { plannedQuantity: number; plannedLamination: string; shift?: ProductionShift }): Promise<void> {
    const entryToUpdateRef = ref(db, `productionPlan/${date}/press1/${entryId}`);
    const snapshot = await get(entryToUpdateRef);
    if (!snapshot.exists()) throw new Error("Entry to update does not exist.");
    
    const originalEntry: Press1PlanEntry = snapshot.val();

    const dbUpdates: Record<string, any> = {};
    const rawBoardKey = getStockKeyForItem(originalEntry.item);

    const quantityDifference = updates.plannedQuantity - originalEntry.plannedQuantity;
    if(quantityDifference !== 0) {
        dbUpdates[`inventory/rawBoardStock/${rawBoardKey}/totalOrder`] = increment(quantityDifference);
    }
    
    dbUpdates[`productionPlan/${date}/press1/${entryId}`] = { ...originalEntry, ...updates };

    return update(ref(db), dbUpdates);
}

// --- Press 2 Plan ---

export async function addPress2PlanEntry(date: string, entry: Omit<Press2PlanEntry, 'id' | 'createdAt' | 'date'> & { selectedPaper?: Record<string, Record<string, number>> }): Promise<Press2PlanEntry> {
    const press2PlanRef = getPress2PlanRefForDate(date);
    const newEntryRef = push(press2PlanRef);
    const newId = newEntryRef.key;
    if (!newId) throw new Error("Failed to generate a new Press 2 plan entry ID.");
    
    const { selectedPaper, ...planData } = entry;

    const newEntry: Press2PlanEntry = {
        ...planData,
        id: newId,
        date: date,
        createdAt: new Date().toISOString(),
        item: sanitizeItem(planData.item),
        selectedPaper: selectedPaper || {},
    };
    
    const updates: Record<string, any> = {};
    updates[`productionPlan/${date}/press2/${newId}`] = newEntry;
    
    const rawBoardKey = getStockKeyForItem(newEntry.item);
    const currentRawStockSnap = await get(ref(db, `inventory/rawBoardStock/${rawBoardKey}`));
    const currentRawStock = currentRawStockSnap.val() || { totalOrder: 0 };
    updates[`inventory/rawBoardStock/${rawBoardKey}/totalOrder`] = (currentRawStock.totalOrder || 0) + newEntry.plannedQuantity;

    if (selectedPaper && Object.keys(selectedPaper).length > 0) {
        await updateBlockedPaperForPress(updates, selectedPaper, 1);
    }
    
    await update(ref(db), updates);
    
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

export async function deletePress2PlanEntry(date: string, entryId: string): Promise<void> {
     const entryRef = ref(db, `productionPlan/${date}/press2/${entryId}`);
    const snapshot = await get(entryRef);
    if (!snapshot.exists()) return;

    const entryToDelete: Press2PlanEntry = snapshot.val();
    
    const updates: Record<string, any> = {};

    // Revert blocked raw board stock
    const rawBoardKey = getStockKeyForItem(entryToDelete.item);
    updates[`inventory/rawBoardStock/${rawBoardKey}/totalOrder`] = increment(-entryToDelete.plannedQuantity);

    // Revert blocked AC room paper stock
    if (entryToDelete.selectedPaper) {
        await updateBlockedPaperForPress(updates, entryToDelete.selectedPaper, -1);
    }

    // Delete the plan entry itself
    updates[`productionPlan/${date}/press2/${entryId}`] = null;
    
    return update(ref(db), updates);
}

export async function updatePress2PlanEntry(date: string, entryId: string, updates: { plannedQuantity: number; plannedLamination: string; shift?: ProductionShift }): Promise<void> {
    const entryToUpdateRef = ref(db, `productionPlan/${date}/press2/${entryId}`);
    const snapshot = await get(entryToUpdateRef);
    if (!snapshot.exists()) throw new Error("Entry to update does not exist.");
    
    const originalEntry: Press2PlanEntry = snapshot.val();

    const dbUpdates: Record<string, any> = {};
    const rawBoardKey = getStockKeyForItem(originalEntry.item);

    const quantityDifference = updates.plannedQuantity - originalEntry.plannedQuantity;
    if(quantityDifference !== 0) {
        dbUpdates[`inventory/rawBoardStock/${rawBoardKey}/totalOrder`] = increment(quantityDifference);
    }
    
    dbUpdates[`productionPlan/${date}/press2/${entryId}`] = { ...originalEntry, ...updates };

    return update(ref(db), dbUpdates);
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

export async function getPackingPlanEntries(date: string): Promise<Record<string, PackingPlanEntry>> {
    const packingPlanRef = getPackingPlanRefForDate(date);
    try {
        const snapshot = await get(packingPlanRef);
        if (snapshot.exists()) {
            return snapshot.val();
        } else {
            return {};
        }
    } catch (error) {
        console.error("Firebase read failed for Packing plan:", error);
        return {};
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

