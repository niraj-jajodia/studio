

import { db } from "@/lib/firebase";
import { DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PaperRollStockItem, PackingPlanEntry } from "@/lib/types";
import { get, ref, remove, set, push, update, increment } from "firebase/database";

const getDryerPlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/dryer`);
const getPress1PlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/press1`);
const getPress2PlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/press2`);
const getPackingPlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/packing`);
const paperRollStockRef = ref(db, 'inventory/paperRollStock');


// --- Dryer Plan ---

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
            const { quantity, paperSize, width, design } = entryToDelete;

            // Decrement blocked weight from inventory
            if (quantity && paperSize && width && design) {
                 const parts = paperSize.split('x');
                 if (parts.length === 2) {
                    const length = parseFloat(parts[0]);
                    const paperWidth = parseFloat(parts[1]);
                    if (!isNaN(length) && !isNaN(paperWidth)) {
                        const areaPerPiece = length * paperWidth;
                        const weightToRevert = quantity * areaPerPiece * 0.00625;
                        
                        const safeDesignValue = design.replace(/\./g, '_').replace(/ /g, '_');
                        const stockKey = `${safeDesignValue}-${width}`;
                        const stockRef = ref(db, `inventory/paperRollStock/${stockKey}`);
                        
                        // Decrement the blocked weight
                        await update(stockRef, { blockedWeight: increment(-weightToRevert) });
                    }
                }
            }

            // Delete the plan entry
            const entryToDeleteRef = ref(db, `productionPlan/${date}/dryer/${entryKey}`);
            return remove(entryToDeleteRef);
        }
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
    return entry.quantity * areaPerPiece * 0.00625;
};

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

    // Adjust blocked weight if design or width has changed
    const designOrWidthChanged = originalEntry.design !== newEntryData.design || originalEntry.width !== newEntryData.width;

    const updates: Promise<any>[] = [];

    if (designOrWidthChanged) {
        // Revert old blocked weight
        updates.push(updateBlockedWeightForDesign(originalEntry.design, -originalWeight, originalEntry.width));
        // Add new blocked weight
        updates.push(updateBlockedWeightForDesign(newEntryData.design, newWeight, newEntryData.width));
    } else if (weightDifference !== 0) {
        // If only quantity/paperSize changed, just adjust the difference
        updates.push(updateBlockedWeightForDesign(newEntryData.design, weightDifference, newEntryData.width));
    }

    // Update the plan entry itself
    const entryToUpdateRef = ref(db, `productionPlan/${date}/dryer/${entryKey}`);
    updates.push(update(entryToUpdateRef, newEntryData));

    await Promise.all(updates);
}


export async function updateBlockedWeightForDesign(designName: string, weightToBlock: number, width: number): Promise<void> {
    const safeDesignValue = designName.replace(/\./g, '_').replace(/ /g, '_');
    const key = `${safeDesignValue}-${width}`;

    const stockRef = ref(db, `inventory/paperRollStock/${key}`);

    const snap = await get(stockRef);
    
    if (snap.exists()) {
        await update(stockRef, { blockedWeight: increment(weightToBlock) });
    } else {
        // If the specific roll doesn't exist, create it and block the weight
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
