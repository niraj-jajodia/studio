

import { db } from "@/lib/firebase";
import { AcRoomPaperStockItem, ChemicalStockItem, Order, OrderItem, PvcStockItem, RawBoardStockItem, ReadyBoardStockItem } from "@/lib/types";
import { get, ref, update, push, set, increment, remove } from "firebase/database";

const inventoryRef = ref(db, 'inventory');
const rawBoardStockRef = ref(db, 'inventory/rawBoardStock');
const paperRollStockRef = ref(db, 'inventory/paperRollStock');
const readyBoardStockRef = ref(db, 'inventory/readyBoardStock');
const acRoomPaperStockRef = ref(db, 'inventory/acRoomPaperStock');
const chemicalStockRef = ref(db, 'inventory/chemicalStock');
const pvcStockRef = ref(db, 'inventory/pvcStock');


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

export async function updateRawBoardStockItem(key: string, updates: { totalOrder: number }): Promise<void> {
    const itemRef = ref(db, `inventory/rawBoardStock/${key}`);
    return update(itemRef, {
        totalOrder: increment(updates.totalOrder),
    });
}

export async function updateRawBoardStockForOrderEdit(oldItems: OrderItem[], newItems: OrderItem[]): Promise<void> {
    const updates: Record<string, any> = {};

    const oldQtyMap = oldItems.reduce((acc, item) => {
        if (!item.isFulfilledFromStock) {
            const key = `${item.boardType}-${String(item.thickness).replace('.', '_')}-${item.size}`;
            acc[key] = (acc[key] || 0) + item.quantity;
        }
        return acc;
    }, {} as Record<string, number>);
    
    const newQtyMap = newItems.reduce((acc, item) => {
        if (!item.isFulfilledFromStock) {
            const key = `${item.boardType}-${String(item.thickness).replace('.', '_')}-${item.size}`;
            acc[key] = (acc[key] || 0) + item.quantity;
        }
        return acc;
    }, {} as Record<string, number>);

    const allKeys = new Set([...Object.keys(oldQtyMap), ...Object.keys(newQtyMap)]);
    
    allKeys.forEach(key => {
        const oldQty = oldQtyMap[key] || 0;
        const newQty = newQtyMap[key] || 0;
        const diff = newQty - oldQty;
        
        if (diff !== 0) {
            updates[key] = { totalOrder: increment(diff) };
        }
    });

    if (Object.keys(updates).length > 0) {
        return update(rawBoardStockRef, updates);
    }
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


export async function getReadyBoardStock(): Promise<ReadyBoardStockItem[]> {
    try {
        const snapshot = await get(readyBoardStockRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const items = Object.values(data) as ReadyBoardStockItem[];
            return items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        }
        return [];
    } catch (error) {
        console.error("Firebase read failed for ready board stock:", error);
        return [];
    }
}

export async function addReadyBoardStock(item: Omit<ReadyBoardStockItem, 'id' | 'createdAt'>): Promise<ReadyBoardStockItem> {
    const newEntryRef = push(readyBoardStockRef);
    const newId = newEntryRef.key;
    if (!newId) throw new Error("Failed to generate new ready board stock ID.");

    const newEntry: ReadyBoardStockItem = {
        ...item,
        id: newId,
        createdAt: new Date().toISOString(),
    };

    await set(newEntryRef, newEntry);
    return newEntry;
}

export async function setReadyBoardStock(items: ReadyBoardStockItem[]): Promise<void> {
    const dataToSave = items.reduce((acc, item) => {
        const key = item.id || `item-${Date.now()}-${Math.random()}`; // Ensure key exists
        acc[key] = { ...item, id: key };
        return acc;
    }, {} as Record<string, ReadyBoardStockItem>);

    return set(readyBoardStockRef, dataToSave);
}

type FulfillFromStockParams = {
    order: Order;
    orderItem: OrderItem;
    readyStockItem: ReadyBoardStockItem;
    fulfilledQuantity: number;
}

export async function fulfillFromReadyStock(params: FulfillFromStockParams): Promise<void> {
    const { order, orderItem, readyStockItem, fulfilledQuantity } = params;

    // 1. Decrement the generic 'stock' item
    const genericStockItemRef = ref(db, `inventory/readyBoardStock/${readyStockItem.id}`);
    const newQuantity = readyStockItem.readyQuantity - fulfilledQuantity;

    if (newQuantity <= 0) {
        await remove(genericStockItemRef);
    } else {
        await update(genericStockItemRef, {
            readyQuantity: newQuantity
        });
    }

    // 2. Decrement the corresponding raw board 'totalOrder' since it's fulfilled from stock
    const thicknessString = String(readyStockItem.thickness).replace(/\./g, '_');
    const rawStockKey = `${readyStockItem.boardType}-${thicknessString}-${readyStockItem.size}`;
    const rawStockItemRef = ref(db, `inventory/rawBoardStock/${rawStockKey}`);
    await update(rawStockItemRef, {
        totalOrder: increment(-fulfilledQuantity)
    });
}

export async function revertReadyStockAllocation(itemToRevert: OrderItem, quantityToRevert: number, sourceStockItemId: string, isTemporary: boolean): Promise<void> {
    const stockItemRef = ref(db, `inventory/readyBoardStock/${sourceStockItemId}`);
    
    // Increment the generic stock item back
    await update(stockItemRef, {
        readyQuantity: increment(quantityToRevert)
    });

    if (!isTemporary) {
        // Increment the raw board order back as the demand is now on production
        const thicknessString = String(itemToRevert.thickness).replace(/\./g, '_');
        const rawStockKey = `${itemToRevert.boardType}-${thicknessString}-${itemToRevert.size}`;
        const rawStockItemRef = ref(db, `inventory/rawBoardStock/${rawStockKey}`);
        await update(rawStockItemRef, {
            totalOrder: increment(quantityToRevert)
        });
    }
}


export async function updateFulfilledStockOrderId(placeholderId: string, finalOrderId: string): Promise<void> {
    const snapshot = await get(readyBoardStockRef);
    if (!snapshot.exists()) return;

    const allStock: Record<string, ReadyBoardStockItem> = snapshot.val();
    const updates: Record<string, any> = {};

    for (const key in allStock) {
        if (allStock[key].orderId === placeholderId) {
            updates[`/${key}/orderId`] = finalOrderId;
        }
    }

    if (Object.keys(updates).length > 0) {
        await update(readyBoardStockRef, updates);
    }
}


export async function getAcRoomPaperStock(): Promise<Record<string, AcRoomPaperStockItem>> {
    try {
        const snapshot = await get(acRoomPaperStockRef);
        if (snapshot.exists()) {
            return snapshot.val();
        }
        return {};
    } catch (error) {
        console.error("Firebase read failed for AC Room paper stock:", error);
        return {};
    }
}

export async function updateAcRoomPaperStock(updates: Record<string, Partial<AcRoomPaperStockItem>>): Promise<void> {
    return update(acRoomPaperStockRef, updates);
}

export async function getChemicalStock(): Promise<Record<string, ChemicalStockItem>> {
    try {
        const snapshot = await get(chemicalStockRef);
        if (snapshot.exists()) {
            return snapshot.val();
        }
        return {};
    } catch (error) {
        console.error("Firebase read failed for chemical stock:", error);
        return {};
    }
}

export async function updateChemicalStock(updates: Record<string, Partial<ChemicalStockItem>>): Promise<void> {
    return update(chemicalStockRef, updates);
}


export async function getPvcStock(): Promise<Record<string, PvcStockItem>> {
    try {
        const snapshot = await get(pvcStockRef);
        if (snapshot.exists()) {
            return snapshot.val();
        }
        return {};
    } catch (error) {
        console.error("Firebase read failed for PVC stock:", error);
        return {};
    }
}

export async function updatePvcStock(updates: Record<string, Partial<PvcStockItem>>): Promise<void> {
    return update(pvcStockRef, updates);
}
