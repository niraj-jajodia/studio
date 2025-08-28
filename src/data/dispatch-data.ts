

import { db, storage } from "@/lib/firebase";
import { DispatchPlan, Vehicle, Attachment, Order, PendingPayment } from "@/lib/types";
import { get, ref, push, set, remove, update, serverTimestamp } from "firebase/database";
import { format } from "date-fns";
import { addOrUpdateVehicle, addPendingPaymentToVehicle } from "./vehicle-data";
import { uploadBytes, ref as storageRef, getDownloadURL } from "firebase/storage";
import { getOrderByIdFirebase, updateOrderFirebase } from "./firebase-data";


const getDispatchPlanRefForDate = (date: string) => ref(db, `dispatchPlans/${date}`);

export async function addDispatchPlan(date: Date, planData: Omit<DispatchPlan, 'id' | 'createdAt' | 'dispatchDate' | 'status'>): Promise<DispatchPlan> {
    const dateString = format(date, "yyyy-MM-dd");
    const dispatchPlanRef = getDispatchPlanRefForDate(dateString);
    const newPlanRef = push(dispatchPlanRef);
    const newId = newPlanRef.key;
    if (!newId) throw new Error("Failed to generate a new dispatch plan ID.");

    // Create a vehicle object from the plan data
    const vehicleData: Omit<Vehicle, 'createdAt' | 'updatedAt'> = {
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

export async function updateDispatchPlan(date: string, planId: string, planData: Omit<DispatchPlan, 'id' | 'createdAt' | 'dispatchDate'>): Promise<void> {
    const planRef = ref(db, `dispatchPlans/${date}/${planId}`);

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

    const updates = { ...planData, updatedAt: new Date().toISOString() };
    if (updates.permittedWeight === undefined) {
        delete updates.permittedWeight;
    }

    return update(planRef, updates);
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
    const planRef = ref(db, `dispatchPlans/${date}/${planId}`);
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
    const dispatchPlanRef = ref(db, `dispatchPlans/${date}/${planId}`);
    return remove(dispatchPlanRef);
}


export async function uploadDispatchFile(plan: DispatchPlan, file: File, fileType: 'loadingSlip' | 'invoice'): Promise<Attachment> {
    const filePath = `dispatch/${plan.dispatchDate}/${plan.id}/${fileType}s/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { url: downloadUrl, name: file.name };
}

export async function updateDispatchPlanAttachments(plan: DispatchPlan, updates: Partial<Pick<DispatchPlan, 'invoiceNumbers' | 'loadingSlips' | 'invoices' | 'totalFare' | 'advancePaid'>>): Promise<void> {
    const safeDate = format(new Date(plan.dispatchDate), 'yyyy-MM-dd');
    const planRef = ref(db, `dispatchPlans/${safeDate}/${plan.id}`);
    
    const dbUpdates: Partial<DispatchPlan> = { ...updates };
    
    dbUpdates.status = 'Dispatched';

    // First, update the dispatch plan itself
    await update(planRef, dbUpdates);
    
    // Check for and add pending payments
    const pendingAmount = (updates.totalFare || 0) - (updates.advancePaid || 0);
    if (pendingAmount > 0) {
        await addPendingPaymentToVehicle(plan.vehicleNumber, plan.id, pendingAmount);
    }

    // Then, update the status of all items in the plan and their parent orders
    const orderUpdatePromises: Promise<void>[] = [];
    const ordersToRecheck: Record<string, Order> = {};

    for (const dispatchItem of plan.items) {
        const orderId = dispatchItem.orderId;
        
        let order = ordersToRecheck[orderId];
        if (!order) {
            const fetchedOrder = await getOrderByIdFirebase(orderId);
            if (!fetchedOrder) continue;
            order = fetchedOrder;
            ordersToRecheck[orderId] = order;
        }
        
        const itemIndex = order.items.findIndex(i => i.id === dispatchItem.item.id);
        if (itemIndex > -1) {
            order.items[itemIndex].orderItemStatus = 'Dispatched';
        }
    }

    // Now, check the status of each affected order and update if necessary
    for (const orderId in ordersToRecheck) {
        const order = ordersToRecheck[orderId];
        const allItemsTerminal = order.items.every(
            item => item.orderItemStatus === 'Dispatched' || item.orderItemStatus === 'Cancelled'
        );

        const orderUpdates: Partial<Order> = { items: order.items };
        if (allItemsTerminal) {
            orderUpdates.status = 'dispatched';
        }

        orderUpdatePromises.push(updateOrderFirebase(orderId, orderUpdates));
    }

    await Promise.all(orderUpdatePromises);
}
