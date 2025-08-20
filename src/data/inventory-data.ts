
import { db } from "@/lib/firebase";
import { PaperRollStockItem, RawBoardStockItem } from "@/lib/types";
import { get, ref, update } from "firebase/database";

const rawBoardStockRef = ref(db, 'inventory/rawBoardStock');
const paperRollStockRef = ref(db, 'inventory/paperRollStock');


export async function getRawBoardStock(): Promise<Record<string, RawBoardStockItem>> {
    try {
        const snapshot = await get(rawBoardStockRef);
        if (snapshot.exists()) {
            return snapshot.val();
        }
        return {};
    } catch (error) {
        console.error("Firebase read failed for raw board stock:", error);
        return {};
    }
}

export async function updateRawBoardStock(updates: Record<string, Partial<RawBoardStockItem>>): Promise<void> {
    return update(rawBoardStockRef, updates);
}

export async function getPaperRollStock(): Promise<Record<string, PaperRollStockItem>> {
    try {
        const snapshot = await get(paperRollStockRef);
        if (snapshot.exists()) {
            return snapshot.val();
        }
        return {};
    } catch (error) {
        console.error("Firebase read failed for paper roll stock:", error);
        return {};
    }
}

export async function updatePaperRollStock(updates: Record<string, Partial<PaperRollStockItem>>): Promise<void> {
    return update(paperRollStockRef, updates);
}
