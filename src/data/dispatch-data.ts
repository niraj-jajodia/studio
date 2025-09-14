

import { db, storage } from "@/lib/firebase";
import { DispatchPlan, Vehicle, Attachment, Order, PendingPayment, OrderItem } from "@/lib/types";
import { get, ref, push, set, remove, update, serverTimestamp, increment } from "firebase/database";
import { format } from "date-fns";
import { addOrUpdateVehicle, addPendingPaymentToVehicle } from "./vehicle-data";
import { uploadBytes, ref as storageRef, getDownloadURL } from "firebase/storage";
import { getOrderByIdFirebase, updateOrderFirebase } from "./firebase-data";
import { finalizeFulfilledItemAndMoveToStock, getReadyBoardStock, getStockKeyForRawBoardItem } from "./inventory-data";


const dispatchPlansRef = ref(db, 'dispatchPlans');
const getDispatchPlanRefForDate = (date: string) => ref(db, `dispatchPlans/${date}`);

export async function getDispatchPlanDates(): Promise<Record<string, boolean>> {
    try {
        const snapshot = await get(dispatchPlansRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const datesWithPlans: Record<string, boolean> = {};
            Object.keys(data).forEach(dateStr => {
                 if (data[dateStr] && Object.keys(data[dateStr]).length > 0) {
                    datesWithPlans[dateStr] = true;
                }
            });
            return datesWithPlans;
        }
        return {};
    } catch (error) {
        console.error("Firebase: Could not fetch dispatch plan dates", error);
        return {};
    }
}

export async function addDispatchPlan(date: Date, planData: Omit<DispatchPlan, 'id' | 'createdAt' | 'dispatchDate' | 'status'>): Promise<DispatchPlan> {
    const dateString = format(date, "yyyy-MM-dd");
    const dispatchPlanRef = getDispatchPlanRefForDate(dateString);
    const newPlanRef = push(dispatchPlanRef);
    const newId = newPlanRef.key;
    if (!newId) throw new Error("Failed to generate a new dispatch plan ID.");

    // Create a vehicle object from the plan data
    const vehicleData: Omit<Vehicle, 'createdAt' | 'updatedAt' | 'vehicleNumber'> = {
        vehicleNumber: planData.vehicleNumber,
        vehicleType: planData.vehicleType,
        permittedWeight: planData.permittedWeight,
        ownerType: planData.ownerType,
        ownerName: planData.ownerName,
        ownerContactNumber: planData.ownerContactNumber,
        ownerBankDetails: planData.ownerBankDetails,
    };
    
    // Save or update the vehicle in the separate vehicle database
    await addOrUpdateVehicle(vehicleData.vehicleNumber, vehicleData);

    const newPlan: DispatchPlan = {
        ...planData,
        id: newId,
        dispatchDate: dateString,
        createdAt: new Date().toISOString(),
        status: 'Planned for Dispatch',
    };
    
    // Firebase doesn't allow `undefined` values.
    if (newPlan.permittedWeight === undefined) {
        delete newPlan.permittedWeight;
    }


    await set(newPlanRef, newPlan);
    return newPlan;
}

export async function updateDispatchPlan(originalDate: string, planId: string, planData: Omit<DispatchPlan, 'id' | 'createdAt'>): Promise<void> {
    const newDateString = format(new Date(planData.dispatchDate), "yyyy-MM-dd");
    const originalDateString = format(new Date(originalDate), "yyyy-MM-dd");

    const vehicleData: Omit<Vehicle, 'createdAt' | 'updatedAt'> = {
        vehicleNumber: planData.vehicleNumber,
        vehicleType: planData.vehicleType,
        permittedWeight: planData.permittedWeight,
        ownerType: planData.ownerType,
        ownerName: planData.ownerName,
        ownerContactNumber: planData.ownerContactNumber,
        ownerBankDetails: planData.ownerBankDetails,
    };
    await addOrUpdateVehicle(vehicleData.vehicleNumber, vehicleData);

    const updates = { 
        ...planData,
        dispatchDate: newDateString, // Ensure date is a string
        updatedAt: new Date().toISOString() 
    };
    
    if (updates.permittedWeight === undefined) {
        delete updates.permittedWeight;
    }

    if (originalDateString !== newDateString) {
        // If the date has changed, we need to move the record.
        const oldPlanRef = ref(db, `dispatchPlans/${originalDateString}/${planId}`);
        const newPlanRef = ref(db, `dispatchPlans/${newDateString}/${planId}`);
        
        // Use a multi-location update to perform an atomic move.
        const multiLocationUpdates: Record<string, any> = {};
        multiLocationUpdates[oldPlanRef.toString().substring(oldPlanRef.root.toString().length)] = null; // Delete old
        multiLocationUpdates[newPlanRef.toString().substring(newPlanRef.root.toString().length)] = updates; // Create new
        
        return update(ref(db), multiLocationUpdates);

    } else {
        // If the date is the same, just update the existing record.
        const planRef = ref(db, `dispatchPlans/${originalDateString}/${planId}`);
        return update(planRef, updates);
    }
}


export async function getDispatchPlansForDate(date: string): Promise<DispatchPlan[]> {
    const dispatchPlanRef = getDispatchPlanRefForDate(date);
    try {
        const snapshot = await get(dispatchPlanRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const plans = Object.values(data) as DispatchPlan[];
            return plans.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        }
        return [];
    } catch (error) {
        console.error(`Firebase read failed for dispatch plans on ${date}:`, error);
        return [];
    }
}

export async function getDispatchPlanById(date: string, planId: string): Promise<DispatchPlan | null> {
    const formattedDate = format(new Date(date), 'yyyy-MM-dd');
    const planRef = ref(db, `dispatchPlans/${formattedDate}/${planId}`);
    try {
        const snapshot = await get(planRef);
        if(snapshot.exists()){
            return snapshot.val() as DispatchPlan;
        }
        return null;
    } catch (error) {
        console.error(`Firebase read failed for dispatch plan ${planId}:`, error);
        return null;
    }
}

export async function deleteDispatchPlan(date: string, planId: string): Promise<void> {
    const formattedDate = format(new Date(date), 'yyyy-MM-dd');
    const dispatchPlanRef = ref(db, `dispatchPlans/${formattedDate}/${planId}`);
    return remove(dispatchPlanRef);
}


export async function uploadDispatchFile(plan: DispatchPlan, file: File, fileType: 'loadingSlip' | 'invoice'): Promise<Attachment> {
    const formattedDate = format(new Date(plan.dispatchDate), 'yyyy-MM-dd');
    const filePath = `dispatch/${formattedDate}/${plan.id}/${fileType}s/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { url: downloadUrl, name: file.name };
}

export async function updateDispatchPlanAttachments(plan: DispatchPlan, updates: Partial<Pick<DispatchPlan, 'invoiceNumbers' | 'loadingSlips' | 'invoices' | 'totalFare' | 'advancePaid'>>): Promise<void> {
    const safeDate = format(new Date(plan.dispatchDate), 'yyyy-MM-dd');
    const rootRef = ref(db);
    const combinedUpdates: Record<string, any> = {};

    // 1. Update the dispatch plan itself
    const planUpdateData: Partial<DispatchPlan> = { 
        ...updates, 
        status: 'Dispatched',
        updatedAt: new Date().toISOString()
    };
    combinedUpdates[`dispatchPlans/${safeDate}/${plan.id}`] = { ...plan, ...planUpdateData };

    // 2. Add pending payments to vehicle if necessary
    const pendingAmount = (updates.totalFare || 0) - (updates.advancePaid || 0);
    if (pendingAmount > 0) {
        const safeVehicleNumber = plan.vehicleNumber.replace(/[.#$[\]/]/g, "_");
        const paymentData: PendingPayment = {
            id: plan.id,
            dispatchDate: safeDate,
            amount: pendingAmount,
            status: 'Pending'
        };
        combinedUpdates[`vehicles/${safeVehicleNumber}/pendingPayments/${plan.id}`] = paymentData;
    }
    
    // Fetch all ready stock once to avoid multiple reads in the loop
    const readyBoardStock = await getReadyBoardStock();

    // 3. Update all order items and their parent orders
    const dispatchedItemIds = new Set(plan.items.map(i => i.item.id));
    const orderToItemMap = plan.items.reduce((acc, dispatchItem) => {
        if (!acc[dispatchItem.orderId]) acc[dispatchItem.orderId] = [];
        acc[dispatchItem.orderId].push(dispatchItem.item);
        return acc;
    }, {} as Record<string, OrderItem[]>);

    for (const orderId in orderToItemMap) {
        const order = await getOrderByIdFirebase(orderId);
        if (!order) {
            console.warn(`Order ${orderId} not found, skipping status update for its items.`);
            continue;
        }

        const dispatchedItemsFromThisOrder = orderToItemMap[orderId];
        
        for (const item of dispatchedItemsFromThisOrder) {
            const rawBoardKey = getStockKeyForRawBoardItem(item);
            
             // For both plain and laminated boards, move from 'ready' to 'dispatched'
            combinedUpdates[`inventory/rawBoardStock/${rawBoardKey}/totalReady`] = increment(-item.quantity);
            combinedUpdates[`inventory/rawBoardStock/${rawBoardKey}/totalDispatched`] = increment(item.quantity);

            // Find and update/delete the ready board stock item
            const readyStockItem = readyBoardStock.find(stock => stock.orderItemId === item.id && stock.orderId === orderId);

            if (readyStockItem) {
                if (readyStockItem.readyQuantity <= item.quantity) {
                    // Dispatched quantity meets or exceeds ready quantity, delete the record
                    combinedUpdates[`inventory/readyBoardStock/${readyStockItem.id}`] = null;
                } else {
                    // Decrement the ready quantity
                    combinedUpdates[`inventory/readyBoardStock/${readyStockItem.id}/readyQuantity`] = increment(-item.quantity);
                }
            } else if (item.fulfilledFromStockId) {
                 // Item was fulfilled from a generic stock item
                 const sourceStockItem = readyBoardStock.find(stock => stock.id === item.fulfilledFromStockId);
                 if (sourceStockItem) {
                    if(sourceStockItem.readyQuantity <= item.quantity) {
                         combinedUpdates[`inventory/readyBoardStock/${sourceStockItem.id}`] = null;
                    } else {
                         combinedUpdates[`inventory/readyBoardStock/${sourceStockItem.id}/readyQuantity`] = increment(-item.quantity);
                    }
                 }
            }
            
            // If it was fulfilled from stock, we now finalize that transaction.
            if (item.isFulfilledFromStock) {
                const finalizationUpdates = await finalizeFulfilledItemAndMoveToStock(orderId, item.id!, true);
                Object.assign(combinedUpdates, finalizationUpdates);
            }
        }

        const updatedItems = order.items.map(item => {
            if (dispatchedItemIds.has(item.id)) {
                return { ...item, orderItemStatus: 'Dispatched' };
            }
            return item;
        });
        
        const allItemsTerminal = updatedItems.every(
            item => item.orderItemStatus === 'Dispatched' || item.orderItemStatus === 'Cancelled'
        );

        const orderStatusUpdate = allItemsTerminal ? 'dispatched' : order.status;

        updatedItems.forEach((item, index) => {
            combinedUpdates[`orders/${orderId}/items/${index}`] = item;
        });
        combinedUpdates[`orders/${orderId}/status`] = orderStatusUpdate;
    }

    // 4. Perform the single atomic update
    await update(rootRef, combinedUpdates);
}
