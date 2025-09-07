

import { db, storage } from "@/lib/firebase";
import { Order, UserDetails, Customer, ProductConfig, ProductVariable, BoardType, ThicknessOption, ReadyBoardStockItem, BoardPhoto, StockAllocation, OrderItem, FulfillInventoryMapping, Notification, Certificate, DailyCashExpense, CashExpenseTotals } from "@/lib/types";
import { get, ref, remove, set, update, push, increment, query, orderByChild, equalTo } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, listAll, deleteObject } from "firebase/storage";
import { designOptions as defaultDesignOptions } from "./design-options";
import { updateRawBoardStockForOrderEdit, revertReadyBoardStockQuantity, updateReadyBoardStockForFulfillment, getDailyCashExpenses } from "./inventory-data";
import { differenceInDays, isBefore, isAfter, subDays, startOfToday, format, isSameDay } from "date-fns";

const ordersRef = ref(db, 'orders');
const customersRef = ref(db, 'customers');
const configRef = ref(db, 'productConfiguration');
const usersRef = ref(db, 'users');
const notificationsRef = ref(db, 'notifications');
const certificatesRef = ref(db, 'certificates');
const totalsRef = ref(db, 'cashExpenseTotals');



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
    
    const inventoryUpdatePromises: Promise<any>[] = [];

    // Update raw board stock for draft items
    const draftItems = savableOrder.items.filter(item => item.orderItemStatus === 'Draft' || !item.orderItemStatus);
    if(draftItems.length > 0) {
        inventoryUpdatePromises.push(updateRawBoardStockForOrderEdit(null, draftItems));
    }
    
    // Process fulfilled items
    const fulfilledItems = newOrder.items.filter(i => i.isFulfilledFromStock && i.fulfilledFromStockId);
    if(fulfilledItems.length > 0) {
        for(const item of fulfilledItems) {
            inventoryUpdatePromises.push(updateReadyBoardStockForFulfillment(item, newOrder));
        }
    }


    await Promise.all([
        set(newOrderRef, savableOrder),
        ...inventoryUpdatePromises
    ]);

    // Send notifications if the order is not a draft
    if (newOrder.status !== 'draft') {
        await sendNewOrderNotification(newOrder);
    }

    return newOrder;
}

export async function updateOrderFirebase(orderId: string, updates: Partial<Omit<Order, 'id' | 'createdAt'>>, oldOrder?: Order): Promise<void> {
    if (!oldOrder) {
        console.error("Old order data is missing, cannot perform accurate inventory updates.");
        const orderRef = ref(db, `orders/${orderId}`);
        await update(orderRef, { ...updates, updatedAt: new Date().toISOString() });
        return;
    }

    const newItems = updates.items || oldOrder.items;
    const oldItemsMap = new Map((oldOrder.items || []).map(item => [item.id, item]));
    const newItemsMap = new Map((newItems || []).map(item => [item.id, item]));

    const updatePromises: Promise<void>[] = [];

    // --- Inventory Reversion & Fulfillment Logic for Ready Stock ---
    // Iterate over old items to see if they were fulfilled and now need reversion
    oldItemsMap.forEach(oldItem => {
        const newItem = newItemsMap.get(oldItem.id);
        const wasFulfilled = oldItem.isFulfilledFromStock && oldItem.fulfilledFromStockId;

        if (wasFulfilled) {
            // Revert if: item was fulfilled but is now deleted, OR its status changed to not-fulfilled, OR it's fulfilled from a different stock item.
            const needsReversion = !newItem || !newItem.isFulfilledFromStock || newItem.fulfilledFromStockId !== oldItem.fulfilledFromStockId;
            if (needsReversion) {
                updatePromises.push(revertReadyBoardStockQuantity(orderId, oldItem.id));
            }
        }
    });
    
    // Iterate over new items to see what needs to be newly fulfilled
    newItemsMap.forEach(newItem => {
        const oldItem = oldItemsMap.get(newItem.id);
        const isNewlyFulfilled = newItem.isFulfilledFromStock && (!oldItem || !oldItem.isFulfilledFromStock || newItem.fulfilledFromStockId !== oldItem.fulfilledFromStockId);

        if (isNewlyFulfilled) {
            const updatedOrder = { ...oldOrder, ...updates, items: newItems } as Order;
            updatePromises.push(updateReadyBoardStockForFulfillment(newItem, updatedOrder));
        }
    });
    
    // --- Raw Board Stock Logic for Draft Items ---
    updatePromises.push(updateRawBoardStockForOrderEdit(oldOrder.items, newItems));


    // --- Update the order data itself ---
    const orderRef = ref(db, `orders/${orderId}`);
    const savableUpdates: Record<string, any> = { ...updates };
    if (updates.expectedDispatchDate instanceof Date) {
        savableUpdates.expectedDispatchDate = updates.expectedDispatchDate.toISOString();
    }
    savableUpdates.updatedAt = new Date().toISOString();
    delete savableUpdates.id;

    updatePromises.push(update(orderRef, savableUpdates));

    if (updates.status && updates.status !== oldOrder.status) {
        let actionText = '';
        if (updates.status === 'on-hold') actionText = 'On Hold';
        if (updates.status === 'active' && oldOrder.status === 'on-hold') actionText = 'Resumed';
        if (updates.status === 'cancelled') actionText = 'Cancelled';
        if (updates.status === 'dispatched') actionText = 'Dispatched';
        // A general "Updated" notification will be sent if the status change is not one of the above special cases
        // or if other fields besides status are changed.
        if (!actionText && JSON.stringify(updates) !== JSON.stringify(oldOrder)) {
             actionText = 'Updated';
        }
        
        if (actionText) {
            const updatedOrder = { ...oldOrder, ...savableUpdates } as Order;
            updatePromises.push(sendOrderUpdateNotification(updatedOrder, actionText));
        }
    } else if (JSON.stringify(updates) !== JSON.stringify(oldOrder)) {
        // Send a general "Updated" notification if status didn't change but other fields did.
        const updatedOrder = { ...oldOrder, ...savableUpdates } as Order;
        updatePromises.push(sendOrderUpdateNotification(updatedOrder, 'Updated'));
    }

    await Promise.all(updatePromises);
}


export async function deleteOrderFirebase(orderId: string): Promise<void> {
    const orderRef = ref(db, `orders/${orderId}`);
    const orderSnapshot = await get(orderRef);
    if (!orderSnapshot.exists()) {
        console.warn(`Order ${orderId} not found for deletion.`);
        return;
    }
    const orderToDelete = toOrder(orderId, orderSnapshot.val());

    // Create promises for all stock reversions
    const inventoryUpdatePromises: Promise<void>[] = [];
    
    // Revert draft items from raw board stock
    const draftItems = orderToDelete.items.filter(item => item.orderItemStatus === 'Draft' || !item.orderItemStatus);
    if (draftItems.length > 0) {
        inventoryUpdatePromises.push(updateRawBoardStockForOrderEdit(draftItems, []));
    }
    
    // Revert fulfilled items from ready stock
    const fulfilledItems = orderToDelete.items.filter(item => item.isFulfilledFromStock);
    for (const item of fulfilledItems) {
        inventoryUpdatePromises.push(revertReadyBoardStockQuantity(orderToDelete.id, item.id));
    }

    // Wait for all inventory updates to complete before deleting the order
    await Promise.all(inventoryUpdatePromises);
    
    // Finally, delete the order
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

export async function getOrdersByCustomerId(customerId: string): Promise<Order[]> {
    try {
        const q = query(ordersRef, orderByChild('customerId'), equalTo(customerId));
        const snapshot = await get(q);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const orders = Object.entries(data).map(([id, orderData]) => toOrder(id, orderData));
            return orders.sort((a,b) => b.createdAt.getTime() - a.createdAt.getTime());
        }
        return [];
    } catch (error) {
        console.error("Firebase read failed for customer orders:", error);
        return [];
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
        if (!snapshot.exists()) {
            return [];
        }
        
        const data = snapshot.val();
        const customersArray = Object.entries(data).map(([id, customerData]: [string, any]) => ({
            id,
            name: customerData.name,
            contactNumber: customerData.contactNumber,
        }));
        
        // Deduplicate customers by name, keeping the one with the contact number if possible.
        const uniqueCustomers: Record<string, Customer> = {};
        for(const customer of customersArray) {
            if (!customer.name) continue;
            const nameKey = customer.name.toLowerCase().trim();
            if (!uniqueCustomers[nameKey] || (customer.contactNumber && !uniqueCustomers[nameKey].contactNumber)) {
                uniqueCustomers[nameKey] = customer;
            }
        }
        
        return Object.values(uniqueCustomers);

    } catch (error) {
        console.error("Firebase customer read failed:", error);
        return [];
    }
}

export async function getCustomerByIdFirebase(id: string): Promise<Customer | null> {
    try {
        const customerRef = ref(db, `customers/${id}`);
        const snapshot = await get(customerRef);
        if (snapshot.exists()) {
            return { id, ...snapshot.val() };
        }
        return null;
    } catch (error) {
        console.error(`Firebase: Could not fetch customer ${id}`, error);
        throw error;
    }
}


export async function addCustomerFirebase(customer: Omit<Customer, 'id'>): Promise<Customer> {
    const snapshot = await get(query(customersRef, orderByChild('name'), equalTo(customer.name)));
    if (snapshot.exists()) {
        throw new Error("Customer name must be unique. A customer with this name already exists.");
    }
    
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

export async function deleteCustomerFirebase(id: string): Promise<void> {
    const customerRef = ref(db, `customers/${id}`);
    return remove(customerRef);
}


// --- Shared Documents ---

export type SharedDocument = 'productCatalogue' | 'priceList' | 'bankDetails';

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

// --- Notifications ---
let isNotificationCheckRunning = false;

export async function getNotificationsForUser(uid: string): Promise<Notification[]> {
    try {
        const userNotificationsRef = ref(db, `notifications/${uid}`);
        const snapshot = await get(query(userNotificationsRef, orderByChild('createdAt')));
        if (snapshot.exists()) {
            const notifications = Object.values(snapshot.val()) as Notification[];
            return notifications.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        }
        return [];
    } catch (error) {
        console.error("Error fetching notifications:", error);
        return [];
    }
}

export async function markNotificationAsRead(uid: string, notificationId: string): Promise<void> {
    const notificationRef = ref(db, `notifications/${uid}/${notificationId}/read`);
    return set(notificationRef, true);
}

export async function markAllNotificationsAsRead(uid: string): Promise<void> {
    const userNotificationsRef = ref(db, `notifications/${uid}`);
    const snapshot = await get(query(userNotificationsRef, orderByChild('read'), equalTo(false)));
    if (snapshot.exists()) {
        const updates: Record<string, any> = {};
        snapshot.forEach(childSnapshot => {
            updates[`${childSnapshot.key}/read`] = true;
        });
        return update(userNotificationsRef, updates);
    }
}

export async function sendExpiryNotifications() {
    if (isNotificationCheckRunning) {
        return;
    }
    isNotificationCheckRunning = true;

    try {
        const [allCerts, allUsersSnapshot, allNotificationsSnapshot] = await Promise.all([
            getCertificates(),
            get(usersRef),
            get(notificationsRef),
        ]);

        if (!allUsersSnapshot.exists()) return;
        const allUsers = allUsersSnapshot.val() as Record<string, UserDetails>;
        const allNotifications = allNotificationsSnapshot.val() || {};

        const adminManagerUids = Object.keys(allUsers).filter(uid => allUsers[uid].role === 'Admin' || allUsers[uid].role === 'Manager');
        if (adminManagerUids.length === 0) return;

        const today = startOfToday();
        const notificationPromises: Promise<void>[] = [];

        for (const cert of allCerts) {
            if (!cert.expiresAt) continue;
            const expiryDate = new Date(cert.expiresAt);
            const daysUntilExpiry = differenceInDays(expiryDate, today);

            if (daysUntilExpiry <= 30) {
                for (const uid of adminManagerUids) {
                    const userNotifications = Object.values(allNotifications[uid] || {}) as Notification[];
                    
                    const mostRecentNotification = userNotifications
                        .filter(n => n.documentId === cert.id)
                        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

                    let shouldCreateNew = true;

                    if (mostRecentNotification) {
                        const lastNotifDate = new Date(mostRecentNotification.createdAt);
                        const isUrgent = daysUntilExpiry <= 7;

                        if (isUrgent) {
                            // Daily check for urgent items
                            if (isSameDay(lastNotifDate, today)) {
                                shouldCreateNew = false;
                            }
                        } else {
                            // Weekly check for less urgent items
                            const sevenDaysAgo = subDays(today, 7);
                            if (isAfter(lastNotifDate, sevenDaysAgo)) {
                                shouldCreateNew = false;
                            }
                        }
                    }

                    if (shouldCreateNew) {
                        const isExpired = isBefore(expiryDate, today);
                        const title = `${isExpired ? 'License Expired' : 'License Expiring'}: ${cert.title}`;
                        const message = isExpired
                          ? `Expired on ${format(expiryDate, 'PPP')}. Please take action.`
                          : `Expires in ${daysUntilExpiry} day(s) on ${format(expiryDate, 'PPP')}.`;
                        
                        const userNotificationsRef = ref(db, `notifications/${uid}`);
                        const newNotificationRef = push(userNotificationsRef);
                        const notification: Notification = {
                          id: newNotificationRef.key!,
                          type: 'license_expiry',
                          title: title,
                          message: message,
                          documentId: cert.id,
                          createdAt: new Date().toISOString(),
                          read: false,
                        };
                        notificationPromises.push(set(newNotificationRef, notification));
                    }
                }
            }
        }
        await Promise.all(notificationPromises);
    } catch (error) {
        console.error("Error sending expiry notifications", error);
    } finally {
        isNotificationCheckRunning = false;
    }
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
        'Draft',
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
    
    const incomeCategories = ["Sales", "Scrap Sale", "Other"].map(toVariable);
    const expenseCategories = ["Wages", "Freight", "Electricity", "Maintenance", "Other"].map(toVariable);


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
        incomeCategories: incomeCategories,
        expenseCategories: expenseCategories,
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
                const hasDraft = config.orderItemStatusOptions.some((o: ProductVariable) => o.value === 'Draft');
                if (!hasDraft) {
                    config.orderItemStatusOptions.unshift({ id: 'draft', value: 'Draft'});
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

            if (!config.incomeCategories) {
                config.incomeCategories = createDefaultConfig().incomeCategories;
                needsUpdate = true;
            }
            if (!config.expenseCategories) {
                config.expenseCategories = createDefaultConfig().expenseCategories;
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

// --- Data Reset & Migration ---
export async function resetAllData(): Promise<void> {
    const dbNodesToDelete: Record<string, null> = {
        '/orders': null,
    };

    try {
        // Clear specified database nodes, leaving productConfiguration intact
        await update(ref(db), dbNodesToDelete);
        
    } catch (error) {
        console.error("Firebase data reset failed:", error);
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




// --- Certificates ---

export async function getCertificates(): Promise<Certificate[]> {
    try {
        const snapshot = await get(certificatesRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            return Object.entries(data).map(([id, value]) => ({ ...(value as Certificate), id }));
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch certificates", error);
        return [];
    }
}

export async function uploadCertificate(file: File, title: string, expiresAt?: string): Promise<Certificate> {
    const newCertRef = push(certificatesRef);
    const newId = newCertRef.key!;
    
    const fileExtension = file.name.split('.').pop() || '';
    const fileName = `${title.replace(/ /g, '_')}_${newId}.${fileExtension}`;
    const filePath = `certificates/${fileName}`;
    const fileStorageRef = storageRef(storage, filePath);

    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    
    const newCert: Certificate = {
        id: newId,
        title,
        url: downloadUrl,
        fileName,
        uploadedAt: new Date().toISOString(),
        ...(expiresAt && { expiresAt }),
    };

    await set(newCertRef, newCert);
    
    // After successful upload, check if a notification needs to be sent
    if (newCert.expiresAt) {
        const expiryDate = new Date(newCert.expiresAt);
        const daysUntilExpiry = differenceInDays(expiryDate, startOfToday());
        if (daysUntilExpiry <= 30) {
            try {
                // This function is now safe to call here, as it contains its own singleton check.
                await sendExpiryNotifications(); 
            } catch (e) {
                console.error("Failed to send notification for new certificate", e);
            }
        }
    }
    
    return newCert;
}

export async function updateCertificate(originalCert: Certificate, newTitle: string, newExpiresAt?: Date, newFile?: File): Promise<void> {
    const certRef = ref(db, `certificates/${originalCert.id}`);
    
    const updates: Partial<Certificate> = {
        title: newTitle,
        expiresAt: newExpiresAt ? newExpiresAt.toISOString() : undefined,
        updatedAt: new Date().toISOString(),
    };
    
    if(newFile) {
        // Optional: delete old file if it exists
        if (originalCert.slipUrl) {
            try {
                 const oldFileRef = storageRef(storage, `certificates/${originalCert.fileName}`);
                 await deleteObject(oldFileRef);
            } catch (e) {
                console.warn(`Could not delete old certificate file: ${originalCert.fileName}`, e);
            }
        }

        const newFileExtension = newFile.name.split('.').pop() || '';
        const newFileName = `${newTitle.replace(/ /g, '_')}_${originalCert.id}.${newFileExtension}`;
        const newFilePath = `certificates/${newFileName}`;
        const newFileStorageRef = storageRef(storage, newFilePath);
        
        await uploadBytes(newFileStorageRef, newFile);
        const newDownloadUrl = await getDownloadURL(newFileStorageRef);

        updates.url = newDownloadUrl;
        updates.fileName = newFileName;
    }

    return update(certRef, updates);
}

export async function deleteCertificate(cert: Certificate): Promise<void> {
    const certDbRef = ref(db, `certificates/${cert.id}`);
    const certStorageRef = storageRef(storage, `certificates/${cert.fileName}`);
    
    try {
        await deleteObject(certStorageRef);
    } catch(e: any) {
        if(e.code !== 'storage/object-not-found') {
            console.error("Failed to delete certificate from storage:", e);
            throw e;
        }
    }
    
    await remove(certDbRef);
}

    



