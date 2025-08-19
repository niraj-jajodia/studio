
import { db, storage } from "@/lib/firebase";
import { Order } from "@/lib/types";
import { get, ref, remove, set, update, push } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, listAll } from "firebase/storage";

const ordersRef = ref(db, 'orders');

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
    const newOrder: Order = {
        ...order,
        id: newId,
        createdAt: now,
        updatedAt: now,
    };

    // Firebase expects plain objects, so convert dates to ISO strings for storing
    const savableOrder = {
        ...newOrder,
        expectedDispatchDate: newOrder.expectedDispatchDate.toISOString(),
        createdAt: newOrder.createdAt.toISOString(),
        updatedAt: newOrder.updatedAt.toISOString(),
    };


    await set(newOrderRef, savableOrder);
    return newOrder;
}

export async function updateOrderFirebase(orderId: string, updates: Partial<Omit<Order, 'id' | 'createdAt'>>): Promise<void> {
    const orderRef = ref(db, `orders/${orderId}`);
    
    // Create a new object for Firebase with only the fields to be updated
    const savableUpdates: Record<string, any> = { ...updates };
    
    // Convert any Date objects in updates to ISO strings
    if (updates.expectedDispatchDate instanceof Date) {
        savableUpdates.expectedDispatchDate = updates.expectedDispatchDate.toISOString();
    }
    
    // Always update the 'updatedAt' timestamp
    savableUpdates.updatedAt = new Date().toISOString();

    // Remove id from updates if it exists to avoid writing it to the database record
    delete savableUpdates.id;

    return update(orderRef, savableUpdates);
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

// --- Shared Documents ---

export async function uploadSharedDocument(docType: SharedDocument, file: File): Promise<string> {
    const filePath = `shared/${docType}/${file.name}`;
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

export async function testStorageConnectivity(): Promise<{success: boolean; message: string; data?: any}> {
    try {
        const rootRef = storageRef(storage, '/');
        const result = await listAll(rootRef);
        const folders = result.prefixes.map(folderRef => folderRef.name);
        return {
            success: true,
            message: "Successfully connected to Firebase Storage.",
            data: {
                folders
            }
        };
    } catch (error: any) {
        console.error("Firebase Storage connectivity test failed:", error);
        // Provide more specific error messages if possible
        if (error.code === 'storage/unauthorized') {
            return {
                success: false,
                message: "Connection failed: You do not have permission to access Firebase Storage. Please check your Storage security rules in the Firebase Console."
            };
        }
        if (error.code === 'storage/object-not-found') {
             return {
                success: false,
                message: "Connection failed: The storage bucket was not found. Please ensure your firebase config is correct."
            };
        }
        return {
            success: false,
            message: `An unknown error occurred: ${error.message}`
        };
    }
}
