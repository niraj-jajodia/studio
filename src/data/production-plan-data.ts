

import { db } from "@/lib/firebase";
import { DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PaperRollStockItem, PackingPlanEntry, OrderItem } from "@/lib/types";
import { get, ref, remove, set, push, update, increment } from "firebase/database";

const getDryerPlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/dryer`);
const getPress1PlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/press1`);
const getPress2PlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/press2`);
const getPackingPlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/packing`);
const paperRollStockRef = ref(db, 'inventory/paperRollStock');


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
            const entries = Object.values(data) as DryerPlanEntry[];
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
    const dryerPlanRef = getDryerPlanRefForDate(date);
    try {
        const snapshot = await get(dryerPlanRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const entryKey = Object.keys(data).find(key => data[key].id === entryId);
            if (entryKey) {
                return data[entryKey] as DryerPlanEntry;
            }
        }
        return null;
    } catch (error) {
        console.error("Firebase read failed for single dryer plan entry:", error);
        return null;
    }
}


export async function deleteDryerPlanEntry(date: string, entryId: string): Promise<void> {
    const dryerPlanRef = getDryerPlanRefForDate(date);
    const snapshot = await get(dryerPlanRef);
    if(snapshot.exists()){
        const data = snapshot.val();
        const entryKey = Object.keys(data).find(key => data[key].id === entryId);
        if (entryKey) {
            const entryToDelete = data[entryKey] as DryerPlanEntry;
            
            // Revert the blocked weight from inventory
            const weightToRevert = calculateWeight(entryToDelete);
            if (weightToRevert > 0) {
                await updateBlockedWeightForDesign(entryToDelete.design, -weightToRevert, entryToDelete.width);
            }

            // Delete the plan entry
            const entryToDeleteRef = ref(db, `productionPlan/${date}/dryer/${entryKey}`);
            return remove(entryToDeleteRef);
        }
    }
}


export async function updateDryerPlanEntry(date: string, originalEntry: DryerPlanEntry, newEntryData: Omit<DryerPlanEntry, 'id' | 'createdAt' | 'date'>): Promise<void> {
    const dryerPlanRef = getDryerPlanRefForDate(date);
    const snapshot = await get(dryerPlanRef);
    if (!snapshot.exists()) throw new Error("Plan not found for the given date.");
    
    const data = snapshot.val();
    const entryKey = Object.keys(data).find(key => data[key].id === originalEntry.id);
    if (!entryKey) throw new Error("Original plan entry not found.");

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

    const entryToUpdateRef = ref(db, `productionPlan/${date}/dryer/${entryKey}`);
    updates.push(update(entryToUpdateRef, newEntryData));

    await Promise.all(updates);
}


export async function updateBlockedWeightForDesign(designName: string, weightToBlock: number, width: number): Promise<void> {
    const key = `${designName.replace(/\./g, '_')}-${width}`;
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


// --- Press 1 Plan ---

export async function addPress1PlanEntry(date: string, entry: Omit<Press1PlanEntry, 'id' | 'createdAt' | 'date'>): Promise<Press1PlanEntry> {
    const press1PlanRef = getPress1PlanRefForDate(date);
    const newEntryRef = push(press1PlanRef);
    const newId = newEntryRef.key;
    if (!newId) throw new Error("Failed to generate a new Press 1 plan entry ID.");

    const newEntry: Press1PlanEntry = {
        ...entry,
        id: newId,
        date: date,
        createdAt: new Date().toISOString(),
    };
    
    await set(newEntryRef, newEntry);
    return newEntry;
}

export async function getPress1PlanEntries(date: string): Promise<Press1PlanEntry[]> {
    const press1PlanRef = getPress1PlanRefForDate(date);
    try {
        const snapshot = await get(press1PlanRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const entries = Object.values(data) as Press1PlanEntry[];
            return entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        } else {
            return [];
        }
    } catch (error) {
        console.error("Firebase read failed for Press 1 plan:", error);
        return [];
    }
}

export async function deletePress1PlanEntry(date: string, entryId: string): Promise<void> {
    const press1PlanRef = getPress1PlanRefForDate(date);
    const snapshot = await get(press1PlanRef);
    if(snapshot.exists()){
        const data = snapshot.val();
        const entryKey = Object.keys(data).find(key => data[key].id === entryId);
        if (entryKey) {
            const entryToDeleteRef = ref(db, `productionPlan/${date}/press1/${entryKey}`);
            return remove(entryToDeleteRef);
        }
    }
    throw new Error(`Could not find Press 1 plan entry with ID ${entryId} to delete.`);
}

export async function updatePress1PlanEntry(date: string, entryId: string, updates: { plannedQuantity: number; plannedLamination: string; }): Promise<void> {
    const press1PlanRef = getPress1PlanRefForDate(date);
    const snapshot = await get(press1PlanRef);
    if (!snapshot.exists()) throw new Error("Plan not found for the given date.");
    
    const data = snapshot.val();
    const entryKey = Object.keys(data).find(key => data[key].id === entryId);
    if (!entryKey) throw new Error("Original plan entry not found.");
    
    const entryToUpdateRef = ref(db, `productionPlan/${date}/press1/${entryKey}`);
    return update(entryToUpdateRef, updates);
}

// --- Press 2 Plan ---

export async function addPress2PlanEntry(date: string, entry: Omit<Press2PlanEntry, 'id' | 'createdAt' | 'date'>): Promise<Press2PlanEntry> {
    const press2PlanRef = getPress2PlanRefForDate(date);
    const newEntryRef = push(press2PlanRef);
    const newId = newEntryRef.key;
    if (!newId) throw new Error("Failed to generate a new Press 2 plan entry ID.");

    const newEntry: Press2PlanEntry = {
        ...entry,
        id: newId,
        date: date,
        createdAt: new Date().toISOString(),
    };
    
    await set(newEntryRef, newEntry);
    return newEntry;
}

export async function getPress2PlanEntries(date: string): Promise<Press2PlanEntry[]> {
    const press2PlanRef = getPress2PlanRefForDate(date);
    try {
        const snapshot = await get(press2PlanRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const entries = Object.values(data) as Press2PlanEntry[];
            return entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        } else {
            return [];
        }
    } catch (error) {
        console.error("Firebase read failed for Press 2 plan:", error);
        return [];
    }
}

export async function deletePress2PlanEntry(date: string, entryId: string): Promise<void> {
    const press2PlanRef = getPress2PlanRefForDate(date);
    const snapshot = await get(press2PlanRef);
    if(snapshot.exists()){
        const data = snapshot.val();
        const entryKey = Object.keys(data).find(key => data[key].id === entryId);
        if (entryKey) {
            const entryToDeleteRef = ref(db, `productionPlan/${date}/press2/${entryKey}`);
            return remove(entryToDeleteRef);
        }
    }
    throw new Error(`Could not find Press 2 plan entry with ID ${entryId} to delete.`);
}

export async function updatePress2PlanEntry(date: string, entryId: string, updates: { plannedQuantity: number; plannedLamination: string; }): Promise<void> {
    const press2PlanRef = getPress2PlanRefForDate(date);
    const snapshot = await get(press2PlanRef);
    if (!snapshot.exists()) throw new Error("Plan not found for the given date.");
    
    const data = snapshot.val();
    const entryKey = Object.keys(data).find(key => data[key].id === entryId);
    if (!entryKey) throw new Error("Original plan entry not found.");
    
    const entryToUpdateRef = ref(db, `productionPlan/${date}/press2/${entryKey}`);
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
    
    await set(newEntryRef, newEntry);
    return newEntry;
}

export async function getPackingPlanEntries(date: string): Promise<PackingPlanEntry[]> {
    const packingPlanRef = getPackingPlanRefForDate(date);
    try {
        const snapshot = await get(packingPlanRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const entries = Object.values(data) as PackingPlanEntry[];
            return entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        } else {
            return [];
        }
    } catch (error) {
        console.error("Firebase read failed for Packing plan:", error);
        return [];
    }
}

export async function deletePackingPlanEntry(date: string, entryId: string): Promise<void> {
    const packingPlanRef = getPackingPlanRefForDate(date);
     const snapshot = await get(packingPlanRef);
    if(snapshot.exists()){
        const data = snapshot.val();
        const entryKey = Object.keys(data).find(key => data[key].id === entryId);
        if (entryKey) {
            const entryToDeleteRef = ref(db, `productionPlan/${date}/packing/${entryKey}`);
            return remove(entryToDeleteRef);
        }
    }
}
