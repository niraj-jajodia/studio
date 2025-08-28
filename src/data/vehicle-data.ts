
import { db } from "@/lib/firebase";
import { Vehicle, PendingPayment } from "@/lib/types";
import { get, ref, set, update } from "firebase/database";
import { format } from "date-fns";

const vehiclesRef = ref(db, 'vehicles');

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

export async function addOrUpdateVehicle(vehicleNumber: string, vehicleData: Omit<Vehicle, 'createdAt' | 'updatedAt' | 'vehicleNumber'>): Promise<void> {
    // We use the vehicle number as the key, so it's not a push, but a set/update on a specific path.
    const safeVehicleNumber = vehicleNumber.replace(/[.#$[\]/]/g, "_"); // Firebase keys sanitization
    const vehicleRef = ref(db, `vehicles/${safeVehicleNumber}`);
    
    // Create a mutable copy to work with
    const dataToSave = { ...vehicleData };
    // Ensure permittedWeight is not undefined before saving
    if (dataToSave.permittedWeight === undefined) {
        delete dataToSave.permittedWeight;
    }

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
    } catch (error) {
        console.error(`Firebase: Could not add or update vehicle ${vehicleNumber}`, error);
        throw error;
    }
}

export async function addPendingPaymentToVehicle(vehicleNumber: string, dispatchId: string, pendingAmount: number): Promise<void> {
    const safeVehicleNumber = vehicleNumber.replace(/[.#$[\]/]/g, "_");
    const pendingPaymentRef = ref(db, `vehicles/${safeVehicleNumber}/pendingPayments/${dispatchId}`);
    try {
        const paymentData: PendingPayment = {
            id: dispatchId,
            dispatchDate: format(new Date(), 'yyyy-MM-dd'),
            amount: pendingAmount,
            status: 'Pending'
        };
        await set(pendingPaymentRef, paymentData);
    } catch (error) {
        console.error(`Firebase: Could not add pending payment for vehicle ${vehicleNumber}`, error);
        throw error;
    }
}

export async function updatePendingPaymentStatus(vehicleNumber: string, dispatchId: string, status: 'Approved' | 'Paid'): Promise<void> {
    const safeVehicleNumber = vehicleNumber.replace(/[.#$[\]/]/g, "_");
    const paymentRef = ref(db, `vehicles/${safeVehicleNumber}/pendingPayments/${dispatchId}`);
    const updates: Partial<PendingPayment> & { amount?: number } = { status };

    if (status === 'Paid') {
        const snapshot = await get(paymentRef);
        if (snapshot.exists()) {
            const paymentData = snapshot.val() as PendingPayment;
            updates.amount = 0; // Set pending amount to 0
        }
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
