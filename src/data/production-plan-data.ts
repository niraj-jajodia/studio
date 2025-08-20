
import { db } from "@/lib/firebase";
import { DryerPlanEntry } from "@/lib/types";
import { get, ref, remove, set, push } from "firebase/database";

const getDryerPlanRefForDate = (date: string) => ref(db, `productionPlan/${date}/dryer`);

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
