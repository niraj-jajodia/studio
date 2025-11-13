

// @ts-nocheck
import { db, storage } from "@/lib/firebase";
import { AcRoomPaperStockItem, ChemicalStockItem, OrderItem, PaperRollSupply, PvcStockItem, RawBoardStockItem, RawBoardSupply, ReadyBoardStockItem, ChemicalSupply, PvcSupply, StockAllocation, Order, FulfillInventoryMapping, GoodsReturn, PackingPlanEntry, ProductionShift, GreenpanelInvoice, CreditNote, ProductVariable } from "@/lib/types";
import { get, ref, update, push, set, increment, remove, query, orderByChild, equalTo, onValue } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";
import { getOrderByIdFirebase, updateOrderFirebase } from "./firebase-data";
import { calculateWeight, findMappingByPlanId, getProductionPlanEntries } from "./production-plan-data";
import { getProductConfig } from "./firebase-data";
import { format } from "date-fns";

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
const greenpanelInvoicesRef = ref(db, 'greenpanelInvoices');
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
        // Ignore items that are fulfilled from ready stock, as they don't affect raw board orders.
        if (item.isFulfilledFromStock) {
            return;
        }

        const key = getStockKeyForRawBoardItem(item);
        if (!stockChanges[key]) {
            stockChanges[key] = { orderChange: 0 };
        }
        stockChanges[key].orderChange += quantity;
    };

    // Revert the old items' `totalOrder` reservations.
    (oldItems || []).forEach(item => {
        // If the item was fulfilled, it had no impact on totalOrder, so no need to decrement.
        if (!item.isFulfilledFromStock) {
            processItem(item, -item.quantity);
        }
    });

    // Apply the new items' `totalOrder` reservations.
    (newItems || []).forEach(item => {
        // Only count it if it's NOT fulfilled from stock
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
        if (key) { // Ensure item has a key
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
        const newItemRef = push(readyBoardStockRef);
        fulfilledRecordId = newItemRef.key!;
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
        throw new Error(JSON.stringify({ message: "Stock reversion failed: Missing orderId or orderItemId", keys: { orderId, orderItemId } }));
    }

    const mappingQuery = query(fulfillInventoryMappingRef, orderByChild('orderItemId'), equalTo(orderItemId));
    const mappingSnapshot = await get(mappingQuery);

    if (!mappingSnapshot.exists()) {
        // This is a critical error if we expect a mapping to exist.
        throw new Error(JSON.stringify({ message: `Reversion failed: No fulfillment mapping found for order item.`, keys: { orderItemId }}));
    }
    
    const updates: Record<string, any> = {};
    const allMappings = mappingSnapshot.val() as Record<string, FulfillInventoryMapping>;
    
    // Find the specific mapping for the given orderId
    const fulfillmentKey = Object.keys(allMappings).find(key => allMappings[key].orderId === orderId);

    if (!fulfillmentKey) {
        throw new Error(JSON.stringify({ message: `Reversion failed: Fulfillment mapping for the specific order not found.`, keys: { orderId, orderItemId }}));
    }

    const mapping = allMappings[fulfillmentKey];
    const { sourceStockItem, fulfilledRecordId, fulfilledQuantity } = mapping;

    if (!sourceStockItem?.id || !fulfilledRecordId || !fulfilledQuantity) {
        throw new Error(JSON.stringify({ message: "Reversion failed: Fulfillment mapping record is incomplete.", keys: { fulfillmentId: fulfillmentKey, sourceStockItemId: sourceStockItem?.id, fulfilledRecordId, fulfilledQuantity }}));
    }
    
    // 1. Increment the generic "Stock" item's readyQuantity back.
    updates[`inventory/readyBoardStock/${sourceStockItem.id}/readyQuantity`] = increment(fulfilledQuantity);
    
    // 2. Delete the order-specific fulfilled item record.
    updates[`inventory/readyBoardStock/${fulfilledRecordId}`] = null;
    
    // 3. Delete the mapping record itself.
    updates[`fulfillInventoryMapping/${fulfillmentKey}`] = null;
    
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

export async function finalizeFulfilledItemAndMoveToStock(orderId: string, orderItemId: string, justDeleteRecord: boolean = false): Promise<Record<string, any>> {
    const updates: Record<string, any> = {};

    const mappingQuery = query(fulfillInventoryMappingRef, orderByChild('orderItemId'), equalTo(orderItemId));
    const mappingSnapshot = await get(mappingQuery);

    if (!mappingSnapshot.exists()) {
        // If there's no mapping, it means it was a production item, not a stock-fulfilled one.
        // We still need to delete its corresponding readyBoardStock record.
        if (justDeleteRecord) {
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

    // This handles cases where an item was fulfilled and then dispatched.
    if (justDeleteRecord) {
        if (fulfilledRecordId) {
            updates[`inventory/readyBoardStock/${fulfilledRecordId}`] = null;
        }
    } else {
        // This handles cases where a fulfilled item is CANCELLED.
        // The quantity should go back to the generic stock pool.
        if (sourceStockItem && fulfilledQuantity > 0) {
            updates[`inventory/readyBoardStock/${sourceStockItem.id}/readyQuantity`] = increment(fulfilledQuantity);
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

// --- Greenpanel Invoices ---

async function uploadGreenpanelInvoiceDoc(invoiceId: string, file: File): Promise<{ url: string; fileName: string }> {
    const filePath = `greenpanelInvoices/${invoiceId}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { url: downloadUrl, fileName: file.name };
}

export async function getGreenpanelInvoices(): Promise<GreenpanelInvoice[]> {
    try {
        const snapshot = await get(greenpanelInvoicesRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const invoices = Object.values(data) as GreenpanelInvoice[];
            return invoices.sort((a,b) => new Date(b.invoiceDate).getTime() - new Date(a.invoiceDate).getTime());
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch Greenpanel invoices.", error);
        throw error;
    }
}

export async function addGreenpanelInvoice(data: Omit<GreenpanelInvoice, 'id' | 'createdAt' | 'updatedAt'> & { reportFile?: File }): Promise<void> {
    const newInvoiceRef = push(greenpanelInvoicesRef);
    const newId = newInvoiceRef.key!;

    let reportUrl, reportFileName;
    if (data.reportFile) {
        const { url, fileName } = await uploadGreenpanelInvoiceDoc(newId, data.reportFile);
        reportUrl = url;
        reportFileName = fileName;
    }
    
    const newInvoice: GreenpanelInvoice = {
        ...data,
        id: newId,
        invoiceDate: format(data.invoiceDate, 'yyyy-MM-dd'),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ...(reportUrl && { reportUrl }),
        ...(reportFileName && { reportFileName }),
    }
    
    delete (newInvoice as any).reportFile;

    await set(newInvoiceRef, newInvoice);
}

export async function updateGreenpanelInvoice(id: string, data: Omit<GreenpanelInvoice, 'id' | 'createdAt' | 'updatedAt'> & { reportFile?: File }): Promise<void> {
    const invoiceRef = ref(db, `greenpanelInvoices/${id}`);
    
    let reportUrl, reportFileName;
    if (data.reportFile) {
        const { url, fileName } = await uploadGreenpanelInvoiceDoc(id, data.reportFile);
        reportUrl = url;
        reportFileName = fileName;
    }

    const updates = {
        ...data,
        invoiceDate: format(data.invoiceDate, 'yyyy-MM-dd'),
        updatedAt: new Date().toISOString(),
        ...(reportUrl && { reportUrl }),
        ...(reportFileName && { reportFileName }),
    };

    delete (updates as any).reportFile;

    return update(invoiceRef, updates);
}

export async function deleteGreenpanelInvoice(id: string): Promise<void> {
    const invoiceRef = ref(db, `greenpanelInvoices/${id}`);
    const snapshot = await get(invoiceRef);
    if(snapshot.exists()) {
        const data = snapshot.val() as GreenpanelInvoice;
        if(data.reportUrl) {
            try {
                await deleteObject(storageRef(storage, data.reportUrl));
            } catch(e) {
                console.warn(`Could not delete invoice doc from storage for id ${id}`, e);
            }
        }
    }
    return remove(invoiceRef);
}

// --- Credit Notes ---
export async function addCreditNote(invoiceId: string, creditNote: Omit<CreditNote, 'id'>): Promise<void> {
    const creditNoteRef = push(ref(db, `greenpanelInvoices/${invoiceId}/creditNotes`));
    const newId = creditNoteRef.key!;
    const newCreditNote: CreditNote = {
        ...creditNote,
        id: newId,
        cnDate: format(creditNote.cnDate, 'yyyy-MM-dd'),
    };
    await set(creditNoteRef, newCreditNote);
}

export async function updateCreditNote(invoiceId: string, creditNoteId: string, updates: Partial<Omit<CreditNote, 'id'>>): Promise<void> {
    const creditNoteRef = ref(db, `greenpanelInvoices/${invoiceId}/creditNotes/${creditNoteId}`);
    const finalUpdates = { ...updates };
    if(updates.cnDate) {
        finalUpdates.cnDate = format(updates.cnDate, 'yyyy-MM-dd');
    }
    return update(creditNoteRef, finalUpdates);
}

export async function deleteCreditNote(invoiceId: string, creditNoteId: string): Promise<void> {
    const creditNoteRef = ref(db, `greenpanelInvoices/${invoiceId}/creditNotes/${creditNoteId}`);
    return remove(creditNoteRef);
}
