

import { db, storage } from "@/lib/firebase";
import { AcRoomPaperStockItem, ChemicalStockItem, OrderItem, PaperRollSupply, PvcStockItem, RawBoardStockItem, RawBoardSupply, ReadyBoardStockItem, ChemicalSupply, PvcSupply, StockAllocation, Order } from "@/lib/types";
import { get, ref, update, push, set, increment, remove } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";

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

export async function updateRawBoardStockOnOrderSubmit(oldOrder: Order | null, newOrder: Omit<Order, 'id'>): Promise<void> {
    const updates: Record<string, number> = {};

    const oldItems = oldOrder?.items.filter(item => !item.isFulfilledFromStock) || [];
    const newItems = newOrder.items.filter(item => !item.isFulfilledFromStock);

    const oldQtyMap = oldItems.reduce((acc, item) => {
        const key = `${item.boardType}-${String(item.thickness).replace('.', '_')}-${item.size}`;
        acc[key] = (acc[key] || 0) + item.quantity;
        return acc;
    }, {} as Record<string, number>);
    
    const newQtyMap = newItems.reduce((acc, item) => {
        const key = `${item.boardType}-${String(item.thickness).replace('.', '_')}-${item.size}`;
        acc[key] = (acc[key] || 0) + item.quantity;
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


export async function updateRawBoardStockForOrderEdit(oldItems: OrderItem[] | undefined, newItems: OrderItem[]): Promise<void> {
    const updates: Record<string, any> = {};

    const oldQtyMap = (oldItems || []).reduce((acc, item) => {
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

export async function updateReadyBoardStockForFulfillment(
    orderItem: OrderItem, 
    sourceStockItemId: string, 
    fulfilledQuantity: number,
    order: Order
): Promise<void> {
    const updates: Record<string, any> = {};

    // 1. Decrement the source stock item
    const sourceStockRef = `inventory/readyBoardStock/${sourceStockItemId}/readyQuantity`;
    updates[sourceStockRef] = increment(-fulfilledQuantity);

    // 2. Create the new fulfilled record
    const newFulfilledRef = push(readyBoardStockRef);
    const newFulfilledId = newFulfilledRef.key;
    if (!newFulfilledId) throw new Error("Could not generate a new ID for fulfilled stock record.");

    const newFulfilledItem: ReadyBoardStockItem = {
        ...orderItem, // Inherit all properties from the order item
        id: newFulfilledId,
        orderId: order.id,
        orderItemId: orderItem.id,
        customerName: order.customerName,
        readyQuantity: fulfilledQuantity,
        orderQuantity: orderItem.quantity,
        createdAt: new Date().toISOString(),
    };
    updates[`inventory/readyBoardStock/${newFulfilledId}`] = newFulfilledItem;

    if (Object.keys(updates).length > 0) {
        return update(ref(db), updates);
    }
}



export async function revertReadyBoardStockQuantity(stockItemId: string, quantity: number): Promise<void> {
    if (!stockItemId || !quantity) return;
    const stockItemRef = ref(db, `inventory/readyBoardStock/${stockItemId}`);
    
    // The fulfilled record should be deleted, and the source stock incremented.
    const updates: Record<string, any> = {};
    updates[`inventory/readyBoardStock/${stockItemId}`] = increment(quantity);
    
    // We need to find the record representing the fulfillment to delete it.
    // This logic is tricky without a direct link. We assume the fulfilledFromStockId is on the orderItem.
    // The calling function must now also handle deleting the 'fulfilled' record from the ready stock list.
    // Let's adjust this to be simpler. Let's assume the fulfilledFromStockId IS the item to delete.
    
    const snapshot = await get(stockItemRef);
    if (snapshot.exists()) {
        const stockData: ReadyBoardStockItem = snapshot.val();
        if (stockData.fulfilledFromStockId) {
            // This is a record of a fulfillment. Delete it, and add back to the source.
            const sourceStockRef = ref(db, `inventory/readyBoardStock/${stockData.fulfilledFromStockId}`);
            await update(sourceStockRef, { readyQuantity: increment(quantity) });
            await remove(stockItemRef);
        } else {
            // This is a source stock item. This function shouldn't be called on it directly.
            // But as a safeguard, we just increment.
             await update(stockItemRef, { readyQuantity: increment(quantity) });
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

export async function getAcRoomPaperStock(): Promise<Record<string, AcRoomPaperStockItem>> {
    try {
        const snapshot = await get(acRoomPaperStockRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const processedData: Record<string, AcRoomPaperStockItem> = {};

            for (const key in data) {
                const lastHyphenIndex = key.lastIndexOf('-');
                if (lastHyphenIndex === -1) continue;

                const designName = key.substring(0, lastHyphenIndex);
                const size = key.substring(lastHyphenIndex + 1);
                
                processedData[key] = {
                    key: key,
                    designName: designName,
                    size: size,
                    quantity: data[key].quantity || 0,
                    blocked: data[key].blocked || 0,
                };
            }
            return processedData;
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

const getStockKeyForRawBoardItem = (item: { boardType: string; thickness: number; size: string; }) => {
    return `${item.boardType}-${String(item.thickness).replace(/\./g, '_')}-${item.size}`;
}


export async function uploadRawBoardReport(supplyId: string, file: File): Promise<{ url: string; fileName: string }> {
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
    
    // Update raw board stock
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
    return `${item.designName.replace(/[.$#\[\]\/]/g, '_')}-${item.width}`;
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
    return item.chemicalName.replace(/ /g, '_');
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
    return `${item.pvcType.replace(/ /g, '_')}-${item.width}`;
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
