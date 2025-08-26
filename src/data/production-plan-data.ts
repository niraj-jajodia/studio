
import { db } from "@/lib/firebase";
import { DryerPlanEntry, Press1PlanEntry, Press2PlanEntry, PaperRollStockItem } from "@/lib/types";
import { get, ref, remove, set, push, update, increment } from "firebase/database";

const getDryerPlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/dryer`);
const getPress1PlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/press1`);
const getPress2PlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/press2`);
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

export async function deleteDryerPlanEntry(date: string, entryId: string): Promise<void> {
    const dryerPlanRef = getDryerPlanRefForDate(date);
    const snapshot = await get(dryerPlanRef);
    if(snapshot.exists()){
        const data = snapshot.val();
        const entryKey = Object.keys(data).find(key => data[key].id === entryId);
        if (entryKey) {
            const entryToDeleteRef = ref(db, `productionPlan/${date}/dryer/${entryKey}`);
            return remove(entryToDeleteRef);
        }
    }
}


export async function updateBlockedWeightForDesign(designName: string, weightToBlock: number): Promise<void> {
    const safeDesignValue = designName.replace(/\./g, '_');
    const key4ft = `${safeDesignValue}-4`;
    const key3ft = `${safeDesignValue}-3`;

    const stock4ftRef = ref(db, `inventory/paperRollStock/${key4ft}`);
    const stock3ftRef = ref(db, `inventory/paperRollStock/${key3ft}`);

    const [snap4ft, snap3ft] = await Promise.all([get(stock4ftRef), get(stock3ftRef)]);
    
    const stock4ft: PaperRollStockItem | null = snap4ft.exists() ? snap4ft.val() : null;
    const stock3ft: PaperRollStockItem | null = snap3ft.exists() ? snap3ft.val() : null;
    
    const net4ft = stock4ft ? (stock4ft.totalProcured || 0) - (stock4ft.usedWeight || 0) - (stock4ft.damagedWeight || 0) - (stock4ft.blockedWeight || 0) : 0;
    const net3ft = stock3ft ? (stock3ft.totalProcured || 0) - (stock3ft.usedWeight || 0) - (stock3ft.damagedWeight || 0) - (stock3ft.blockedWeight || 0) : 0;
    
    let remainingToBlock = weightToBlock;

    if (net4ft > 0) {
        const blockFrom4ft = Math.min(remainingToBlock, net4ft);
        await update(stock4ftRef, { blockedWeight: increment(blockFrom4ft) });
        remainingToBlock -= blockFrom4ft;
    }
    
    if (remainingToBlock > 0 && net3ft > 0) {
         const blockFrom3ft = Math.min(remainingToBlock, net3ft);
        await update(stock3ftRef, { blockedWeight: increment(blockFrom3ft) });
        remainingToBlock -= blockFrom3ft;
    }

    // If there's still weight to block and neither had enough net stock,
    // we just add it to the one with the most gross stock available as a fallback.
    if (remainingToBlock > 0) {
        if (net4ft >= net3ft) {
            await update(stock4ftRef, { blockedWeight: increment(remainingToBlock) });
        } else {
            await update(stock3ftRef, { blockedWeight: increment(remainingToBlock) });
        }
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
