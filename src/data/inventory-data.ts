
import { db } from "@/lib/firebase";
import { RawBoardStockItem } from "@/lib/types";
import { get, ref, update } from "firebase/database";

const rawBoardStockRef = ref(db, 'rawBoardStock');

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

export async function updateRawBoardStock(updates: Record<string, RawBoardStockItem>): Promise<void> {
    return update(rawBoardStockRef, updates);
}
