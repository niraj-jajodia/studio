

// @ts-nocheck
import { db, storage } from "@/lib/firebase";
import { AcRoomPaperStockItem, ChemicalStockItem, OrderItem, PaperRollSupply, PvcStockItem, RawBoardStockItem, RawBoardSupply, ReadyBoardStockItem, ChemicalSupply, PvcSupply, StockAllocation, Order, FulfillInventoryMapping, GoodsReturn, PackingPlanEntry, ProductionShift } from "@/lib/types";
import { get, ref, update, push, set, increment, remove, query, orderByChild, equalTo, onValue } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";
import { getOrderByIdFirebase, updateOrderFirebase } from "./firebase-data";

const inventoryRef = ref(db, 'inventory');
const rawBoardStockRef = ref(db, 'inventory/rawBoardStock');
const paperRollStockRef = ref(db, 'inventory/paperRollStock');
const readyBoardStockRef = ref(db, 'inventory/readyBoardStock');
const acRoomPaperStockRef = ref(db, 'inventory/acRoomPaperStock');
const chemicalStockRef = ref(db, 'inventory/chemicalStock');
const pvcStockRef = ref(db, 'inventory/pvcStock');
const rawBoardSupplyRef = ref(db, 'incomingStock/rawBoardSupply');
const paperRollSupplyRef = ref(db, 'incomingStock/paperRollSupply');
const chemicalSupplyRef = ref(db, 'incomingStock/chemicalSupply');
const pvcSupplyRef = ref(db, 'incomingStock/pvcSupply');
const fulfillPaperInventoryMappingRef = ref(db, 'fulfillPaperInventoryMapping');
const goodsReturnsRef = ref(db, 'goodsReturns');
const fulfillInventoryMappingRef = ref(db, 'fulfillInventoryMapping');


export const createStockKey = (design: string, size: string) => {
    // Firebase keys can't contain ., $, #, [, ], /, or ASCII control characters.
    const safeDesign = design.replace(/[.$#[\]/]/g, '_');
    const safeSize = size.replace(/\*/g, 'x');
    return `${safeDesign}-${safeSize}`;
}

export const getStockKeyForRawBoardItem = (item: { boardType: string; thickness: number; size: string; }) => {
    return `${item.boardType}-${String(item.thickness).replace('.', '_')}-${item.size}`;
};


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

export async function updateRawBoardStockForOrderEdit(oldItems: OrderItem[] | null, newItems: OrderItem[]): Promise<Record<string, any>> {
    const stockChanges: Record<string, { orderChange: number }> = {};

    const processItem = (item: OrderItem, quantity: number) => {
        // This is the key fix: Completely ignore items that are fulfilled from ready stock.
        if (item.isFulfilledFromStock) return;

        const key = getStockKeyForRawBoardItem(item);
        if (!stockChanges[key]) {
            stockChanges[key] = { orderChange: 0 };
        }
        stockChanges[key].orderChange += quantity;
    };

    // Revert the old items' `totalOrder` reservations, but only if they were not fulfilled from stock.
    (oldItems || []).forEach(item => {
        if (!item.isFulfilledFromStock) {
            processItem(item, -item.quantity);
        }
    });

    // Apply the new items' `totalOrder` reservations, only if they are not fulfilled from stock.
    (newItems || []).forEach(item => {
        if (!item.isFulfilledFromStock) {
            processItem(item, item.quantity);
        }
    });
    
    // Construct the final firebase update object
    const finalUpdates: Record<string, any> = {};
    for (const key in stockChanges) {
        const { orderChange } = stockChanges[key];
        if (orderChange !== 0) {
            finalUpdates[`inventory/rawBoardStock/${key}/totalOrder`] = increment(orderChange);
        }
    }
    
    return finalUpdates;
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

export async function updatePaperRollStock(items: Record<string, PaperRollStockItem>): Promise<void> {
    const itemsArray = Array.isArray(items) ? items : Object.values(items);
    const dataToSave = itemsArray.reduce((acc, item) => {
        const key = item.key;
        if (key) {
            acc[key] = {
                key: item.key,
                designName: item.designName,
                width: item.width,
                totalProcured: item.totalProcured || 0,
                usedWeight: item.usedWeight || 0,
                damagedWeight: item.damagedWeight || 0,
                blockedWeight: item.blockedWeight || 0,
                inventoryAdjustment: item.inventoryAdjustment || 0,
            };
        }
        return acc;
    }, {} as Record<string, PaperRollStockItem>);

    return update(paperRollStockRef, dataToSave);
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

export async function updateReadyBoardStockQuantity(stockId: string, newQuantity: number): Promise<void> {
    const stockItemRef = ref(db, `inventory/readyBoardStock/${stockId}/readyQuantity`);
    return set(stockItemRef, newQuantity);
}

export async function incrementReadyBoardStockQuantity(stockId: string, quantityToAdd: number): Promise<void> {
    const stockItemRef = ref(db, `inventory/readyBoardStock/${stockId}/readyQuantity`);
    return set(stockItemRef, increment(quantityToAdd));
}

export async function deleteReadyBoardStock(stockId: string): Promise<void> {
    const stockItemRef = ref(db, `inventory/readyBoardStock/${stockId}`);
    return remove(stockItemRef);
}

export async function deleteReadyBoardStockByOrderItem(orderId: string, item: OrderItem): Promise<Record<string, any>> {
    const updates: Record<string, any> = {};
    const q = query(readyBoardStockRef, orderByChild('orderItemId'), equalTo(item.id));
    const snapshot = await get(q);
    if (snapshot.exists()) {
        const stockItems = snapshot.val();
        const keyToDelete = Object.keys(stockItems).find(key => stockItems[key].orderId === orderId);
        if (keyToDelete) {
            updates[`inventory/readyBoardStock/${keyToDelete}`] = null;
        }
    }
    return updates;
}



export async function findOrCreateGenericReadyStock(itemSpec: Omit<ReadyBoardStockItem, 'id' | 'createdAt' | 'orderId' | 'orderItemId' | 'customerName' | 'readyQuantity' | 'orderQuantity'>): Promise<string> {
    const q = query(readyBoardStockRef, orderByChild('orderId'), equalTo('Stock'));
    const snapshot = await get(q);

    let foundKey: string | null = null;
    if (snapshot.exists()) {
        const stockItems = snapshot.val();
        foundKey = Object.keys(stockItems).find(key => {
            const stockItem = stockItems[key];
            return (
                stockItem.boardType === itemSpec.boardType &&
                stockItem.thickness === itemSpec.thickness &&
                stockItem.size === itemSpec.size &&
                stockItem.lamination === itemSpec.lamination &&
                stockItem.laminateFinish === itemSpec.laminateFinish &&
                stockItem.side1Design === itemSpec.side1Design &&
                stockItem.side2Design === itemSpec.side2Design &&
                stockItem.pvc === (itemSpec.pvc || "No PVC")
            );
        }) || null;
    }

    if (foundKey) {
        return foundKey;
    } else {
        const newStockItem = await addReadyBoardStock({
            boardType: itemSpec.boardType,
            thickness: itemSpec.thickness,
            size: itemSpec.size,
            lamination: itemSpec.lamination,
            side1Design: itemSpec.side1Design,
            side2Design: itemSpec.side2Design,
            laminateFinish: itemSpec.laminateFinish,
            pvc: itemSpec.pvc || 'No PVC',
            orderId: 'Stock',
            orderItemId: '',
            customerName: '',
            readyQuantity: 0,
            orderQuantity: 0,
        });
        return newStockItem.id;
    }
}



export async function updateReadyBoardStockForFulfillment(
    orderItem: OrderItem, 
    order: Order,
): Promise<Record<string, any>> {
    const { fulfilledFromStockId, quantity } = orderItem;
    if (!fulfilledFromStockId || !quantity) return {};
    
    const sourceStockRef = ref(db, `inventory/readyBoardStock/${fulfilledFromStockId}`);
    const sourceStockSnap = await get(sourceStockRef);
    if (!sourceStockSnap.exists()) {
        throw new Error(`Source stock item ${fulfilledFromStockId} not found.`);
    }
    const sourceStockItem = { ...sourceStockSnap.val(), id: fulfilledFromStockId };

    const updates: Record<string, any> = {};

    // 1. Decrement the source stock item's readyQuantity
    updates[`inventory/readyBoardStock/${fulfilledFromStockId}/readyQuantity`] = increment(-quantity);
    
    // 2. Check if a record for this exact order item already exists in ready stock
    const q = query(readyBoardStockRef, orderByChild('orderItemId'), equalTo(orderItem.id));
    const existingSnapshot = await get(q);
    
    let existingFulfilledId: string | null = null;
    if(existingSnapshot.exists()) {
        const results = existingSnapshot.val();
        existingFulfilledId = Object.keys(results).find(key => results[key].orderId === order.id) || null;
    }

    let fulfilledRecordId: string;

    if (existingFulfilledId) {
        // If it exists, just increment its quantity. It's still "ready", just specifically for this order.
        updates[`inventory/readyBoardStock/${existingFulfilledId}/readyQuantity`] = increment(quantity);
        fulfilledRecordId = existingFulfilledId;
    } else {
        // If not, create a new entry for the fulfilled item.
        const newFulfilledRef = push(readyBoardStockRef);
        fulfilledRecordId = newFulfilledRef.key!;
        if (!fulfilledRecordId) throw new Error("Could not generate new ID for fulfilled stock record.");
        
        const fulfilledRecord: ReadyBoardStockItem = {
            ...orderItem, 
            id: fulfilledRecordId,
            orderId: order.id,
            customerName: order.customerName,
            orderItemId: orderItem.id,
            readyQuantity: quantity, 
            orderQuantity: orderItem.quantity,
            createdAt: new Date().toISOString(),
        };
        updates[`inventory/readyBoardStock/${fulfilledRecordId}`] = fulfilledRecord;
    }
    
    // 3. Create the fulfillment mapping record
    const newMappingRef = push(fulfillInventoryMappingRef);
    const fulfillmentId = newMappingRef.key;
    if (!fulfillmentId) throw new Error("Could not generate a new ID for fulfillment mapping.");

    const mappingRecord: FulfillInventoryMapping = {
        fulfillmentId,
        orderId: order.id,
        orderItemId: orderItem.id!,
        timestamp: new Date().toISOString(),
        fulfilledQuantity: quantity,
        sourceStockItem: sourceStockItem,
        fulfilledRecordId: fulfilledRecordId,
    };
    updates[`fulfillInventoryMapping/${fulfillmentId}`] = mappingRecord;

    return updates;
}


export async function findFulfilledReadyStockByOrderItem(orderId: string, orderItemId: string): Promise<ReadyBoardStockItem[]> {
  const q = query(readyBoardStockRef, orderByChild('orderItemId'), equalTo(orderItemId));
  const snapshot = await get(q);
  if (!snapshot.exists()) return [];

  const stockItems = snapshot.val() as Record<string, ReadyBoardStockItem>;
  return Object.values(stockItems).filter(item => item.orderId === orderId && item.isFulfilledFromStock);
}

export async function revertReadyBoardStockQuantity(orderId: string, orderItemId: string): Promise<Record<string, any>> {
    if (!orderId || !orderItemId) {
        console.warn("Skipping stock reversion due to missing IDs.");
        return {};
    }

    const mappingQuery = query(fulfillInventoryMappingRef, orderByChild('orderItemId'), equalTo(orderItemId));
    const mappingSnapshot = await get(mappingQuery);

    if (!mappingSnapshot.exists()) {
        console.warn(`No fulfillment mapping found for order item ${orderItemId} in order ${orderId}. Cannot revert stock.`);
        return {};
    }
    
    const updates: Record<string, any> = {};
    const allMappings = mappingSnapshot.val() as Record<string, FulfillInventoryMapping>;
    const keyToDelete = Object.keys(allMappings).find(key => allMappings[key].orderId === orderId);

    if (!keyToDelete) {
        console.warn(`Specific fulfillment mapping for order ${orderId} not found.`);
        return {};
    }

    const mapping = allMappings[keyToDelete];
    const { sourceStockItem, fulfilledRecordId, fulfilledQuantity } = mapping;

    if (!sourceStockItem?.id || !fulfilledRecordId || !fulfilledQuantity) {
        throw new Error("Cannot revert stock: fulfillment mapping record is incomplete.");
    }
    
    // Increment the generic "Stock" item's readyQuantity back.
    updates[`inventory/readyBoardStock/${sourceStockItem.id}/readyQuantity`] = increment(fulfilledQuantity);
    
    // Delete the order-specific fulfilled item record.
    updates[`inventory/readyBoardStock/${fulfilledRecordId}`] = null;
    
    // Delete the mapping record itself.
    updates[`fulfillInventoryMapping/${keyToDelete}`] = null;
    
    return updates;
}


export async function setReadyBoardStock(items: Record<string, ReadyBoardStockItem> | ReadyBoardStockItem[]): Promise<void> {
    const itemsArray = Array.isArray(items) ? items : Object.values(items);
    const dataToSave = itemsArray.reduce((acc, item) => {
        const key = item.id || `item-${Date.now()}-${Math.random()}`; // Ensure key exists
        acc[key] = { ...item, id: key };
        return acc;
    }, {} as Record<string, ReadyBoardStockItem>);

    return set(readyBoardStockRef, dataToSave);
}

export async function moveFulfilledToStock(itemToMove: ReadyBoardStockItem): Promise<void> {
    if (!itemToMove || itemToMove.orderId === 'Stock' || itemToMove.readyQuantity <= 0) {
        throw new Error("Invalid item provided for moving to stock.");
    }
    const updates: Record<string, any> = {};

    // 1. Find or create the generic stock item
    const genericStockId = await findOrCreateGenericReadyStock(itemToMove);

    // 2. Increment the quantity of the generic stock item
    updates[`inventory/readyBoardStock/${genericStockId}/readyQuantity`] = increment(itemToMove.readyQuantity);

    // 3. Delete the original order-specific stock item
    updates[`inventory/readyBoardStock/${itemToMove.id}`] = null;

    // 4. Update the original order item to reflect it's no longer fulfilled.
    if (itemToMove.orderId && itemToMove.orderItemId) {
        const order = await getOrderByIdFirebase(itemToMove.orderId);
        if (order) {
            const itemIndex = order.items.findIndex(i => i.id === itemToMove.orderItemId);
            if(itemIndex > -1) {
                updates[`orders/${order.id}/items/${itemIndex}/isFulfilledFromStock`] = false;
                updates[`orders/${order.id}/items/${itemIndex}/fulfilledFromStockId`] = '';
                // The status will be handled by the production flow now.
            }
        }
        
        // 5. Delete the mapping record
        const mappingQuery = query(fulfillInventoryMappingRef, orderByChild('orderItemId'), equalTo(itemToMove.orderItemId));
        const mappingSnapshot = await get(mappingQuery);
        if (mappingSnapshot.exists()) {
             const allMappings = mappingSnapshot.val() as Record<string, FulfillInventoryMapping>;
             const keyToDelete = Object.keys(allMappings).find(key => allMappings[key].orderId === itemToMove.orderId);
             if (keyToDelete) {
                updates[`fulfillInventoryMapping/${keyToDelete}`] = null;
             }
        }
    }


    // Execute all updates atomically
    return update(ref(db), updates);
}

export async function moveOrderItemToGenericStock(oldItem: OrderItem): Promise<Record<string, any>> {
    const updates: Record<string, any> = {};

    // Find the order-specific ready stock item created for this order item.
    const q = query(readyBoardStockRef, orderByChild('orderItemId'), equalTo(oldItem.id));
    const snapshot = await get(q);

    if (!snapshot.exists()) {
        // No ready stock was ever created for this item, so nothing to move.
        return {};
    }

    const stockItems = snapshot.val();
    const readyStockKey = Object.keys(stockItems).find(key => stockItems[key].orderId === oldItem.orderId);
    
    if (!readyStockKey) {
        return {};
    }
    
    const readyStockItem: ReadyBoardStockItem = stockItems[readyStockKey];

    if (readyStockItem.readyQuantity > 0) {
        // Find or create a generic 'Stock' item with the same specs.
        const genericStockId = await findOrCreateGenericReadyStock(readyStockItem);
        // Increment the generic stock's quantity.
        updates[`inventory/readyBoardStock/${genericStockId}/readyQuantity`] = increment(readyStockItem.readyQuantity);
    }
    
    // Delete the original order-specific ready stock item.
    updates[`inventory/readyBoardStock/${readyStockKey}`] = null;

    return updates;
}


export async function finalizeFulfilledItemAndMoveToStock(orderId: string, orderItemId: string, justDeleteRecord: boolean = false): Promise<Record<string, any>> {
    const updates: Record<string, any> = {};

    const mappingQuery = query(fulfillInventoryMappingRef, orderByChild('orderItemId'), equalTo(orderItemId));
    const mappingSnapshot = await get(mappingQuery);
    if (!mappingSnapshot.exists()) {
        if(justDeleteRecord) {
            const stockDeletionUpdates = await deleteReadyBoardStockByOrderItem(orderId, { id: orderItemId } as OrderItem);
            Object.assign(updates, stockDeletionUpdates);
        }
        return updates;
    }
    
    const allMappings = mappingSnapshot.val() as Record<string, FulfillInventoryMapping>;
    const fulfillmentKey = Object.keys(allMappings).find(key => allMappings[key].orderId === orderId);

    if (!fulfillmentKey) return updates;

    const mapping = allMappings[fulfillmentKey];
    const { sourceStockItem, fulfilledRecordId, fulfilledQuantity } = mapping;

    if (justDeleteRecord) {
        // Just delete the order-specific ready board stock item
        if (fulfilledRecordId) {
            updates[`inventory/readyBoardStock/${fulfilledRecordId}`] = null;
        }
    } else {
        // Full finalization: move quantity to generic stock
        if (sourceStockItem && fulfilledQuantity > 0) {
            // Find or create a generic stock item matching the source item's specs
            const genericStockId = await findOrCreateGenericReadyStock(sourceStockItem);
            updates[`inventory/readyBoardStock/${genericStockId}/readyQuantity`] = increment(fulfilledQuantity);
        }
        // Delete the fulfilled record
        if (fulfilledRecordId) {
            updates[`inventory/readyBoardStock/${fulfilledRecordId}`] = null;
        }
    }
    
    // Always delete the mapping record
    updates[`fulfillInventoryMapping/${fulfillmentKey}`] = null;

    return updates;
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
    const updatesToSave: Record<string, any> = {};
    for(const key in updates) {
        updatesToSave[key] = { 
            quantity: updates[key]?.quantity || 0,
            blocked: updates[key]?.blocked || 0,
        };
    }
    return update(acRoomPaperStockRef, updatesToSave);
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


// --- Raw Board Supply ---

async function uploadRawBoardReport(supplyId: string, file: File): Promise<{ url: string; fileName: string }> {
    const filePath = `incomingStock/rawBoardSupply/${supplyId}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { url: downloadUrl, fileName: file.name };
}

export async function addRawBoardSupply(supplyData: Omit<RawBoardSupply, 'id' | 'createdAt' | 'updatedAt' | 'isApproved'> & { reportFile?: File }): Promise<RawBoardSupply> {
    const newSupplyRef = push(rawBoardSupplyRef);
    const newId = newSupplyRef.key;
    if (!newId) throw new Error("Failed to generate a new supply ID.");
    
    const { reportFile, ...restOfData } = supplyData;
    let uploadResult: { url?: string; fileName?: string } | null = null;

    if (reportFile) {
        uploadResult = await uploadRawBoardReport(newId, reportFile);
    }
    
    const now = new Date().toISOString();
    const newSupply: RawBoardSupply = {
        ...restOfData,
        id: newId,
        createdAt: now,
        updatedAt: now,
        isApproved: false,
        ...(uploadResult?.url && { reportUrl: uploadResult.url }),
        ...(uploadResult?.fileName && { reportFileName: uploadResult.fileName }),
    };
    
    const stockUpdates: Record<string, any> = {};
    newSupply.items.forEach(item => {
        const key = getStockKeyForRawBoardItem(item);
        stockUpdates[`${key}/totalProcured`] = increment(item.aGradeQuantity);
        stockUpdates[`${key}/totalBGrade`] = increment(item.bGradeQuantity);
    });
    
    await Promise.all([
        set(newSupplyRef, newSupply),
        Object.keys(stockUpdates).length > 0 ? update(rawBoardStockRef, stockUpdates) : Promise.resolve(),
    ]);
    
    return newSupply;
}

export async function updateRawBoardSupply(supplyId: string, supplyData: Omit<RawBoardSupply, 'id' | 'createdAt' | 'updatedAt' | 'reportUrl' | 'reportFileName' | 'isApproved'> & { reportFile?: File }): Promise<void> {
    const supplyRef = ref(db, `incomingStock/rawBoardSupply/${supplyId}`);
    
    const oldSupplySnapshot = await get(supplyRef);
    if (!oldSupplySnapshot.exists()) {
        throw new Error("Supply to update does not exist.");
    }
    const oldSupply: RawBoardSupply = oldSupplySnapshot.val();

    if (oldSupply.isApproved) {
        throw new Error("Cannot update an approved supply record.");
    }

    const { reportFile, ...restOfData } = supplyData;
    const updates: Partial<RawBoardSupply> = {
        ...restOfData,
        updatedAt: new Date().toISOString(),
    };
    if (reportFile) {
        const uploadResult = await uploadRawBoardReport(supplyId, reportFile);
        updates.reportUrl = uploadResult.url;
        updates.reportFileName = uploadResult.fileName;
    }

    const stockUpdates: Record<string, any> = {};
    const allItemsKeys = new Set([...oldSupply.items.map(getStockKeyForRawBoardItem), ...supplyData.items.map(getStockKeyForRawBoardItem)]);

    allItemsKeys.forEach(key => {
        const oldItem = oldSupply.items.find(item => getStockKeyForRawBoardItem(item) === key);
        const newItem = supplyData.items.find(item => getStockKeyForRawBoardItem(item) === key);
        
        const oldA = oldItem?.aGradeQuantity || 0;
        const newA = newItem?.aGradeQuantity || 0;
        const oldB = oldItem?.bGradeQuantity || 0;
        const newB = newItem?.bGradeQuantity || 0;
        
        const aGradeDiff = newA - oldA;
        const bGradeDiff = newB - oldB;

        if (aGradeDiff !== 0) {
            stockUpdates[`${key}/totalProcured`] = increment(aGradeDiff);
        }
        if (bGradeDiff !== 0) {
            stockUpdates[`${key}/totalBGrade`] = increment(bGradeDiff);
        }
    });

    await Promise.all([
        update(supplyRef, updates),
        Object.keys(stockUpdates).length > 0 ? update(rawBoardStockRef, stockUpdates) : Promise.resolve(),
    ]);
}

export async function getRawBoardSupplies(): Promise<RawBoardSupply[]> {
    try {
        const snapshot = await get(rawBoardSupplyRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const supplies = Object.values(data) as RawBoardSupply[];
            return supplies.sort((a, b) => new Date(b.receivingDate).getTime() - new Date(a.receivingDate).getTime());
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch raw board supplies", error);
        throw error;
    }
}

export async function deleteRawBoardSupply(supplyId: string): Promise<void> {
    const supplyRef = ref(db, `incomingStock/rawBoardSupply/${supplyId}`);
    const snapshot = await get(supplyRef);
    if (snapshot.exists()) {
        const supplyData = snapshot.val() as RawBoardSupply;

        if (supplyData.isApproved) {
            throw new Error("Cannot delete an approved supply record.");
        }
        
        const stockUpdates: Record<string, any> = {};
        supplyData.items.forEach(item => {
            const key = getStockKeyForRawBoardItem(item);
            stockUpdates[`${key}/totalProcured`] = increment(-item.aGradeQuantity);
            stockUpdates[`${key}/totalBGrade`] = increment(-item.bGradeQuantity);
        });

        if (supplyData.reportUrl) {
            try {
                const reportStorageRef = storageRef(storage, supplyData.reportUrl);
                await deleteObject(reportStorageRef);
            } catch (e) {
                console.warn(`Could not delete report for supply ${supplyId}, continuing deletion.`, e);
            }
        }
        
        await Promise.all([
            remove(supplyRef),
            update(rawBoardStockRef, stockUpdates)
        ]);
    }
}

export async function approveRawBoardSupply(supplyId: string): Promise<void> {
    const supplyRef = ref(db, `incomingStock/rawBoardSupply/${supplyId}`);
    return update(supplyRef, { isApproved: true, updatedAt: new Date().toISOString() });
}

// --- Paper Roll Supply ---

const getStockKeyForPaperRollItem = (item: { designName: string; width: number; }) => {
    return `${item.designName.replace(/[.$#[\]/]/g, '_')}-${item.width}`;
};

async function uploadPaperRollReport(supplyId: string, file: File): Promise<{ url: string; fileName: string }> {
    const filePath = `incomingStock/paperRollSupply/${supplyId}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { url: downloadUrl, fileName: file.name };
}

export async function addPaperRollSupply(supplyData: Omit<PaperRollSupply, 'id' | 'createdAt' | 'updatedAt' | 'isApproved'> & { reportFile?: File }): Promise<PaperRollSupply> {
    const newSupplyRef = push(paperRollSupplyRef);
    const newId = newSupplyRef.key;
    if (!newId) throw new Error("Failed to generate a new supply ID.");

    const { reportFile, ...restOfData } = supplyData;
    let uploadResult: { url?: string; fileName?: string } | null = null;
    if (reportFile) {
        uploadResult = await uploadPaperRollReport(newId, reportFile);
    }

    const now = new Date().toISOString();
    const newSupply: PaperRollSupply = {
        ...restOfData,
        id: newId,
        createdAt: now,
        updatedAt: now,
        isApproved: false,
        ...(uploadResult?.url && { reportUrl: uploadResult.url }),
        ...(uploadResult?.fileName && { reportFileName: uploadResult.fileName }),
    };

    const stockUpdates: Record<string, any> = {};
    newSupply.items.forEach(item => {
        const key = getStockKeyForPaperRollItem(item);
        stockUpdates[`${key}/totalProcured`] = increment(item.quantity);
    });

    await Promise.all([
        set(newSupplyRef, newSupply),
        Object.keys(stockUpdates).length > 0 ? update(paperRollStockRef, stockUpdates) : Promise.resolve(),
    ]);

    return newSupply;
}

export async function updatePaperRollSupply(supplyId: string, supplyData: Omit<PaperRollSupply, 'id' | 'createdAt' | 'updatedAt' | 'reportUrl' | 'reportFileName' | 'isApproved'> & { reportFile?: File }): Promise<void> {
    const supplyRef = ref(db, `incomingStock/paperRollSupply/${supplyId}`);
    const oldSupplySnapshot = await get(supplyRef);
    if (!oldSupplySnapshot.exists()) throw new Error("Supply to update does not exist.");
    const oldSupply: PaperRollSupply = oldSupplySnapshot.val();

    if (oldSupply.isApproved) {
        throw new Error("Cannot update an approved supply record.");
    }

    const { reportFile, ...restOfData } = supplyData;
    const updates: Partial<PaperRollSupply> = {
        ...restOfData,
        updatedAt: new Date().toISOString(),
    };
    if (reportFile) {
        const uploadResult = await uploadPaperRollReport(supplyId, reportFile);
        updates.reportUrl = uploadResult.url;
        updates.reportFileName = uploadResult.fileName;
    }

    const stockUpdates: Record<string, any> = {};
    const allItemsKeys = new Set([...oldSupply.items.map(getStockKeyForPaperRollItem), ...supplyData.items.map(getStockKeyForPaperRollItem)]);

    allItemsKeys.forEach(key => {
        const oldItem = oldSupply.items.find(item => getStockKeyForPaperRollItem(item) === key);
        const newItem = supplyData.items.find(item => getStockKeyForPaperRollItem(item) === key);
        const oldQty = oldItem?.quantity || 0;
        const newQty = newItem?.quantity || 0;
        const diff = newQty - oldQty;

        if (diff !== 0) {
            stockUpdates[`${key}/totalProcured`] = increment(diff);
        }
    });

    await Promise.all([
        update(supplyRef, updates),
        Object.keys(stockUpdates).length > 0 ? update(paperRollStockRef, stockUpdates) : Promise.resolve(),
    ]);
}

export async function getPaperRollSupplies(): Promise<PaperRollSupply[]> {
    try {
        const snapshot = await get(paperRollSupplyRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const supplies = Object.values(data) as PaperRollSupply[];
            return supplies.sort((a, b) => new Date(b.receivingDate).getTime() - new Date(a.receivingDate).getTime());
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch paper roll supplies", error);
        throw error;
    }
}

export async function deletePaperRollSupply(supplyId: string): Promise<void> {
    const supplyRef = ref(db, `incomingStock/paperRollSupply/${supplyId}`);
    const snapshot = await get(supplyRef);
    if (snapshot.exists()) {
        const supplyData = snapshot.val() as PaperRollSupply;

        if (supplyData.isApproved) {
            throw new Error("Cannot delete an approved supply record.");
        }
        
        const stockUpdates: Record<string, any> = {};
        supplyData.items.forEach(item => {
            const key = getStockKeyForPaperRollItem(item);
            stockUpdates[`${key}/totalProcured`] = increment(-item.quantity);
        });

        if (supplyData.reportUrl) {
            try {
                const reportStorageRef = storageRef(storage, supplyData.reportUrl);
                await deleteObject(reportStorageRef);
            } catch (e) {
                console.warn(`Could not delete report for supply ${supplyId}, continuing deletion.`, e);
            }
        }
        
        await Promise.all([
            remove(supplyRef),
            update(paperRollStockRef, stockUpdates)
        ]);
    }
}

export async function approvePaperRollSupply(supplyId: string): Promise<void> {
    const supplyRef = ref(db, `incomingStock/paperRollSupply/${supplyId}`);
    return update(supplyRef, { isApproved: true, updatedAt: new Date().toISOString() });
}

// --- Chemical Supply ---

const getStockKeyForChemicalItem = (item: { chemicalName: string; }) => {
    return item.chemicalName.replace(/[.$#[\]/]/g, '_');
};

async function uploadChemicalReport(supplyId: string, file: File): Promise<{ url: string; fileName: string }> {
    const filePath = `incomingStock/chemicalSupply/${supplyId}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { url: downloadUrl, fileName: file.name };
}

export async function addChemicalSupply(supplyData: Omit<ChemicalSupply, 'id' | 'createdAt' | 'updatedAt' | 'isApproved'> & { reportFile?: File }): Promise<ChemicalSupply> {
    const newSupplyRef = push(chemicalSupplyRef);
    const newId = newSupplyRef.key;
    if (!newId) throw new Error("Failed to generate a new supply ID.");

    const { reportFile, ...restOfData } = supplyData;
    let uploadResult: { url?: string; fileName?: string } | null = null;
    if (reportFile) {
        uploadResult = await uploadChemicalReport(newId, reportFile);
    }

    const now = new Date().toISOString();
    const newSupply: ChemicalSupply = {
        ...restOfData,
        id: newId,
        createdAt: now,
        updatedAt: now,
        isApproved: false,
        ...(uploadResult?.url && { reportUrl: uploadResult.url }),
        ...(uploadResult?.fileName && { reportFileName: uploadResult.fileName }),
    };

    const stockUpdates: Record<string, any> = {};
    newSupply.items.forEach(item => {
        const key = getStockKeyForChemicalItem(item);
        stockUpdates[`${key}/quantity`] = increment(item.quantity);
    });

    await Promise.all([
        set(newSupplyRef, newSupply),
        Object.keys(stockUpdates).length > 0 ? update(chemicalStockRef, stockUpdates) : Promise.resolve(),
    ]);

    return newSupply;
}

export async function updateChemicalSupply(supplyId: string, supplyData: Omit<ChemicalSupply, 'id' | 'createdAt' | 'updatedAt' | 'reportUrl' | 'reportFileName' | 'isApproved'> & { reportFile?: File }): Promise<void> {
    const supplyRef = ref(db, `incomingStock/chemicalSupply/${supplyId}`);
    const oldSupplySnapshot = await get(supplyRef);
    if (!oldSupplySnapshot.exists()) throw new Error("Supply to update does not exist.");
    const oldSupply: ChemicalSupply = oldSupplySnapshot.val();

    if (oldSupply.isApproved) {
        throw new Error("Cannot update an approved supply record.");
    }

    const { reportFile, ...restOfData } = supplyData;
    const updates: Partial<ChemicalSupply> = {
        ...restOfData,
        updatedAt: new Date().toISOString(),
    };
    if (reportFile) {
        const uploadResult = await uploadChemicalReport(supplyId, reportFile);
        updates.reportUrl = uploadResult.url;
        updates.reportFileName = uploadResult.fileName;
    }

    const stockUpdates: Record<string, any> = {};
    const allItemsKeys = new Set([...oldSupply.items.map(getStockKeyForChemicalItem), ...supplyData.items.map(getStockKeyForChemicalItem)]);

    allItemsKeys.forEach(key => {
        const oldItem = oldSupply.items.find(item => getStockKeyForChemicalItem(item) === key);
        const newItem = supplyData.items.find(item => getStockKeyForChemicalItem(item) === key);
        const oldQty = oldItem?.quantity || 0;
        const newQty = newItem?.quantity || 0;
        const diff = newQty - oldQty;

        if (diff !== 0) {
            stockUpdates[`${key}/quantity`] = increment(diff);
        }
    });

    await Promise.all([
        update(supplyRef, updates),
        Object.keys(stockUpdates).length > 0 ? update(chemicalStockRef, stockUpdates) : Promise.resolve(),
    ]);
}

export async function getChemicalSupplies(): Promise<ChemicalSupply[]> {
    try {
        const snapshot = await get(chemicalSupplyRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const supplies = Object.values(data) as ChemicalSupply[];
            return supplies.sort((a, b) => new Date(b.receivingDate).getTime() - new Date(a.receivingDate).getTime());
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch chemical supplies", error);
        throw error;
    }
}

export async function deleteChemicalSupply(supplyId: string): Promise<void> {
    const supplyRef = ref(db, `incomingStock/chemicalSupply/${supplyId}`);
    const snapshot = await get(supplyRef);
    if (snapshot.exists()) {
        const supplyData = snapshot.val() as ChemicalSupply;

        if (supplyData.isApproved) {
            throw new Error("Cannot delete an approved supply record.");
        }
        
        const stockUpdates: Record<string, any> = {};
        supplyData.items.forEach(item => {
            const key = getStockKeyForChemicalItem(item);
            stockUpdates[`${key}/quantity`] = increment(-item.quantity);
        });

        if (supplyData.reportUrl) {
            try {
                const reportStorageRef = storageRef(storage, supplyData.reportUrl);
                await deleteObject(reportStorageRef);
            } catch (e) {
                console.warn(`Could not delete report for supply ${supplyId}, continuing deletion.`, e);
            }
        }
        
        await Promise.all([
            remove(supplyRef),
            update(chemicalStockRef, stockUpdates)
        ]);
    }
}

export async function approveChemicalSupply(supplyId: string): Promise<void> {
    const supplyRef = ref(db, `incomingStock/chemicalSupply/${supplyId}`);
    return update(supplyRef, { isApproved: true, updatedAt: new Date().toISOString() });
}

// --- PVC Supply ---

const getStockKeyForPvcItem = (item: { pvcType: string; width: number; }) => {
    return `${item.pvcType.replace(/[.$#[\]/]/g, '_')}-${item.width}`;
};

async function uploadPvcReport(supplyId: string, file: File): Promise<{ url: string; fileName: string }> {
    const filePath = `incomingStock/pvcSupply/${supplyId}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { url: downloadUrl, fileName: file.name };
}

export async function addPvcSupply(supplyData: Omit<PvcSupply, 'id' | 'createdAt' | 'updatedAt' | 'isApproved'> & { reportFile?: File }): Promise<PvcSupply> {
    const newSupplyRef = push(pvcSupplyRef);
    const newId = newSupplyRef.key;
    if (!newId) throw new Error("Failed to generate a new supply ID.");

    const { reportFile, ...restOfData } = supplyData;
    let uploadResult: { url?: string; fileName?: string } | null = null;
    if (reportFile) {
        uploadResult = await uploadPvcReport(newId, reportFile);
    }

    const now = new Date().toISOString();
    const newSupply: PvcSupply = {
        ...restOfData,
        id: newId,
        createdAt: now,
        updatedAt: now,
        isApproved: false,
        ...(uploadResult?.url && { reportUrl: uploadResult.url }),
        ...(uploadResult?.fileName && { reportFileName: uploadResult.fileName }),
    };

    const stockUpdates: Record<string, any> = {};
    newSupply.items.forEach(item => {
        const key = getStockKeyForPvcItem(item);
        stockUpdates[`${key}/quantity`] = increment(item.quantity);
    });

    await Promise.all([
        set(newSupplyRef, newSupply),
        Object.keys(stockUpdates).length > 0 ? update(pvcStockRef, stockUpdates) : Promise.resolve(),
    ]);

    return newSupply;
}

export async function updatePvcSupply(supplyId: string, supplyData: Omit<PvcSupply, 'id' | 'createdAt' | 'updatedAt' | 'reportUrl' | 'reportFileName' | 'isApproved'> & { reportFile?: File }): Promise<void> {
    const supplyRef = ref(db, `incomingStock/pvcSupply/${supplyId}`);
    const oldSupplySnapshot = await get(supplyRef);
    if (!oldSupplySnapshot.exists()) throw new Error("Supply to update does not exist.");
    const oldSupply: PvcSupply = oldSupplySnapshot.val();

    if (oldSupply.isApproved) {
        throw new Error("Cannot update an approved supply record.");
    }

    const { reportFile, ...restOfData } = supplyData;
    const updates: Partial<PvcSupply> = {
        ...restOfData,
        updatedAt: new Date().toISOString(),
    };
    if (reportFile) {
        const uploadResult = await uploadPvcReport(supplyId, reportFile);
        updates.reportUrl = uploadResult.url;
        updates.reportFileName = uploadResult.fileName;
    }

    const stockUpdates: Record<string, any> = {};
    const allItemsKeys = new Set([...oldSupply.items.map(getStockKeyForPvcItem), ...supplyData.items.map(getStockKeyForPvcItem)]);

    allItemsKeys.forEach(key => {
        const oldItem = oldSupply.items.find(item => getStockKeyForPvcItem(item) === key);
        const newItem = supplyData.items.find(item => getStockKeyForPvcItem(item) === key);
        const oldQty = oldItem?.quantity || 0;
        const newQty = newItem?.quantity || 0;
        const diff = newQty - oldQty;

        if (diff !== 0) {
            stockUpdates[`${key}/quantity`] = increment(diff);
        }
    });

    await Promise.all([
        update(supplyRef, updates),
        Object.keys(stockUpdates).length > 0 ? update(pvcStockRef, stockUpdates) : Promise.resolve(),
    ]);
}

export async function getPvcSupplies(): Promise<PvcSupply[]> {
    try {
        const snapshot = await get(pvcSupplyRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const supplies = Object.values(data) as PvcSupply[];
            return supplies.sort((a, b) => new Date(b.receivingDate).getTime() - new Date(a.receivingDate).getTime());
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch PVC supplies", error);
        throw error;
    }
}

export async function deletePvcSupply(supplyId: string): Promise<void> {
    const supplyRef = ref(db, `incomingStock/pvcSupply/${supplyId}`);
    const snapshot = await get(supplyRef);
    if (snapshot.exists()) {
        const supplyData = snapshot.val() as PvcSupply;

        if (supplyData.isApproved) {
            throw new Error("Cannot delete an approved supply record.");
        }
        
        const stockUpdates: Record<string, any> = {};
        supplyData.items.forEach(item => {
            const key = getStockKeyForPvcItem(item);
            stockUpdates[`${key}/quantity`] = increment(-item.quantity);
        });

        if (supplyData.reportUrl) {
            try {
                const reportStorageRef = storageRef(storage, supplyData.reportUrl);
                await deleteObject(reportStorageRef);
            } catch (e) {
                console.warn(`Could not delete report for supply ${supplyId}, continuing deletion.`, e);
            }
        }
        
        await Promise.all([
            remove(supplyRef),
            update(pvcStockRef, stockUpdates)
        ]);
    }
}

export async function approvePvcSupply(supplyId: string): Promise<void> {
    const supplyRef = ref(db, `incomingStock/pvcSupply/${supplyId}`);
    return update(supplyRef, { isApproved: true, updatedAt: new Date().toISOString() });
}

// --- Goods Returns ---

export async function getGoodsReturns(): Promise<GoodsReturn[]> {
    try {
        const snapshot = await get(goodsReturnsRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const returns = Object.values(data) as GoodsReturn[];
            return returns.sort((a,b) => new Date(b.returnDate).getTime() - new Date(a.returnDate).getTime());
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch goods returns", error);
        throw error;
    }
}

export async function uploadReturnSlip(returnId: string, file: File): Promise<{ url: string; fileName: string }> {
    const filePath = `returnSlips/${returnId}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { url: downloadUrl, fileName: file.name };
}


export async function addGoodsReturn(returnData: Omit<GoodsReturn, 'id' | 'slipUrl' | 'slipFileName'> & { slipFile?: File }): Promise<GoodsReturn> {
    const newReturnRef = push(goodsReturnsRef);
    const newId = newReturnRef.key;
    if (!newId) throw new Error("Failed to generate a new return ID.");
    
    const { slipFile, ...restData } = returnData;
    let uploadResult = null;
    if (slipFile) {
        uploadResult = await uploadReturnSlip(newId, slipFile);
    }

    const newReturnData: GoodsReturn = {
        ...restData,
        id: newId,
        slipUrl: uploadResult?.url,
        slipFileName: uploadResult?.fileName,
    };
    
    const updates: Record<string, any> = {};
    const rawBoardKey = getStockKeyForRawBoardItem(returnData.item);
    const totalReturned = (returnData.aGradeQuantity || 0) + (returnData.bGradeQuantity || 0);

    // Handle A-Grade returns by adding to ready stock
    if (returnData.aGradeQuantity && returnData.aGradeQuantity > 0) {
        const stockId = await findOrCreateGenericReadyStock(returnData.item);
        updates[`inventory/readyBoardStock/${stockId}/readyQuantity`] = increment(returnData.aGradeQuantity);
        if(returnData.item.lamination !== 'Plain'){
            updates[`inventory/rawBoardStock/${rawBoardKey}/totalReady`] = increment(returnData.aGradeQuantity);
        }
    }
    
    // Handle B-Grade returns by adding to raw board B-Grade stock
    if (returnData.bGradeQuantity && returnData.bGradeQuantity > 0) {
        updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(returnData.bGradeQuantity);
    }
    
    // Decrement the total dispatched count
    if (totalReturned > 0) {
        updates[`inventory/rawBoardStock/${rawBoardKey}/totalDispatched`] = increment(-totalReturned);
    }
    
    updates[`goodsReturns/${newId}`] = newReturnData;
    
    await update(ref(db), updates);
    
    return newReturnData;
}

export async function updateGoodsReturn(
    originalReturn: GoodsReturn, 
    newAGrade: number, 
    newBGrade: number,
    slipFile?: File,
): Promise<void> {
    const returnRef = ref(db, `goodsReturns/${originalReturn.id}`);
    
    const aGradeDiff = newAGrade - (originalReturn.aGradeQuantity || 0);
    const bGradeDiff = newBGrade - (originalReturn.bGradeQuantity || 0);
    const totalReturnedDiff = aGradeDiff + bGradeDiff;

    const updates: Record<string, any> = {};
    updates[`goodsReturns/${originalReturn.id}/aGradeQuantity`] = newAGrade;
    updates[`goodsReturns/${originalReturn.id}/bGradeQuantity`] = newBGrade;

    if (slipFile) {
        // Optional: delete old slip if it exists
        if (originalReturn.slipUrl) {
            try {
                const oldSlipRef = storageRef(storage, originalReturn.slipUrl);
                await deleteObject(oldSlipRef);
            } catch (e) {
                console.warn("Could not delete old slip, continuing with update.", e);
            }
        }
        const uploadResult = await uploadReturnSlip(originalReturn.id, slipFile);
        updates[`goodsReturns/${originalReturn.id}/slipUrl`] = uploadResult.url;
        updates[`goodsReturns/${originalReturn.id}/slipFileName`] = uploadResult.fileName;
    }


    // Update inventories based on the difference
    const rawBoardKey = getStockKeyForRawBoardItem(originalReturn.item);
    if (aGradeDiff !== 0) {
        const stockId = await findOrCreateGenericReadyStock(originalReturn.item);
        updates[`inventory/readyBoardStock/${stockId}/readyQuantity`] = increment(aGradeDiff);
        if(originalReturn.item.lamination !== 'Plain'){
            updates[`inventory/rawBoardStock/${rawBoardKey}/totalReady`] = increment(aGradeDiff);
        }
    }
    if (bGradeDiff !== 0) {
        updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(bGradeDiff);
    }
    
    if (totalReturnedDiff !== 0) {
        updates[`inventory/rawBoardStock/${rawBoardKey}/totalDispatched`] = increment(-totalReturnedDiff);
    }
    
    await update(ref(db), updates);
}

export async function deleteGoodsReturn(returnToDelete: GoodsReturn): Promise<void> {
    const returnRef = ref(db, `goodsReturns/${returnToDelete.id}`);
    
    const updates: Record<string, any> = {};
    updates[`goodsReturns/${returnToDelete.id}`] = null; // Mark for deletion

    const totalReturned = (returnToDelete.aGradeQuantity || 0) + (returnToDelete.bGradeQuantity || 0);

    // Revert inventory updates
    const rawBoardKey = getStockKeyForRawBoardItem(returnToDelete.item);
    if (returnToDelete.aGradeQuantity && returnToDelete.aGradeQuantity > 0) {
        const stockId = await findOrCreateGenericReadyStock(returnToDelete.item);
        updates[`inventory/readyBoardStock/${stockId}/readyQuantity`] = increment(-returnToDelete.aGradeQuantity);
        if(returnToDelete.item.lamination !== 'Plain'){
            updates[`inventory/rawBoardStock/${rawBoardKey}/totalReady`] = increment(-returnToDelete.aGradeQuantity);
        }
    }
    if (returnToDelete.bGradeQuantity && returnToDelete.bGradeQuantity > 0) {
        updates[`inventory/rawBoardStock/${rawBoardKey}/totalBGrade`] = increment(-returnToDelete.bGradeQuantity);
    }

    // Increment dispatched count back
    if (totalReturned > 0) {
        updates[`inventory/rawBoardStock/${rawBoardKey}/totalDispatched`] = increment(totalReturned);
    }
    
     if (returnToDelete.slipUrl) {
        try {
            const slipStorageRef = storageRef(storage, returnToDelete.slipUrl);
            await deleteObject(slipStorageRef);
        } catch(e) {
            console.warn("Could not delete return slip from storage, continuing.", e);
        }
    }


    await update(ref(db), updates);
}
    
export async function migratePackingQuantities(): Promise<{ processed: number, updated: number }> {
    const activeOrdersQuery = query(ref(db, 'orders'), orderByChild('status'), equalTo('active'));
    const snapshot = await get(activeOrdersQuery);
    if (!snapshot.exists()) {
        return { processed: 0, updated: 0 };
    }
    
    const updates: Record<string, any> = {};
    let processedCount = 0;
    let updatedCount = 0;

    const orders = snapshot.val();
    for(const orderId in orders) {
        processedCount++;
        const order = orders[orderId] as Order;
        let orderNeedsUpdate = false;
        const updatedItems = (order.items || []).map(item => {
            const needsPacking = item.pvc && item.pvc !== 'No PVC';
            if(needsPacking && typeof item.remainingPackingQuantity !== 'number') {
                orderNeedsUpdate = true;
                return {...item, remainingPackingQuantity: item.quantity };
            }
            return item;
        });

        if(orderNeedsUpdate) {
            updates[`/orders/${orderId}/items`] = updatedItems;
            updatedCount++;
        }
    }

    if (Object.keys(updates).length > 0) {
        await update(ref(db), updates);
    }

    return { processed: processedCount, updated: updatedCount };
}

```
  </change>
  <change>
    <file>/src/data/firebase-data.ts</file>
    <content><![CDATA[

// @ts-nocheck
import { db, storage } from "@/lib/firebase";
import { Order, UserDetails, Customer, ProductConfig, ProductVariable, BoardType, ThicknessOption, ReadyBoardStockItem, BoardPhoto, StockAllocation, OrderItem, FulfillInventoryMapping, Notification, Certificate, DailyCashExpense, CashExpenseTotals, DispatchPlan, ProductionPlanEntry, Press1PlanEntry, Press2PlanEntry, PackingPlanEntry, DryerPlanEntry, KettlePlanEntry, FulfillPaperInventoryMapping, ProductionReportEntry, Vehicle, VehiclePaymentRequest } from "@/lib/types";
import { get, ref, remove, set, update, push, increment, query, orderByChild, equalTo } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, listAll, deleteObject } from "firebase/storage";
import { designOptions as defaultDesignOptions } from "./design-options";
import { updateRawBoardStockForOrderEdit, revertReadyBoardStockQuantity, updateReadyBoardStockForFulfillment, getDailyCashExpenses, migratePackingQuantities, deleteReadyBoardStockByOrderItem, finalizeFulfilledItemAndMoveToStock, moveOrderItemToGenericStock } from "./inventory-data";
import { differenceInDays, isBefore, isAfter, subDays, startOfToday, format, isSameDay } from "date-fns";
import { getProductionReports } from "./production-reports-data";

const ordersRef = ref(db, 'orders');
const customersRef = ref(db, 'customers');
const configRef = ref(db, 'productConfiguration');
const usersRef = ref(db, 'users');
const notificationsRef = ref(db, 'notifications');
const certificatesRef = ref(db, 'certificates');
const boardPhotosRef = ref(db, 'boardPhotos');
const totalsRef = ref(db, 'cashExpenseTotals');
const productionPlanRef = ref(db, 'productionPlan');
const productionReportsRef = ref(db, 'production-reports');
const dispatchPlansRef = ref(db, 'dispatchPlans');
const vehiclesRef = ref(db, 'vehicles');
const vehiclePaymentRequestsRef = ref(db, 'vehiclePaymentRequests');
const fulfillInventoryMappingRef = ref(db, 'fulfillInventoryMapping');
const fulfillPaperInventoryMappingRef = ref(db, 'fulfillPaperInventoryMapping');



export type SharedDocument = 'productCatalogue' | 'priceList' | 'bankDetails';

// Helper to convert order data from Firebase
function toOrder(id: string, orderData: any): Order {
    return {
        ...orderData,
        id,
        // Safely convert date strings to Date objects
        expectedDispatchDate: orderData.expectedDispatchDate ? new Date(orderData.expectedDispatchDate) : new Date(),
        createdAt: orderData.createdAt ? new Date(orderData.createdAt) : new Date(),
        updatedAt: orderData.updatedAt ? new Date(orderData.updatedAt) : new Date(),
        items: orderData.items || [],
    };
}


export async function getOrdersFirebase(): Promise<Order[]> {
    try {
        const snapshot = await get(ordersRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const orders = Object.entries(data).map(([id, orderData]) => toOrder(id, orderData));
            // Sort by creation date descending
            return orders.sort((a, b) => {
                const timeA = a.createdAt ? a.createdAt.getTime() : 0;
                const timeB = b.createdAt ? b.createdAt.getTime() : 0;
                return timeB - timeA;
            });
        } else {
            return [];
        }
    } catch (error) {
        console.error("Firebase read failed:", error);
        return [];
    }
}

async function sendNewOrderNotification(newOrder: Order) {
  try {
    const usersSnapshot = await get(usersRef);
    if (!usersSnapshot.exists()) return;

    const allUsers = usersSnapshot.val() as Record<string, UserDetails>;
    const notificationPromises: Promise<void>[] = [];
    
    Object.values(allUsers).forEach(user => {
      if (user.role === 'Manager' || user.role === 'Admin') {
        const userNotificationsRef = ref(db, `notifications/${user.uid}`);
        const newNotificationRef = push(userNotificationsRef);

        const notification: Notification = {
          id: newNotificationRef.key!,
          type: 'new_order',
          title: `New Order: ${newOrder.customerName}`,
          message: `A new order #${newOrder.id.substring(0, 6)} has been created.`,
          orderId: newOrder.id,
          createdAt: new Date().toISOString(),
          read: false,
        };
        
        notificationPromises.push(set(newNotificationRef, notification));
      }
    });

    await Promise.all(notificationPromises);
  } catch (error) {
    console.error("Failed to send new order notifications:", error);
    // Non-fatal error, so we don't re-throw.
  }
}

async function sendOrderUpdateNotification(order: Order, actionText: string) {
    try {
        const usersSnapshot = await get(usersRef);
        if (!usersSnapshot.exists()) return;

        const allUsers = usersSnapshot.val() as Record<string, UserDetails>;
        const notificationPromises: Promise<void>[] = [];
        
        Object.values(allUsers).forEach(user => {
            if (user.role === 'Manager' || user.role === 'Admin') {
                const userNotificationsRef = ref(db, `notifications/${user.uid}`);
                const newNotificationRef = push(userNotificationsRef);

                const notification: Notification = {
                    id: newNotificationRef.key!,
                    type: 'status_update',
                    title: `Order ${actionText}: #${order.id.substring(0, 6)}`,
                    message: `Order for ${order.customerName} was ${actionText.toLowerCase()}.`,
                    orderId: order.id,
                    createdAt: new Date().toISOString(),
                    read: false,
                };
                
                notificationPromises.push(set(newNotificationRef, notification));
            }
        });

        await Promise.all(notificationPromises);
    } catch (error) {
        console.error(`Failed to send ${actionText} notifications:`, error);
    }
}


export async function addOrderFirebase(order: Omit<Order, 'id'>, initialUpdates: Record<string, any> = {}): Promise<Order> {
    const newOrderRef = push(ordersRef);
    const newId = newOrderRef.key;
    if (!newId) throw new Error("Failed to generate a new order ID.");

    const now = new Date();
    const newOrder: Order = {
        ...order,
        id: newId,
        createdAt: order.createdAt || now,
        updatedAt: now,
    };

    const savableOrder = {
        ...newOrder,
        expectedDispatchDate: newOrder.expectedDispatchDate.toISOString(),
        createdAt: newOrder.createdAt.toISOString(),
        updatedAt: newOrder.updatedAt.toISOString(),
        customerId: newOrder.customerId || '',
    };
    
    const updates: Record<string, any> = { ...initialUpdates };
    updates[`orders/${newId}`] = savableObject(savableOrder);

    const draftItems = savableOrder.items.filter(item => !item.isFulfilledFromStock && (item.orderItemStatus === 'Draft' || !item.orderItemStatus));
    if(draftItems.length > 0) {
        const stockUpdates = await updateRawBoardStockForOrderEdit([], draftItems);
        Object.assign(updates, stockUpdates);
    }
    
    const fulfilledItems = newOrder.items.filter(i => i.isFulfilledFromStock && i.fulfilledFromStockId);
    if (fulfilledItems.length > 0) {
        for (const item of fulfilledItems) {
            const fulfillmentUpdates = await updateReadyBoardStockForFulfillment(item, newOrder);
            Object.assign(updates, fulfillmentUpdates);
        }
    }


    await update(ref(db), updates);

    if (newOrder.status !== 'draft') {
        await sendNewOrderNotification(newOrder);
    }

    return newOrder;
}

export async function updateOrderFirebase(orderId: string, updates: Partial<Omit<Order, 'id' | 'createdAt'>>, oldOrder?: Order): Promise<void> {
    const orderRef = ref(db, `orders/${orderId}`);
    
    const updatesWithTimestamp: Record<string, any> = { ...updates };

    if (updates.expectedDispatchDate) {
        updatesWithTimestamp.expectedDispatchDate = new Date(updates.expectedDispatchDate).toISOString();
    }
    updatesWithTimestamp.updatedAt = new Date().toISOString();


    const oldOrderSafe = oldOrder ? {
        ...oldOrder,
        createdAt: typeof oldOrder.createdAt === 'string' ? new Date(oldOrder.createdAt) : oldOrder.createdAt,
        expectedDispatchDate: typeof oldOrder.expectedDispatchDate === 'string' ? new Date(oldOrder.expectedDispatchDate) : oldOrder.expectedDispatchDate,
        updatedAt: typeof oldOrder.updatedAt === 'string' ? new Date(oldOrder.updatedAt) : oldOrder.updatedAt,
    } : null;

    const finalUpdates: Record<string, any> = {};

    // Logic to revert stock for items that were fulfilled but are now modified.
    if (updates.items && oldOrderSafe) {
        const oldItemsMap = new Map(oldOrderSafe.items.map(i => [i.id, i]));
        for (const newItem of updates.items) {
            if (newItem.id && oldItemsMap.has(newItem.id)) {
                const oldItem = oldItemsMap.get(newItem.id)!;
                // If an item was fulfilled and now it's not (e.g., status changed, edited), revert stock.
                if (oldItem.isFulfilledFromStock && !newItem.isFulfilledFromStock) {
                    const revertUpdates = await revertReadyBoardStockQuantity(orderId, oldItem.id);
                    Object.assign(finalUpdates, revertUpdates);
                }
            }
        }
    }

    
    if (updates.items && oldOrderSafe) {
        const stockUpdates = await updateRawBoardStockForOrderEdit(oldOrderSafe.items, updates.items);
        Object.assign(finalUpdates, stockUpdates);
    }
    
    // Also handle direct cancellation
    if (updates.status === 'cancelled' && oldOrderSafe) {
        for (const item of oldOrderSafe.items) {
            if (item.isFulfilledFromStock) {
                const revertUpdates = await revertReadyBoardStockQuantity(orderId, item.id);
                Object.assign(finalUpdates, revertUpdates);
            }
        }
    }

    if (updates.items && oldOrderSafe) {
        const oldFulfilledIds = new Set(oldOrderSafe.items.filter(i => i.isFulfilledFromStock).map(i => i.id));
        const newFulfilledItems = updates.items.filter(i => i.isFulfilledFromStock && i.fulfilledFromStockId && !oldFulfilledIds.has(i.id));
        
        const updatedOrderForFulfillment: Order = {
            id: orderId,
            customerName: updates.customerName || oldOrderSafe.customerName,
            contactNumber: updates.contactNumber || oldOrderSafe.contactNumber,
            expectedDispatchDate: updates.expectedDispatchDate ? new Date(updates.expectedDispatchDate) : oldOrderSafe.expectedDispatchDate,
            items: updates.items,
            status: updates.status || oldOrderSafe.status,
            createdAt: oldOrderSafe.createdAt,
            updatedAt: new Date(updatesWithTimestamp.updatedAt)
        };
        
        if (newFulfilledItems.length > 0) {
            for (const item of newFulfilledItems) {
                const fulfillmentUpdates = await updateReadyBoardStockForFulfillment(item, updatedOrderForFulfillment);
                Object.assign(finalUpdates, fulfillmentUpdates);
            }
        }
    }
    
    const finalDataForUpdate = { ...oldOrderSafe, ...updatesWithTimestamp };
    finalUpdates[`orders/${orderId}`] = savableObject(finalDataForUpdate);


    await update(ref(db), finalUpdates);

    if (updates.status && updates.status !== oldOrder?.status && updates.status !== 'draft') {
        const fullOrder = await getOrderByIdFirebase(orderId);
        if (fullOrder) {
            const actionText = `Status changed to ${updates.status.replace('-', ' ')}`;
            await sendOrderUpdateNotification(fullOrder, actionText);
        }
    }
}

const savableObject = (obj: any) => JSON.parse(JSON.stringify(obj));

export async function uploadOrderFile(orderId: string, file: File, fileType: 'loadingSlip' | 'invoice'): Promise<string> {
    const filePath = `orders/${orderId}/${fileType}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);

    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    
    const updates = { [`${fileType}Url`]: downloadUrl };
    await update(ref(db, `orders/${orderId}`), updates);
    
    return downloadUrl;
}


export async function getOrderByIdFirebase(orderId: string): Promise<Order | null> {
  const orderRef = ref(db, `orders/${orderId}`);
  try {
    const snapshot = await get(orderRef);
    if (snapshot.exists()) {
      return toOrder(orderId, snapshot.val());
    }
    return null;
  } catch (error) {
    console.error("Firebase read failed for order:", error);
    return null;
  }
}

// --- Customers ---

export async function getCustomersFirebase(): Promise<Customer[]> {
    try {
        const snapshot = await get(customersRef);
        if(snapshot.exists()) {
            const data = snapshot.val();
            return Object.entries(data).map(([id, customerData]) => ({ id, ...(customerData as Omit<Customer, 'id'>) }));
        }
        return [];
    } catch(e) {
        console.error("Error fetching customers", e);
        return [];
    }
}

export async function getCustomerByIdFirebase(customerId: string): Promise<Customer | null> {
  const customerRef = ref(db, `customers/${customerId}`);
  try {
    const snapshot = await get(customerRef);
    if (snapshot.exists()) {
      return { id: customerId, ...snapshot.val() };
    }
    return null;
  } catch (error) {
    console.error("Firebase read failed for customer:", error);
    return null;
  }
}

export async function getOrdersByCustomerId(customerId: string): Promise<Order[]> {
    try {
        const allOrders = await getOrdersFirebase();
        const customerOrders = allOrders.filter(order => order.customerId === customerId);
        return customerOrders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
        console.error(`Error fetching orders for customer ${customerId}`, error);
        return [];
    }
}


export async function addCustomerFirebase(customer: Omit<Customer, 'id'>): Promise<Customer> {
    const q = query(customersRef, orderByChild('name'), equalTo(customer.name));
    const snapshot = await get(q);
    if (snapshot.exists()) {
        throw new Error("Customer name must be unique.");
    }
    const newCustomerRef = push(customersRef);
    const newId = newCustomerRef.key;
    if(!newId) throw new Error("Could not generate customer ID");

    const newCustomer = { ...customer, id: newId };
    await set(newCustomerRef, customer);
    return newCustomer;
}

export async function updateCustomerFirebase(customerId: string, updates: Partial<Omit<Customer, 'id'>>): Promise<void> {
    const customerRef = ref(db, `customers/${customerId}`);
    return update(customerRef, updates);
}

export async function deleteCustomerFirebase(customerId: string): Promise<void> {
    const customerRef = ref(db, `customers/${customerId}`);
    return remove(customerRef);
}

export async function mergeCustomers(sourceCustomerId: string, targetCustomer: Customer): Promise<void> {
    const [
        allOrdersSnapshot, 
        allProdPlansSnapshot, 
        allDispatchPlansSnapshot,
        allFulfillInventoryMappingsSnapshot,
        allFulfillPaperMappingsSnapshot,
        allProductionReportsSnapshot,
    ] = await Promise.all([
        get(ordersRef),
        get(productionPlanRef),
        get(dispatchPlansRef),
        get(fulfillInventoryMappingRef),
        get(fulfillPaperInventoryMappingRef),
        get(productionReportsRef),
    ]);
    
    const updates: Record<string, any> = {};
    const sourceCustomerOrders = new Set<string>();

    // 1. Update Orders & collect source order IDs
    if (allOrdersSnapshot.exists()) {
        const allOrders: Record<string, Order> = allOrdersSnapshot.val();
        for (const orderId in allOrders) {
            if (allOrders[orderId].customerId === sourceCustomerId) {
                updates[`orders/${orderId}/customerId`] = targetCustomer.id;
                updates[`orders/${orderId}/customerName`] = targetCustomer.name;
                sourceCustomerOrders.add(orderId);
            }
        }
    }

    // 2. Update Production Plans
    if (allProdPlansSnapshot.exists()) {
        const allProdPlans: Record<string, Record<string, Record<string, ProductionPlanEntry>>> = allProdPlansSnapshot.val();
        for (const date in allProdPlans) {
            for (const machine in allProdPlans[date]) {
                if (machine === 'dryer' || machine === 'kettle' || machine === 'isFrozen') continue; // These don't have order-specific data
                const machinePlan = allProdPlans[date][machine];
                for (const entryId in machinePlan) {
                    if (sourceCustomerOrders.has(machinePlan[entryId].orderId)) {
                        updates[`productionPlan/${date}/${machine}/${entryId}/customerName`] = targetCustomer.name;
                        // The 'order' object in the plan is a snapshot and doesn't need to be updated live.
                        // However, for consistency, we'll update it too.
                        if (updates[`productionPlan/${date}/${machine}/${entryId}/order`]) {
                             updates[`productionPlan/${date}/${machine}/${entryId}/order/customerName`] = targetCustomer.name;
                             updates[`productionPlan/${date}/${machine}/${entryId}/order/customerId`] = targetCustomer.id;
                        }
                    }
                }
            }
        }
    }

    // 3. Update Dispatch Plans
    if (allDispatchPlansSnapshot.exists()) {
        const allDispatchPlans: Record<string, Record<string, DispatchPlan>> = allDispatchPlansSnapshot.val();
        for (const date in allDispatchPlans) {
            for (const planId in allDispatchPlans[date]) {
                const plan = allDispatchPlans[date][planId];
                let planUpdated = false;
                const updatedItems = plan.items.map(item => {
                    if (sourceCustomerOrders.has(item.orderId)) {
                        planUpdated = true;
                        return { ...item, customerName: targetCustomer.name };
                    }
                    return item;
                });
                if (planUpdated) {
                    updates[`dispatchPlans/${date}/${planId}/items`] = updatedItems;
                }
            }
        }
    }
    
    // 4. Update Fulfill Inventory Mappings
    if(allFulfillInventoryMappingsSnapshot.exists()) {
        const allMappings: Record<string, FulfillInventoryMapping> = allFulfillInventoryMappingsSnapshot.val();
        for(const mappingId in allMappings) {
            if (sourceCustomerOrders.has(allMappings[mappingId].orderId)) {
                updates[`fulfillInventoryMapping/${mappingId}/fulfilledRecord/customerName`] = targetCustomer.name;
                if(allMappings[mappingId].sourceStockItem?.customerName){
                     updates[`fulfillInventoryMapping/${mappingId}/sourceStockItem/customerName`] = targetCustomer.name;
                }
            }
        }
    }

    // 5. Update Fulfill Paper Mappings
    if (allFulfillPaperMappingsSnapshot.exists()) {
        const allMappings: Record<string, FulfillPaperInventoryMapping> = allFulfillPaperMappingsSnapshot.val();
        for (const mappingId in allMappings) {
            if (sourceCustomerOrders.has(allMappings[mappingId].orderId)) {
                // The order item within the mapping is a snapshot, but we'll update the name for consistency
                updates[`fulfillPaperInventoryMapping/${mappingId}/orderItem/customerName`] = targetCustomer.name;
            }
        }
    }

    // 6. Update Production Reports (specifically the created ReadyBoardStock items)
    if (allProductionReportsSnapshot.exists()) {
        const allReports: Record<string, Record<string, Record<string, ProductionReportEntry>>> = allProductionReportsSnapshot.val();
        for (const date in allReports) {
            for (const machine in allReports[date]) {
                if(machine === 'attachments' || machine === 'isFrozen' || machine === 'dryer' || machine === 'kettle') continue;
                const machineReports = allReports[date][machine];
                for(const planId in machineReports) {
                    const report = machineReports[planId];
                    const planEntry = report.planEntry; // Assuming planEntry is stored on the report
                    if (planEntry && sourceCustomerOrders.has(planEntry.orderId)) {
                        if (report.readyBoardStockId) {
                            updates[`inventory/readyBoardStock/${report.readyBoardStockId}/customerName`] = targetCustomer.name;
                        }
                    }
                }
            }
        }
    }

    // 7. Delete the old customer record
    updates[`customers/${sourceCustomerId}`] = null;

    // Execute all updates atomically
    await update(ref(db), updates);
}

// --- Product Config ---
export async function getProductConfig(): Promise<ProductConfig> {
    try {
        const snapshot = await get(configRef);
        if (snapshot.exists()) {
            return snapshot.val();
        }
        // Fallback to default if nothing in DB
        return { 
            designOptions: defaultDesignOptions.map((d, i) => ({id: String(i), value: d})), 
            boardTypes: [], 
            laminationOptions: [], 
            finishOptions: [], 
            pvcOptions: [],
            idProofOptions: [],
            orderItemStatusOptions: [], 
            paperSizeOptions: [], 
            chemicalNames: [], 
            pvcTypeOptions: [], 
            incomeCategories: [], 
            expenseCategories: [] 
        };
    } catch (error) {
        console.error("Firebase read failed for product config:", error);
        throw error;
    }
}

export async function updateProductConfig(newConfig: ProductConfig): Promise<void> {
    return set(configRef, newConfig);
}

// --- User Details ---
export async function getUserDetails(uid: string, email?: string): Promise<UserDetails | null> {
  // Always try UID first, as it's the standard.
  if (uid) {
    const userRef = ref(db, `users/${uid}`);
    const snapshot = await get(userRef);
    if (snapshot.exists()) {
      return snapshot.val() as UserDetails;
    }
  }
  
  // Fallback to email if UID lookup fails (for initial sign-in).
  if (email) {
    const safeEmail = email.replace(/\./g, ',');
    const emailRef = ref(db, `users/${safeEmail}`);
    const snapshot = await get(emailRef);
    if (snapshot.exists()) {
      return snapshot.val() as UserDetails;
    }
  }

  return null;
}


export async function setUserDetails(uid: string, details: UserDetails): Promise<void> {
    const userRef = ref(db, `users/${uid}`);
    return set(userRef, details);
}

export async function updateUserDetails(uid: string, updates: Partial<UserDetails>): Promise<void> {
    const userRef = ref(db, `users/${uid}`);
    return update(userRef, updates);
}

export async function uploadProfilePicture(uid: string, file: File): Promise<string> {
  const filePath = `profile-pictures/${uid}/${file.name}`;
  const fileRef = storageRef(storage, filePath);
  await uploadBytes(fileRef, file);
  return getDownloadURL(fileRef);
}


// --- Notifications ---
export async function getNotificationsForUser(uid: string): Promise<Notification[]> {
    const userNotificationsRef = query(ref(db, `notifications/${uid}`), orderByChild('createdAt'));
    try {
        const snapshot = await get(userNotificationsRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const notifications = Object.values(data) as Notification[];
            // Sort descending by date (newest first)
            return notifications.sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch notifications", error);
        return [];
    }
}

export async function markNotificationAsRead(uid: string, notificationId: string): Promise<void> {
    const notificationRef = ref(db, `notifications/${uid}/${notificationId}/read`);
    return set(notificationRef, true);
}

export async function markAllNotificationsAsRead(uid: string): Promise<void> {
    const userNotificationsRef = ref(db, `notifications/${uid}`);
    const snapshot = await get(userNotificationsRef);
    if (snapshot.exists()) {
        const updates: Record<string, boolean> = {};
        snapshot.forEach(childSnapshot => {
            updates[`${childSnapshot.key}/read`] = true;
        });
        await update(userNotificationsRef, updates);
    }
}


export async function sendExpiryNotifications() {
    const today = startOfToday();
    const thirtyDaysFromNow = new Date(today);
    thirtyDaysFromNow.setDate(today.getDate() + 30);
    const yesterday = subDays(today, 1);

    const certs = await getCertificates();
    const expiringCerts = certs.filter(cert => 
        cert.expiresAt && isAfter(new Date(cert.expiresAt), yesterday) && isBefore(new Date(cert.expiresAt), thirtyDaysFromNow)
    );

    if (expiringCerts.length === 0) return;

    const usersSnapshot = await get(usersRef);
    if (!usersSnapshot.exists()) return;
    const allUsers = usersSnapshot.val() as Record<string, UserDetails>;
    const adminsAndManagers = Object.values(allUsers).filter(u => u.role === 'Admin' || u.role === 'Manager');

    const notificationPromises: Promise<void>[] = [];

    for (const cert of expiringCerts) {
        const expiryDate = new Date(cert.expiresAt!);
        const daysRemaining = differenceInDays(expiryDate, today);
        const isExpired = isBefore(expiryDate, today);

        const title = isExpired ? `EXPIRED: ${cert.title}` : `Expiry Alert: ${cert.title}`;
        const message = isExpired 
            ? `This document expired on ${format(expiryDate, 'PPP')}.`
            : `This document will expire in ${daysRemaining} day(s) on ${format(expiryDate, 'PPP')}.`;
            
        // Check if a similar notification was already sent today
        const notificationCheckPromises = adminsAndManagers.map(async (user) => {
            const userNotificationsRef = ref(db, `notifications/${user.uid}`);
            const snapshot = await get(userNotificationsRef);
            if (snapshot.exists()) {
                const existingNotifs = Object.values(snapshot.val()) as Notification[];
                const alreadySent = existingNotifs.some(n => 
                    n.documentId === cert.id &&
                    isSameDay(new Date(n.createdAt), today) &&
                    n.title === title
                );
                return { user, alreadySent };
            }
            return { user, alreadySent: false };
        });

        const results = await Promise.all(notificationCheckPromises);
        
        results.forEach(({ user, alreadySent }) => {
            if (!alreadySent) {
                const newNotificationRef = push(ref(db, `notifications/${user.uid}`));
                const notification: Notification = {
                    id: newNotificationRef.key!,
                    type: 'license_expiry',
                    title,
                    message,
                    documentId: cert.id,
                    createdAt: new Date().toISOString(),
                    read: false,
                    isCritical: true
                };
                notificationPromises.push(set(newNotificationRef, notification));
            }
        });
    }
    
    await Promise.all(notificationPromises);
}

// --- Shared Documents ---
export async function uploadSharedDocument(docType: SharedDocument, file: File): Promise<string> {
    const filePath = `documents/${docType}/${file.name}`;
    const fileRef = storageRef(storage, filePath);
    
    // List and delete previous files in the directory
    const folderRef = storageRef(storage, `documents/${docType}`);
    const existingFiles = await listAll(folderRef);
    await Promise.all(existingFiles.items.map(itemRef => deleteObject(itemRef)));

    await uploadBytes(fileRef, file);
    return getDownloadURL(fileRef);
}

export async function getDocumentUrl(docType: SharedDocument): Promise<string | null> {
     const folderRef = storageRef(storage, `documents/${docType}`);
     try {
        const fileList = await listAll(folderRef);
        if (fileList.items.length > 0) {
            // Assuming there's only one file per type
            return getDownloadURL(fileList.items[0]);
        }
        return null;
     } catch (error) {
        console.error(`Failed to get URL for ${docType}`, error);
        return null;
     }
}

// --- Certificates ---

export async function getCertificates(): Promise<Certificate[]> {
    try {
        const snapshot = await get(certificatesRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const certs = Object.values(data) as Certificate[];
            return certs.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
        }
        return [];
    } catch(e) {
        console.error("Failed to fetch certificates", e);
        return [];
    }
}

export async function uploadCertificate(file: File, title: string, expiresAt?: Date): Promise<Certificate> {
    const newCertRef = push(certificatesRef);
    const newId = newCertRef.key!;
    
    const filePath = `certificates/${newId}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    
    const newCertData: Partial<Certificate> = {
        id: newId,
        title,
        url: downloadUrl,
        fileName: file.name,
        uploadedAt: new Date().toISOString(),
    };
    
    if (expiresAt) {
        newCertData.expiresAt = expiresAt.toISOString();
    }
    
    await set(newCertRef, newCertData);
    return newCertData as Certificate;
}

export async function updateCertificate(
    originalCert: Certificate, 
    newTitle: string, 
    newExpiresAt?: Date, 
    newFile?: File
): Promise<void> {
    const certRef = ref(db, `certificates/${originalCert.id}`);
    
    const updates: Partial<Certificate> = {
        title: newTitle,
        updatedAt: new Date().toISOString(),
    };
    
    if (newExpiresAt) {
        updates.expiresAt = newExpiresAt.toISOString();
    } else {
        updates.expiresAt = undefined;
    }
    
    if (newFile) {
        // Optional: delete old file if it exists and name is different
        if (originalCert.url && originalCert.fileName !== newFile.name) {
            try {
                const oldFileRef = storageRef(storage, originalCert.url);
                await deleteObject(oldFileRef);
            } catch (e) {
                console.warn(`Could not delete old certificate file ${originalCert.fileName}`, e);
            }
        }
        
        // Upload new file
        const filePath = `certificates/${originalCert.id}/${newFile.name}`;
        const fileStorageRef = storageRef(storage, filePath);
        await uploadBytes(fileStorageRef, newFile);
        const downloadUrl = await getDownloadURL(fileStorageRef);
        updates.url = downloadUrl;
        updates.fileName = newFile.name;
    }
    
    // Firebase doesn't allow saving `undefined`, so we need to remove the key if it's not set.
    const finalUpdates = JSON.parse(JSON.stringify(updates));
    if (!newExpiresAt) {
        finalUpdates.expiresAt = null;
    }

    return update(certRef, finalUpdates);
}

export async function deleteCertificate(certificate: Certificate): Promise<void> {
    const certRef = ref(db, `certificates/${certificate.id}`);
    
    try {
        const fileRef = storageRef(storage, certificate.url);
        await deleteObject(fileRef);
    } catch(e) {
        console.warn(`Could not delete file ${certificate.fileName} from storage.`, e);
    }
    
    return remove(certRef);
}


// Board Photos
export async function getBoardPhotos(): Promise<BoardPhoto[]> {
    try {
        const snapshot = await get(boardPhotosRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            // Convert from object of objects to array of objects
            return Object.entries(data).map(([id, photoData]: [string, any]) => ({
                id,
                ...photoData
            }));
        }
        return [];
    } catch (e) {
        console.error("Failed to fetch board photos", e);
        return [];
    }
}

export async function uploadBoardPhoto(designName: string, file: File): Promise<BoardPhoto> {
    const newPhotoRef = push(boardPhotosRef);
    const newId = newPhotoRef.key!;
    const filePath = `boardPhotos/${newId}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);

    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);

    const newPhotoData: BoardPhoto = {
        id: newId,
        designName,
        url: downloadUrl,
        fileName: file.name,
        uploadedAt: new Date().toISOString(),
    };
    await set(newPhotoRef, newPhotoData);
    return newPhotoData;
}


export async function deleteBoardPhoto(photo: BoardPhoto): Promise<void> {
    const dbRef = ref(db, `boardPhotos/${photo.id}`);
    try {
        const fileRef = storageRef(storage, photo.url);
        await deleteObject(fileRef);
    } catch (e) {
        console.warn(`Could not delete photo file from storage`, e);
    }
    return remove(dbRef);
}

// --- ONE TIME MIGRATIONS ---

const deleteFolderContents = async (folderRef: any) => {
    let deletedFilesCount = 0;
    try {
        const { items, prefixes } = await listAll(folderRef);
        const deleteFilePromises = items.map(item => deleteObject(item));
        const deleteFolderPromises = prefixes.map(prefix => deleteFolderContents(prefix));
        
        await Promise.all([...deleteFilePromises, ...deleteFolderPromises]);
        deletedFilesCount += items.length;
    } catch (e) {
        console.warn(`Could not fully delete contents of a folder.`, e);
    }
    return deletedFilesCount;
};

export async function deleteAllOrders(): Promise<{ deletedCount: number }> {
    const snapshot = await get(ordersRef);
    if (!snapshot.exists()) {
        return { deletedCount: 0 };
    }

    const orderCount = snapshot.size;
    const updates: Record<string, null> = {
        '/orders': null,
        '/fulfillInventoryMapping': null,
    };
    
    await update(ref(db), updates);

    return { deletedCount: orderCount };
}


export async function deleteAllProductionData(): Promise<{ dbNodes: number; storageFiles: number }> {
  const dbUpdates: Record<string, null> = {
    '/productionPlan': null,
    '/production-reports': null,
    '/fulfillPaperInventoryMapping': null,
  };

  const planAttachmentsFolder = storageRef(storage, 'production-plan-attachments');
  const reportAttachmentsFolder = storageRef(storage, 'production-report-attachments');

  const [deletedPlanFiles, deletedReportFiles] = await Promise.all([
    deleteFolderContents(planAttachmentsFolder),
    deleteFolderContents(reportAttachmentsFolder),
  ]);

  await update(ref(db), dbUpdates);

  return { dbNodes: Object.keys(dbUpdates).length, storageFiles: deletedPlanFiles + deletedReportFiles };
}

export async function deleteAllDispatchData(): Promise<{ dbNodes: number, storageFiles: number }> {
    const dbUpdates: Record<string, null> = {
        '/dispatchPlans': null,
        '/vehicles': null,
        '/vehiclePaymentRequests': null,
    };

    const dispatchStorageFolder = storageRef(storage, 'dispatch');
    
    const deletedFilesCount = await deleteFolderContents(dispatchStorageFolder);

    await update(ref(db), dbUpdates);

    return { dbNodes: Object.keys(dbUpdates).length, storageFiles: deletedFilesCount };
}

export async function deleteAllCustomers(): Promise<{ deletedCount: number }> {
    const snapshot = await get(customersRef);
    if (!snapshot.exists()) {
        return { deletedCount: 0 };
    }

    const customerCount = snapshot.size;
    await remove(customersRef);

    return { deletedCount: customerCount };
}

function parseCsvRow(row: string): string[] {
    const result: string[] = [];
    let currentField = '';
    let inQuotes = false;
    for (let i = 0; i < row.length; i++) {
        const char = row[i];
        if (char === '"' && (i === 0 || row[i - 1] !== '\\')) {
            inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
            result.push(currentField.trim());
            currentField = '';
        } else {
            currentField += char;
        }
    }
    result.push(currentField.trim());
    return result.map(field => field.startsWith('"') && field.endsWith('"') ? field.slice(1, -1) : field);
}


export async function parseAndCreateOrders(
    text: string, 
    productConfig: ProductConfig | null, 
    customers: Customer[],
    setProgress: (progress: { processed: number, total: number } | null) => void
): Promise<{ createdCount: number, rowCount: number }> {

    if (!productConfig || !customers) {
        throw new Error("Product configuration and customers must be loaded.");
    }
    
    const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
    const rowCount = lines.length - 1;
    if (rowCount < 1) throw new Error("CSV file is empty or has no data rows.");
    
    setProgress({ processed: 0, total: rowCount });

    const customerMap = new Map(customers.map(c => [c.name.toLowerCase(), c.id]));
    let createdCount = 0;
    
    const parseDate = (dateString: string, fieldName: string, rowNum: number): Date => {
        if (!dateString || dateString.trim() === '') {
             throw new Error(`Invalid ${fieldName} on row ${rowNum}: date string is empty.`);
        }
        
        // Match DD-MM-YYYY or DD/MM/YYYY and convert to YYYY-MM-DD for reliable parsing
        const parts = dateString.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
        let parsableDateString = dateString;
        if (parts) {
            const day = parts[1].padStart(2, '0');
            const month = parts[2].padStart(2, '0');
            let year = parts[3];
            if (year.length === 2) {
                year = '20' + year;
            }
            parsableDateString = `${year}-${month}-${day}`;
        }
        
        const date = new Date(parsableDateString);
        if (!isNaN(date.getTime())) return date;
        
        throw new Error(`Invalid ${fieldName} on row ${rowNum}: could not parse date "${dateString}"`);
    };

    // Group rows by Order Date and Customer Name
    const ordersMap = new Map<string, any[]>();
    for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        
        const values = parseCsvRow(line);
        const [orderDateStr, customerName] = values;
        if (!orderDateStr || !customerName) {
            console.warn(`Skipping row ${i+1} due to missing order date or customer name.`);
            continue;
        }
        const key = `${orderDateStr}-${customerName}`;
        if (!ordersMap.has(key)) {
            ordersMap.set(key, []);
        }
        ordersMap.get(key)!.push(values);
    }
    
    let processedRows = 0;

    for (const [key, rows] of ordersMap.entries()) {
        const firstRow = rows[0];
        const [orderDateStr, customerName, contactNumber, expectedDispatchDateStr] = firstRow;

        let customerId = customerMap.get(customerName.toLowerCase());
        if (!customerId) {
             const newCustomer = await addCustomerFirebase({ name: customerName, contactNumber: contactNumber || '' });
             customerId = newCustomer.id;
             customerMap.set(customerName.toLowerCase(), customerId);
        }
        
        const orderDate = parseDate(orderDateStr, "Order Date", processedRows + 2);
        const expectedDispatchDate = parseDate(expectedDispatchDateStr, "Expected Dispatch Date", processedRows + 2);

        const items: Omit<OrderItem, 'id'>[] = [];
        for (const row of rows) {
            const [, , , , boardType, thickness, size, lamination, finish, pvc, design1, design2, quantity, notes, itemStatus] = row;
            const newItem: Omit<OrderItem, 'id'> = {
                orderId: '', // placeholder
                boardType,
                thickness: parseFloat(thickness),
                size,
                lamination,
                laminateFinish: finish || '',
                pvc: pvc || '',
                side1Design: design1 || '',
                side2Design: design2 || '',
                quantity: parseInt(quantity, 10),
                orderItemStatus: itemStatus || 'Draft',
            };
            items.push(newItem);
            
            processedRows++;
            setProgress({ processed: processedRows, total: rowCount });
        }
        
        // Determine order status
        const isAllDispatched = items.every(item => item.orderItemStatus === 'Dispatched');
        const isAllCancelled = items.every(item => item.orderItemStatus === 'Cancelled');
        const hasDraftItems = items.some(item => item.orderItemStatus === 'Draft');

        let finalStatus: OrderStatus = 'draft'; // Default
        if (isAllDispatched) {
            finalStatus = 'dispatched';
        } else if (isAllCancelled) {
            finalStatus = 'cancelled';
        } else if (hasDraftItems) {
            finalStatus = 'active';
        }

        const newOrder: Omit<Order, 'id'> = {
            customerName,
            customerId,
            contactNumber,
            expectedDispatchDate: expectedDispatchDate,
            items: items as OrderItem[],
            specialNotes: firstRow[13] || '',
            status: finalStatus,
            createdAt: orderDate,
            updatedAt: orderDate,
        };

        await addOrderFirebase(newOrder);
        createdCount++;
    }

    setProgress(null);
    return { createdCount, rowCount };
}

    
