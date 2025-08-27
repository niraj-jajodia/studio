
import { db } from "@/lib/firebase";
import { DispatchPlan, Vehicle } from "@/lib/types";
import { get, ref, push, set, remove, serverTimestamp } from "firebase/database";
import { format } from "date-fns";
import { addOrUpdateVehicle } from "./vehicle-data";

const getDispatchPlanRefForDate = (date: string) => ref(db, `dispatchPlans/${date}`);

export async function addDispatchPlan(date: Date, planData: Omit<DispatchPlan, 'id' | 'createdAt' | 'dispatchDate'>): Promise<DispatchPlan> {
    const dateString = format(date, "yyyy-MM-dd");
    const dispatchPlanRef = getDispatchPlanRefForDate(dateString);
    const newPlanRef = push(dispatchPlanRef);
    const newId = newPlanRef.key;
    if (!newId) throw new Error("Failed to generate a new dispatch plan ID.");

    // Create a vehicle object from the plan data
    const vehicleData: Omit<Vehicle, 'createdAt' | 'updatedAt'> = {
        vehicleNumber: planData.vehicleNumber,
        vehicleType: planData.vehicleType,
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
    };

    await set(newPlanRef, newPlan);
    return newPlan;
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

export async function deleteDispatchPlan(date: string, planId: string): Promise<void> {
    const dispatchPlanRef = ref(db, `dispatchPlans/${date}/${planId}`);
    return remove(dispatchPlanRef);
}
