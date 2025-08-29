

import { db, storage } from "@/lib/firebase";
import { Order, UserDetails, Customer, ProductConfig, ProductVariable, BoardType, ThicknessOption, ReadyBoardStockItem, BoardPhoto, StockAllocation, OrderItem } from "@/lib/types";
import { get, ref, remove, set, update, push, increment } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, listAll, deleteObject } from "firebase/storage";
import { designOptions as defaultDesignOptions } from "./design-options";
import { updateRawBoardStockForOrderEdit, revertReadyBoardStockQuantity, updateReadyBoardStockForFulfillment } from "./inventory-data";

const ordersRef = ref(db, 'orders');
const customersRef = ref(db, 'customers');
const configRef = ref(db, 'productConfiguration');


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

export async function addOrderFirebase(order: Omit<Order, 'id'>): Promise<Order> {
    const newOrderRef = push(ordersRef);
    const newId = newOrderRef.key;
    if (!newId) throw new Error("Failed to generate a new order ID.");

    const now = new Date();
    // Use the provided createdAt if it exists (for imports), otherwise use the current date
    const newOrder: Order = {
        ...order,
        id: newId,
        createdAt: order.createdAt || now,
        updatedAt: now,
    };

    // Firebase expects plain objects, so convert dates to ISO strings for storing
    const savableOrder = {
        ...newOrder,
        expectedDispatchDate: newOrder.expectedDispatchDate.toISOString(),
        createdAt: newOrder.createdAt.toISOString(),
        updatedAt: newOrder.updatedAt.toISOString(),
    };
    
    // Perform inventory updates in parallel with saving the order
    const inventoryUpdatePromises: Promise<any>[] = [];

    // Update raw board stock for items not fulfilled from ready stock
    const rawStockItems = savableOrder.items.filter(item => !item.isFulfilledFromStock);
    if(rawStockItems.length > 0) {
        inventoryUpdatePromises.push(updateRawBoardStockForOrderEdit(null, rawStockItems));
    }
    
    // Handle ready stock fulfillment
    const fulfilledItems = newOrder.items.filter(i => i.isFulfilledFromStock && i.fulfilledFromStockId);
    if(fulfilledItems.length > 0) {
        for(const item of fulfilledItems) {
            inventoryUpdatePromises.push(updateReadyBoardStockForFulfillment(item, item.fulfilledFromStockId!, item.quantity, newOrder));
        }
    }


    await Promise.all([
        set(newOrderRef, savableOrder),
        ...inventoryUpdatePromises
    ]);

    return newOrder;
}

export async function updateOrderFirebase(orderId: string, updates: Partial<Omit<Order, 'id' | 'createdAt'>>, oldOrder?: Order): Promise<void> {
    if (!oldOrder) {
        // If there's no old order to compare against, just update. This is not ideal for stock management.
        const orderRef = ref(db, `orders/${orderId}`);
        await update(orderRef, { ...updates, updatedAt: new Date().toISOString() });
        return;
    }
    
    const newItems = updates.items || [];
    const oldItems = oldOrder.items || [];

    // 1. Revert stock for items that were fulfilled but are now not.
    const revertPromises = oldItems
        .filter(oldItem => oldItem.isFulfilledFromStock && oldItem.fulfilledFromStockId)
        .filter(oldItem => {
            const newItem = newItems.find(ni => ni.id === oldItem.id);
            // Revert if: item is deleted, no longer fulfilled, or fulfilled from a *different* stock item
            return !newItem || !newItem.isFulfilledFromStock || newItem.fulfilledFromStockId !== oldItem.fulfilledFromStockId;
        })
        .map(itemToRevert => revertReadyBoardStockQuantity(itemToRevert, itemToRevert.fulfilledFromStockId!, itemToRevert.quantity));

    // 2. Fulfill stock for items that are newly marked as fulfilled.
    const fulfillPromises = newItems
        .filter(newItem => newItem.isFulfilledFromStock && newItem.fulfilledFromStockId)
        .filter(newItem => {
            const oldItem = oldItems.find(oi => oi.id === newItem.id);
            // Fulfill if: it's a new item, or it was not fulfilled before, or it was fulfilled from a different stock.
            return !oldItem || !oldItem.isFulfilledFromStock || oldItem.fulfilledFromStockId !== newItem.fulfilledFromStockId;
        })
        .map(itemToFulfill => updateReadyBoardStockForFulfillment(itemToFulfill, itemToFulfill.fulfilledFromStockId!, itemToFulfill.quantity, { ...oldOrder, ...updates, id: orderId } as Order));

    // 3. Update raw board stock based on changes to non-fulfilled items
    const rawStockUpdatePromise = updateRawBoardStockForOrderEdit(
        oldItems.filter(item => !item.isFulfilledFromStock),
        newItems.filter(item => !item.isFulfilledFromStock)
    );

    // 4. Update the order data itself
    const orderRef = ref(db, `orders/${orderId}`);
    const savableUpdates: Record<string, any> = { ...updates };
    if (updates.expectedDispatchDate instanceof Date) {
        savableUpdates.expectedDispatchDate = updates.expectedDispatchDate.toISOString();
    }
    savableUpdates.updatedAt = new Date().toISOString();
    delete savableUpdates.id;

    const updateOrderPromise = update(orderRef, savableUpdates);

    // Execute all promises
    await Promise.all([
        ...revertPromises,
        ...fulfillPromises,
        rawStockUpdatePromise,
        updateOrderPromise
    ]);
}

export async function deleteOrderFirebase(orderId: string): Promise<void> {
    const orderRef = ref(db, `orders/${orderId}`);
    return remove(orderRef);
}

export async function getOrderByIdFirebase(orderId: string): Promise<Order | null> {
    try {
        const orderRef = ref(db, `orders/${orderId}`);
        const snapshot = await get(orderRef);
        if (snapshot.exists()) {
            return toOrder(orderId, snapshot.val());
        }
        return null;
    } catch (error) {
        console.error("Firebase read failed for single order:", error);
        return null;
    }
}

export async function uploadOrderFile(orderId: string, file: File, fileType: 'loadingSlip' | 'invoice'): Promise<string> {
    const filePath = `orders/${orderId}/${fileType}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return downloadUrl;
}

// --- Customers ---
export async function getCustomersFirebase(): Promise<Customer[]> {
    try {
        const snapshot = await get(customersRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            return Object.entries(data).map(([id, customerData]: [string, any]) => ({
                id,
                name: customerData.name,
                contactNumber: customerData.contactNumber,
            }));
        } else {
            return [];
        }
    } catch (error) {
        console.error("Firebase customer read failed:", error);
        return [];
    }
}

export async function addCustomerFirebase(customer: Omit<Customer, 'id'>): Promise<Customer> {
    const newCustomerRef = push(customersRef);
    const newId = newCustomerRef.key;
    if (!newId) throw new Error("Failed to generate a new customer ID.");

    const newCustomer: Customer = {
        ...customer,
        id: newId,
    };
    
    await set(newCustomerRef, {
        name: newCustomer.name,
        contactNumber: newCustomer.contactNumber
    });
    return newCustomer;
}

export async function updateCustomerFirebase(customerId: string, updates: Partial<Omit<Customer, 'id'>>): Promise<void> {
    const customerRef = ref(db, `customers/${customerId}`);
    return update(customerRef, updates);
}


// --- Shared Documents ---

export async function uploadSharedDocument(docType: SharedDocument, file: File): Promise<string> {
    const fileExtension = file.name.split('.').pop() || 'pdf';
    const fileName = `document.${fileExtension}`;
    const filePath = `shared/${docType}/${fileName}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);

    // Save the URL to the database at the correct path
    const docInfoRef = ref(db, `sharedDocuments/${docType}`);
    await set(docInfoRef, { url: downloadUrl, updatedAt: new Date().toISOString(), name: file.name });
    
    return downloadUrl;
}

export async function getDocumentUrl(docType: SharedDocument): Promise<string | null> {
    try {
        const docRef = ref(db, `sharedDocuments/${docType}/url`);
        const snapshot = await get(docRef);
        if (snapshot.exists()) {
            return snapshot.val();
        }
        return null;
    } catch (error) {
        console.error(`Firebase read failed for document URL (${docType}):`, error);
        return null;
    }
}

// --- Board Photos ---
const boardPhotosRef = ref(db, 'boardPhotos');

export async function uploadBoardPhoto(designName: string, file: File): Promise<BoardPhoto> {
    const newPhotoRef = push(boardPhotosRef);
    const newId = newPhotoRef.key;
    if (!newId) throw new Error("Failed to generate new photo ID.");

    const filePath = `boardPhotos/${designName}/${newId}-${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);

    const newPhoto: BoardPhoto = {
        id: newId,
        designName,
        url: downloadUrl,
        fileName: file.name,
        uploadedAt: new Date().toISOString(),
    };

    await set(newPhotoRef, newPhoto);
    return newPhoto;
}

export async function getBoardPhotos(): Promise<BoardPhoto[]> {
    try {
        const snapshot = await get(boardPhotosRef);
        if (snapshot.exists()) {
            return Object.values(snapshot.val() as Record<string, BoardPhoto>);
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch board photos", error);
        return [];
    }
}

export async function deleteBoardPhoto(photo: BoardPhoto): Promise<void> {
    const photoDbRef = ref(db, `boardPhotos/${photo.id}`);
    const photoStorageRef = storageRef(storage, photo.url);
    try {
        await deleteObject(photoStorageRef);
    } catch (error: any) {
        if (error.code !== 'storage/object-not-found') {
            console.error("Failed to delete photo from storage:", error);
            throw error;
        }
    }
    await remove(photoDbRef);
}


// --- User Details ---

export async function getUserDetails(uid: string): Promise<UserDetails | null> {
    try {
        const userRef = ref(db, `users/${uid}`);
        const snapshot = await get(userRef);
        if (snapshot.exists()) {
            return snapshot.val() as UserDetails;
        }
        return null;
    } catch (error) {
        console.error("Firebase read failed for user details:", error);
        return null;
    }
}

export async function setUserDetails(uid: string, details: Partial<UserDetails>): Promise<void> {
    const userRef = ref(db, `users/${uid}`);
    const existingDetails = await getUserDetails(uid);
    const newDetails = { ...existingDetails, ...details, uid, email: details.email || existingDetails?.email };
    return set(userRef, newDetails);
}

export async function updateUserDetails(uid: string, updates: Partial<UserDetails>): Promise<void> {
    const userRef = ref(db, `users/${uid}`);
    return update(userRef, updates);
}

export async function uploadProfilePicture(uid: string, file: File): Promise<string> {
    const fileExtension = file.name.split('.').pop() || 'png';
    const fileName = `profile.${fileExtension}`;
    const filePath = `users/${uid}/profile/${fileName}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    return getDownloadURL(fileStorageRef);
}

// --- Product Configuration ---

const createDefaultConfig = (): ProductConfig => {
    const toVariable = (value: string): ProductVariable => ({ id: value.toLowerCase().replace(/ /g, '-'), value });
    const defaultSizes = ["8x4", "8x3", "7x4", "7x3", "6x4", "6x3", "5x3"].map(toVariable);
    const paperSizes = ["8x4", "8x3", "6x4", "6x3", "5x4", "5x3"].map(toVariable);
    
    const toThickness = (value: number): ThicknessOption => ({ 
        id: String(value), 
        value,
        sizes: defaultSizes, // Assign default sizes to all thicknesses
    });

    const defaultBoardTypes: BoardType[] = [
        { id: 'bagasse', value: 'Bagasse', thicknesses: [11, 17, 18, 25].map(toThickness) },
        { id: 'pb', value: 'PB', thicknesses: [9.75, 16.75].map(toThickness) },
        { id: 'mdf', value: 'MDF', thicknesses: [1.9, 3, 4, 5.5, 7, 7.5, 8, 11, 16, 17, 18, 25].map(toThickness) },
        { id: 'hdf', value: 'HDF', thicknesses: [1.9, 3, 4, 5.5, 7, 7.5, 8, 11, 16, 17, 18, 25].map(toThickness) },
        { id: 'hdmr', value: 'HDMR', thicknesses: [1.9, 3, 4, 5.5, 7, 7.5, 8, 11, 16, 17, 18, 25].map(toThickness) }
    ];

    const defaultOrderItemStatusOptions = [
        'Paper Ready (Pending Press)',
        'OSR (Pending BSL)',
        'OSL (Pending Packing)',
        'BSL (Pending Packing)',
        'Completed',
        'Dispatched',
        'Cancelled',
        'On Hold',
        'Fulfilled from Ready Stock',
    ].map(toVariable);

    const defaultChemicalNames = [
        "MEG", "Acitic Acid", "Technical Urea", "Melamine", "Formaline", "Caustic Sode"
    ].map(toVariable);

    const defaultPvcTypeOptions = ["Plain", "ColorStar", "Eastlam"].map(toVariable);

    return {
        boardTypes: defaultBoardTypes,
        laminationOptions: ["BSL", "OSL", "OSR", "Plain"].map(toVariable),
        finishOptions: ['Matte', 'Glossy', 'Matt-Glossy', '3D', 'Textured - Naagin', 'Textured - Bricks'].map(toVariable),
        pvcOptions: ['Both Side PVC', 'One Side PVC', 'No PVC'].map(toVariable),
        designOptions: defaultDesignOptions.map(toVariable),
        orderItemStatusOptions: defaultOrderItemStatusOptions,
        paperSizeOptions: paperSizes,
        chemicalNames: defaultChemicalNames,
        pvcTypeOptions: defaultPvcTypeOptions,
        rawBoardWeightConfig: {},
    };
};

export async function getProductConfig(): Promise<ProductConfig> {
    try {
        const snapshot = await get(configRef);
        if (snapshot.exists()) {
            const config = snapshot.val();
            let needsUpdate = false;

            // Migration for old structure
            if (config.boardTypes && config.boardTypes[0].thicknesses && !config.boardTypes[0].thicknesses[0].sizes) {
                console.log("Migrating product config to new structure with sizes...");
                const defaultSizes = config.sizeOptions || ["8x4", "8x3", "7x4", "7x3", "6x4", "6x3", "5x3"].map((v: string) => ({ id: v.toLowerCase().replace(/ /g, '-'), value: v }));
                
                config.boardTypes = config.boardTypes.map((bt: BoardType) => ({
                    ...bt,
                    thicknesses: bt.thicknesses.map((t: Omit<ThicknessOption, 'sizes'>) => ({
                        ...t,
                        sizes: defaultSizes
                    }))
                }));

                delete config.thicknessOptions;
                delete config.sizeOptions;
                needsUpdate = true;
            }

            // Add orderItemStatusOptions if it doesn't exist
            if (!config.orderItemStatusOptions) {
                config.orderItemStatusOptions = createDefaultConfig().orderItemStatusOptions;
                needsUpdate = true;
            } else {
                // Ensure 'Fulfilled from Ready Stock' exists
                const hasFulfilled = config.orderItemStatusOptions.some((o: ProductVariable) => o.value === 'Fulfilled from Ready Stock');
                if (!hasFulfilled) {
                    config.orderItemStatusOptions.push({ id: 'fulfilled-from-ready-stock', value: 'Fulfilled from Ready Stock' });
                    needsUpdate = true;
                }
            }


            // Add paperSizeOptions if it doesn't exist
             if (!config.paperSizeOptions) {
                config.paperSizeOptions = createDefaultConfig().paperSizeOptions;
                needsUpdate = true;
            }

            // Add chemicalNames if it doesn't exist
            if (!config.chemicalNames) {
                config.chemicalNames = createDefaultConfig().chemicalNames;
                needsUpdate = true;
            }
            
            if (!config.pvcTypeOptions) {
                config.pvcTypeOptions = createDefaultConfig().pvcTypeOptions;
                needsUpdate = true;
            }

            if (needsUpdate) {
                await set(configRef, config);
            }
            
            return config;
        } else {
            // If no config exists, create and return the default one
            const defaultConfig = createDefaultConfig();
            await set(configRef, defaultConfig);
            return defaultConfig;
        }
    } catch (error) {
        console.error("Firebase product config read failed:", error);
        // Fallback to a memory-only default config on error
        return createDefaultConfig();
    }
}

export async function updateProductConfig(config: ProductConfig): Promise<void> {
    try {
        return await set(configRef, config);
    } catch (error) {
        console.error("Firebase product config update failed:", error);
        throw error;
    }
}

async function deleteFolderContents(path: string) {
    if (path === 'resources') {
        console.log("Skipping deletion of resources folder.");
        return;
    }
    const folderRef = storageRef(storage, path);
    try {
        const res = await listAll(folderRef);
        const deletePromises = res.items.map((itemRef) => deleteObject(itemRef));
        await Promise.all(deletePromises);
        // Also delete subfolders
        const folderPromises = res.prefixes.map(prefixRef => deleteFolderContents(prefixRef.fullPath));
        await Promise.all(folderPromises);
    } catch (error) {
        console.error(`Failed to delete folder contents at ${path}:`, error);
        // Don't re-throw, allow other deletions to proceed.
    }
}


// --- Data Reset ---
export async function resetAllData(): Promise<void> {
    const dbNodesToDelete: Record<string, null> = {
        '/orders': null,
        '/customers': null,
        '/production-reports': null,
        '/productionPlan': null,
        '/sharedDocuments': null,
        '/inventory': null,
        '/users': null,
        '/employees': null,
        '/attendance': null,
        '/contractVendors': null,
        '/vendorPayments': null,
        '/vehicles': null,
        '/dispatchPlans': null,
        '/boardPhotos': null,
        '/incomingStock': null,
    };

    const storageFoldersToDelete = [
        'orders',
        'production-plan-attachments',
        'production-reports',
        'shared',
        'users',
        'employees',
        'vendorPayments',
        'dispatch',
        'boardPhotos',
        'incomingStock',
    ];

    try {
        // Clear specified database nodes, leaving productConfiguration intact
        await update(ref(db), dbNodesToDelete);

        // Clear specified storage folders, leaving resources intact
        await Promise.all(storageFoldersToDelete.map(folder => deleteFolderContents(folder)));
        
    } catch (error) {
        console.error("Firebase data reset failed:", error);
        throw error;
    }
}
