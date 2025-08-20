
import { db } from "@/lib/firebase";
import { DryerPlanEntry } from "@/lib/types";
import { get, ref, remove, set, push } from "firebase/database";

const dryerPlanRef = ref(db, 'productionPlan/dryer');

export async function addDryerPlanEntry(entry: Omit<DryerPlanEntry, 'id' | 'createdAt'>): Promise<DryerPlanEntry> {
    const newEntryRef = push(dryerPlanRef);
    const newId = newEntryRef.key;
    if (!newId) throw new Error("Failed to generate a new plan entry ID.");

    const newEntry: DryerPlanEntry = {
        ...entry,
        id: newId,
        createdAt: new Date().toISOString(),
    };
    
    await set(newEntryRef, newEntry);
    return newEntry;
}

export async function getDryerPlanEntries(): Promise<DryerPlanEntry[]> {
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

export async function deleteDryerPlanEntry(id: string): Promise<void> {
    const entryRef = ref(db, `productionPlan/dryer/${id}`);
    const snapshot = await get(dryerPlanRef);
    if(snapshot.exists()){
        const data = snapshot.val();
        const entryKey = Object.keys(data).find(key => data[key].id === id);
        if (entryKey) {
            const entryToDeleteRef = ref(db, `productionPlan/dryer/${entryKey}`);
            return remove(entryToDeleteRef);
        }
    }
}
