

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
    const snapshot = await get(itemRef);
    if (!snapshot.exists()) {
        await set(itemRef, { totalOrder: 0 }); // Initialize if not present
    }
    return update(itemRef, {
        totalOrder: increment(updates.totalOrder),
    });
}

export async function revertRawBoardStock(item: OrderItem): Promise<void> {
    if (!item?.boardType || item.isFulfilledFromStock) return; // Don't revert raw stock for fulfilled items
    const key = `${item.boardType}-${String(item.thickness).replace('.', '_')}-${item.size}`;
    const itemRef = ref(db, `inventory/rawBoardStock/${key}`);
    const snapshot = await get(itemRef);
    if (snapshot.exists()) {
        await update(itemRef, {
            totalOrder: increment(-item.quantity),
        });
    }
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
            updates[`${key}/totalOrder`] = increment(diff);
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

export async function createReadyBoardStockForOrderItem(order: Order, item: OrderItem): Promise<void> {
    // Only create if not fulfilled from stock
    if (item.isFulfilledFromStock) return;
    
    const stockItemId = `${order.id}-${item.id}`;
    const stockItemRef = ref(db, `inventory/readyBoardStock/${stockItemId}`);
    const newStockItem: ReadyBoardStockItem = {
        id: stockItemId,
        orderId: order.id,
        orderItemId: item.id,
        customerName: order.customerName,
        boardType: item.boardType,
        thickness: item.thickness,
        size: item.size,
        lamination: item.lamination,
        side1Design: item.side1Design,
        side2Design: item.side2Design,
        laminateFinish: item.laminateFinish,
        pvc: item.pvc,
        orderQuantity: item.quantity,
        readyQuantity: 0,
        createdAt: new Date().toISOString(),
    };
    await set(stockItemRef, newStockItem);
}

export async function deleteReadyBoardStockForOrderItem(orderId: string, itemId: string): Promise<void> {
    const snapshot = await get(readyBoardStockRef);
    if (!snapshot.exists()) return;

    const allStock: Record<string, ReadyBoardStockItem> = snapshot.val();
    let keyToDelete: string | null = null;
    
    // Find the key of the stock item that matches both orderId and orderItemId
    for (const key in allStock) {
        const stockItem = allStock[key];
        if (stockItem.orderId === orderId && stockItem.orderItemId === itemId) {
            keyToDelete = key;
            break;
        }
    }

    if (keyToDelete) {
        const stockItemRef = ref(db, `inventory/readyBoardStock/${keyToDelete}`);
        await remove(stockItemRef);
    }
}

export async function deleteReadyBoardStockForOrder(orderId: string): Promise<void> {
    const snapshot = await get(readyBoardStockRef);
    if (!snapshot.exists()) return;

    const allStock: Record<string, ReadyBoardStockItem> = snapshot.val();
    const updates: Record<string, null> = {};

    for (const key in allStock) {
        if (allStock[key].orderId === orderId) {
            updates[key] = null;
        }
    }

    if (Object.keys(updates).length > 0) {
        await update(readyBoardStockRef, updates);
    }
}


export async function updateReadyBoardStockForOrderEdit(oldOrder: Order, newOrder: Order): Promise<void> {
    const oldItemsMap = new Map(oldOrder.items.map(item => [item.id, item]));
    const newItemsMap = new Map(newOrder.items.map(item => [item.id, item]));

    for (const [id, oldItem] of oldItemsMap.entries()) {
        const newItem = newItemsMap.get(id);
        
        // Skip items that were fulfilled from stock, as they are managed separately
        if (oldItem.isFulfilledFromStock) continue;

        const stockItemId = `${oldOrder.id}-${id}`;
        const stockItemRef = ref(db, `inventory/readyBoardStock/${stockItemId}`);
        
        if (!newItem) {
            // Item was deleted
            await remove(stockItemRef);
        } else if (newItem.quantity !== oldItem.quantity) {
            // Item quantity was updated
            await update(stockItemRef, { orderQuantity: newItem.quantity });
        }
    }

    for (const [id, newItem] of newItemsMap.entries()) {
        if (!oldItemsMap.has(id)) {
            // Item was added
            await createReadyBoardStockForOrderItem({ ...newOrder, id: oldOrder.id }, newItem);
        }
    }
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
    fulfilledQuantity: number;
    remainingQuantity?: number;
};

export async function fulfillFromReadyStock(order: Order, item: OrderItem, stockItemToUse: ReadyBoardStockItem, params: FulfillFromStockParams): Promise<void> {
    const { fulfilledQuantity, remainingQuantity } = params;

    // 1. Decrement the generic 'stock' item
    const genericStockItemRef = ref(db, `inventory/readyBoardStock/${stockItemToUse.id}`);
    const newStockQuantity = stockItemToUse.readyQuantity - fulfilledQuantity;

    if (newStockQuantity <= 0) {
        await remove(genericStockItemRef);
    } else {
        await update(genericStockItemRef, {
            readyQuantity: newStockQuantity
        });
    }
    
    const newStockItemId = `${order.id}-${item.id}`;
    const newStockItemRef = ref(db, `inventory/readyBoardStock/${newStockItemId}`);
    
    // 2. Create a new record linked to the order for the fulfilled portion
    const newStockRecord: ReadyBoardStockItem = {
        id: newStockItemId,
        orderId: order.id,
        orderItemId: item.id,
        customerName: order.customerName,
        boardType: item.boardType,
        thickness: item.thickness,
        size: item.size,
        lamination: item.lamination,
        side1Design: item.side1Design,
        side2Design: item.side2Design,
        laminateFinish: item.laminateFinish,
        pvc: item.pvc,
        readyQuantity: fulfilledQuantity,
        orderQuantity: fulfilledQuantity, // The order qty for this record is what was fulfilled
        createdAt: new Date().toISOString(),
    };
    await set(newStockItemRef, newStockRecord);

    // 3. If there's a remaining quantity, update raw board stock demand
    if (remainingQuantity && remainingQuantity > 0) {
        const rawStockKey = `${item.boardType}-${String(item.thickness).replace('.','_')}-${item.size}`;
        await updateRawBoardStockItem(rawStockKey, { totalOrder: remainingQuantity });
    }
}

export async function revertReadyStockAllocation(itemToRevert: OrderItem, quantityToRevert: number, sourceStockItemId: string): Promise<void> {
    const stockItemRef = ref(db, `inventory/readyBoardStock/${sourceStockItemId}`);
    
    const snapshot = await get(stockItemRef);

    if(snapshot.exists()){
         // If it exists, just increment the quantity
        await update(stockItemRef, {
            readyQuantity: increment(quantityToRevert)
        });
    } else {
        // If it was deleted (because its quantity became 0), recreate it.
        const newStockItem: ReadyBoardStockItem = {
            id: sourceStockItemId,
            orderId: "Stock",
            boardType: itemToRevert.boardType,
            thickness: itemToRevert.thickness,
            size: itemToRevert.size,
            lamination: itemToRevert.lamination,
            side1Design: itemToRevert.side1Design,
            side2Design: itemToRevert.side2Design,
            laminateFinish: itemToRevert.laminateFinish,
            pvc: itemToRevert.pvc,
            readyQuantity: quantityToRevert,
            orderQuantity: 0,
            createdAt: new Date().toISOString(),
        };
        await set(stockItemRef, newStockItem);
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
