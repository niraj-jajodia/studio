
import { db } from "@/lib/firebase";
import { ContractVendor, FirewoodSupply } from "@/lib/types";
import { get, ref, remove, set, push, update } from "firebase/database";

const vendorsRef = ref(db, 'contractVendors');
const vendorPaymentsRef = ref(db, 'vendorPayments');


export async function getContractVendors(): Promise<ContractVendor[]> {
    try {
        const snapshot = await get(vendorsRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const vendors = Object.entries(data).map(([id, vendorData]: [string, any]) => ({
                id,
                ...vendorData
            }));
            return vendors.sort((a,b) => a.name.localeCompare(b.name));
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch contract vendors", error);
        throw error;
    }
}

export async function getContractVendor(id: string): Promise<ContractVendor | null> {
    try {
        const vendorRef = ref(db, `contractVendors/${id}`);
        const snapshot = await get(vendorRef);
        if (snapshot.exists()) {
            return { id, ...snapshot.val() };
        }
        return null;
    } catch (error) {
        console.error(`Firebase: Could not fetch contract vendor ${id}`, error);
        throw error;
    }
}

export async function addContractVendor(vendor: Omit<ContractVendor, 'id' | 'createdAt' | 'updatedAt'>): Promise<ContractVendor> {
    const newVendorRef = push(vendorsRef);
    const newId = newVendorRef.key;
    if (!newId) throw new Error("Failed to generate a new vendor ID.");

    const now = new Date().toISOString();
    const newVendorData: Omit<ContractVendor, 'id'> = {
        ...vendor,
        createdAt: now,
        updatedAt: now,
    };
    await set(newVendorRef, newVendorData);
    
    return { ...vendor, id: newId, createdAt: now, updatedAt: now };
}

export async function updateContractVendor(id: string, updates: Partial<Omit<ContractVendor, 'id' | 'createdAt'>>): Promise<void> {
    const vendorRef = ref(db, `contractVendors/${id}`);
    const updatesWithTimestamp = {
        ...updates,
        updatedAt: new Date().toISOString(),
    };
    return update(vendorRef, updatesWithTimestamp);
}

export async function deleteContractVendor(id: string): Promise<void> {
    const vendorRef = ref(db, `contractVendors/${id}`);
    return remove(vendorRef);
}


// --- Firewood Payments ---

export async function addFirewoodSupply(supply: Omit<FirewoodSupply, 'id' | 'createdAt' | 'pendingPayment' | 'paymentStatus'>): Promise<FirewoodSupply> {
    const firewoodPaymentsRef = ref(db, 'vendorPayments/firewood');
    const newSupplyRef = push(firewoodPaymentsRef);
    const newId = newSupplyRef.key;
    if (!newId) throw new Error("Failed to generate a new supply ID.");
    
    const pendingPayment = supply.totalCost - supply.advancePaid;

    const newSupplyData: FirewoodSupply = {
        ...supply,
        id: newId,
        pendingPayment,
        paymentStatus: pendingPayment <= 0 ? 'Paid' : 'Pending',
        createdAt: new Date().toISOString(),
    };
    
    await set(newSupplyRef, newSupplyData);
    return newSupplyData;
}

export async function getFirewoodSupplies(): Promise<FirewoodSupply[]> {
    try {
        const firewoodPaymentsRef = ref(db, 'vendorPayments/firewood');
        const snapshot = await get(firewoodPaymentsRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const supplies = Object.values(data) as FirewoodSupply[];
            return supplies.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        }
        return [];
    } catch (error) {
         console.error("Firebase: Could not fetch firewood supplies", error);
        throw error;
    }
}
