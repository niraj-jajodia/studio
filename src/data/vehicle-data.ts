

import { db } from "@/lib/firebase";
import { Vehicle } from "@/lib/types";
import { get, ref, set, update } from "firebase/database";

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
        await set(pendingPaymentRef, pendingAmount);
    } catch (error) {
        console.error(`Firebase: Could not add pending payment for vehicle ${vehicleNumber}`, error);
        throw error;
    }
}
