

import { db } from "@/lib/firebase";
import { Vehicle, PendingPayment, VehiclePaymentRequest, BankDetails } from "@/lib/types";
import { get, ref, set, update, push } from "firebase/database";
import { format } from "date-fns";

const vehiclesRef = ref(db, 'vehicles');
const vehiclePaymentRequestRef = ref(db, 'vehiclePaymentRequests');

export async function getVehicles(): Promise<Vehicle[]> {
    try {
        const snapshot = await get(vehiclesRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            // The key is the vehicleNumber, so we add it to the object
            return Object.entries(data).map(([vehicleNumber, vehicleData]: [string, any]) => ({
                ...vehicleData,
                vehicleNumber,
            }));
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch vehicles", error);
        throw error;
    }
}

export async function addOrUpdateVehicle(vehicleNumber: string, vehicleData: Omit<Vehicle, 'createdAt' | 'updatedAt' | 'vehicleNumber'>): Promise<string> {
    const safeVehicleNumber = vehicleNumber.replace(/[.#$[\]/]/g, "_");
    const vehicleRef = ref(db, `vehicles/${safeVehicleNumber}`);
    
    // Create a mutable copy to work with and ensure optional fields are null, not undefined
    const dataToSave = { ...vehicleData };
    
    if (dataToSave.permittedWeight === undefined) {
        delete dataToSave.permittedWeight;
    }
    
    dataToSave.ownerContactNumber = dataToSave.ownerContactNumber || null;

    const bankDetails: Partial<BankDetails> = {};
    bankDetails.accountHolderName = dataToSave.ownerBankDetails?.accountHolderName || null;
    bankDetails.bankName = dataToSave.ownerBankDetails?.bankName || null;
    bankDetails.ifscCode = dataToSave.ownerBankDetails?.ifscCode || null;
    bankDetails.accountNumber = dataToSave.ownerBankDetails?.accountNumber || null;
    dataToSave.ownerBankDetails = bankDetails;


    try {
        const snapshot = await get(vehicleRef);
        const now = new Date().toISOString();
        if (snapshot.exists()) {
            // Vehicle exists, update it
            const updates = { ...dataToSave, updatedAt: now };
            await update(vehicleRef, updates);
        } else {
            // New vehicle, set it
            const newData = { ...dataToSave, createdAt: now, updatedAt: now };
            await set(vehicleRef, newData);
        }
        return safeVehicleNumber;
    } catch (error) {
        console.error(`Firebase: Could not add or update vehicle ${vehicleNumber}`, error);
        throw error;
    }
}

export async function addVehiclePaymentRequest(requestData: Omit<VehiclePaymentRequest, 'id' | 'createdAt'>): Promise<void> {
    const { date, vehicleNumber, totalFare, advancePaid, notes, vehicleType, ownerName, ownerType, ownerContactNumber, ownerBankDetails } = requestData;
    
    // 1. Ensure vehicle exists or create it
     const vehicleData: Omit<Vehicle, 'createdAt' | 'updatedAt' | 'vehicleNumber'> = {
        vehicleNumber, vehicleType, ownerType, ownerName, ownerContactNumber, ownerBankDetails
    };
    const vehicleRecordId = await addOrUpdateVehicle(vehicleNumber, vehicleData);
    
    // 2. Create the payment request entry
    const newRequestRef = push(vehiclePaymentRequestRef);
    const newRequestId = newRequestRef.key;
    if (!newRequestId) throw new Error("Failed to generate new request ID.");

    const newRequest: VehiclePaymentRequest = {
        id: newRequestId,
        date: format(date, 'yyyy-MM-dd'),
        vehicleId: vehicleRecordId,
        vehicleNumber,
        totalFare,
        advancePaid: advancePaid || 0,
        notes: notes || '',
        createdAt: new Date().toISOString()
    };
    
    // 3. Create the pending payment entry
    const pendingAmount = totalFare - (advancePaid || 0);
    if(pendingAmount <= 0) {
        throw new Error("Total fare must be greater than advance paid to create a pending payment.");
    }
    
    const newPendingPaymentRef = push(ref(db, `vehicles/${vehicleRecordId}/pendingPayments`));
    const newPendingPaymentId = newPendingPaymentRef.key;
    if (!newPendingPaymentId) throw new Error("Failed to generate new pending payment ID.");
    
    const paymentData: PendingPayment = {
        id: newPendingPaymentId,
        dispatchDate: format(date, 'yyyy-MM-dd'),
        amount: pendingAmount,
        status: 'Pending'
    };

    // 4. Perform atomic update
    const updates: Record<string, any> = {};
    updates[`vehiclePaymentRequests/${newRequestId}`] = newRequest;
    updates[`vehicles/${vehicleRecordId}/pendingPayments/${newPendingPaymentId}`] = paymentData;

    return update(ref(db), updates);
}

export async function updatePendingPaymentStatus(vehicleNumber: string, dispatchId: string, status: 'Approved' | 'Paid'): Promise<void> {
    const safeVehicleNumber = vehicleNumber.replace(/[.#$[\]/]/g, "_");
    const paymentRef = ref(db, `vehicles/${safeVehicleNumber}/pendingPayments/${dispatchId}`);
    const updates: Partial<PendingPayment> = { status };

    if (status === 'Paid') {
        updates.amount = 0;
    }
    
    try {
        await update(paymentRef, updates);
    } catch (error) {
        console.error(`Firebase: Could not update payment status for vehicle ${vehicleNumber}`, error);
        throw error;
    }
}

export async function batchUpdatePendingPaymentStatus(vehicleNumber: string, dispatchIds: string[], status: 'Paid'): Promise<void> {
    const safeVehicleNumber = vehicleNumber.replace(/[.#$[\]/]/g, "_");
    const updates: Record<string, any> = {};
    dispatchIds.forEach(id => {
        updates[`vehicles/${safeVehicleNumber}/pendingPayments/${id}/status`] = status;
        updates[`vehicles/${safeVehicleNumber}/pendingPayments/${id}/amount`] = 0;
    });
    try {
        await update(ref(db), updates);
    } catch (error) {
         console.error(`Firebase: Could not batch update payment status for vehicle ${vehicleNumber}`, error);
        throw error;
    }
}
