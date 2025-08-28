
import { db, storage } from "@/lib/firebase";
import { ContractVendor, FirewoodSupply, LoadingUnloadingJob, WaterCanSupply } from "@/lib/types";
import { get, ref, remove, set, push, update } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";

const vendorsRef = ref(db, 'contractVendors');
const vendorPaymentsRef = ref(db, 'vendorPayments');
const firewoodPaymentsRef = ref(db, 'vendorPayments/firewood');
const waterCanPaymentsRef = ref(db, 'vendorPayments/waterCan');
const loadingUnloadingPaymentsRef = ref(db, 'vendorPayments/loadingUnloading');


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

export async function uploadFirewoodSlip(supplyId: string, file: File): Promise<{ url: string; fileName: string }> {
    const filePath = `vendorPayments/firewood/${supplyId}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { url: downloadUrl, fileName: file.name };
}

export async function addFirewoodSupply(supply: Omit<FirewoodSupply, 'id' | 'createdAt' | 'pendingPayment' | 'paymentStatus' | 'slipUrl' | 'slipFileName'> & { slipFile: File }): Promise<FirewoodSupply> {
    const newSupplyRef = push(firewoodPaymentsRef);
    const newId = newSupplyRef.key;
    if (!newId) throw new Error("Failed to generate a new supply ID.");
    
    const pendingPayment = supply.totalCost - (supply.advancePaid || 0);
    const uploadResult = await uploadFirewoodSlip(newId, supply.slipFile);

    const newSupplyData: FirewoodSupply = {
        ...supply,
        id: newId,
        pendingPayment,
        paymentStatus: pendingPayment <= 0 ? 'Paid' : 'Pending',
        createdAt: new Date().toISOString(),
        slipUrl: uploadResult.url,
        slipFileName: uploadResult.fileName,
    };
    
    await set(newSupplyRef, newSupplyData);
    return newSupplyData;
}

export async function updateFirewoodSupply(id: string, supply: Omit<FirewoodSupply, 'id' | 'createdAt' | 'pendingPayment' | 'paymentStatus' | 'slipUrl' | 'slipFileName'>): Promise<void> {
    const supplyRef = ref(db, `vendorPayments/firewood/${id}`);
    const pendingPayment = supply.totalCost - (supply.advancePaid || 0);
    
    const updates = {
        ...supply,
        pendingPayment,
        paymentStatus: pendingPayment <= 0 ? 'Paid' : 'Pending',
    };

    return update(supplyRef, updates);
}

export async function getFirewoodSupplies(): Promise<FirewoodSupply[]> {
    try {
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

export async function deleteFirewoodSupply(supplyId: string): Promise<void> {
    const supplyRef = ref(db, `vendorPayments/firewood/${supplyId}`);
    return remove(supplyRef);
}


export async function updateFirewoodPaymentStatus(supplyId: string, status: 'Approved' | 'Paid'): Promise<void> {
    const supplyRef = ref(db, `vendorPayments/firewood/${supplyId}`);
    const updates: Partial<FirewoodSupply> = { paymentStatus: status };
    if (status === 'Paid') {
        updates.pendingPayment = 0;
    }
    return update(supplyRef, updates);
}

export async function batchUpdateFirewoodPaymentStatus(supplyIds: string[], status: 'Paid'): Promise<void> {
    const updates: Record<string, any> = {};
    supplyIds.forEach(id => {
        updates[`vendorPayments/firewood/${id}/paymentStatus`] = status;
        updates[`vendorPayments/firewood/${id}/pendingPayment`] = 0;
    });
    return update(ref(db), updates);
}

// --- Water Can Payments ---

export async function uploadWaterCanSlip(supplyId: string, file: File): Promise<{ url: string; fileName: string }> {
    const filePath = `vendorPayments/waterCan/${supplyId}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { url: downloadUrl, fileName: file.name };
}

export async function addWaterCanSupply(supply: Omit<WaterCanSupply, 'id' | 'createdAt' | 'pendingPayment' | 'paymentStatus' | 'slipUrl' | 'slipFileName'> & { slipFile: File }): Promise<WaterCanSupply> {
    const newSupplyRef = push(waterCanPaymentsRef);
    const newId = newSupplyRef.key;
    if (!newId) throw new Error("Failed to generate a new supply ID.");
    
    const pendingPayment = supply.totalCost - (supply.advancePaid || 0);
    const uploadResult = await uploadWaterCanSlip(newId, supply.slipFile);

    const newSupplyData: WaterCanSupply = {
        ...supply,
        id: newId,
        pendingPayment,
        paymentStatus: pendingPayment <= 0 ? 'Paid' : 'Pending',
        createdAt: new Date().toISOString(),
        slipUrl: uploadResult.url,
        slipFileName: uploadResult.fileName,
    };
    
    await set(newSupplyRef, newSupplyData);
    return newSupplyData;
}

export async function updateWaterCanSupply(id: string, supply: Omit<WaterCanSupply, 'id' | 'createdAt' | 'pendingPayment' | 'paymentStatus' | 'slipUrl' | 'slipFileName'>): Promise<void> {
    const supplyRef = ref(db, `vendorPayments/waterCan/${id}`);
    const pendingPayment = supply.totalCost - (supply.advancePaid || 0);
    
    const updates = {
        ...supply,
        pendingPayment,
        paymentStatus: pendingPayment <= 0 ? 'Paid' : 'Pending',
    };

    return update(supplyRef, updates);
}

export async function getWaterCanSupplies(): Promise<WaterCanSupply[]> {
    try {
        const snapshot = await get(waterCanPaymentsRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const supplies = Object.values(data) as WaterCanSupply[];
            return supplies.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        }
        return [];
    } catch (error) {
         console.error("Firebase: Could not fetch water can supplies", error);
        throw error;
    }
}

export async function deleteWaterCanSupply(supplyId: string): Promise<void> {
    const supplyRef = ref(db, `vendorPayments/waterCan/${supplyId}`);
    return remove(supplyRef);
}

export async function updateWaterCanPaymentStatus(supplyId: string, status: 'Approved' | 'Paid'): Promise<void> {
    const supplyRef = ref(db, `vendorPayments/waterCan/${supplyId}`);
    const updates: Partial<WaterCanSupply> = { paymentStatus: status };
    if (status === 'Paid') {
        updates.pendingPayment = 0;
    }
    return update(supplyRef, updates);
}

export async function batchUpdateWaterCanPaymentStatus(supplyIds: string[], status: 'Paid'): Promise<void> {
    const updates: Record<string, any> = {};
    supplyIds.forEach(id => {
        updates[`vendorPayments/waterCan/${id}/paymentStatus`] = status;
        updates[`vendorPayments/waterCan/${id}/pendingPayment`] = 0;
    });
    return update(ref(db), updates);
}

// --- Loading/Unloading Payments ---

export async function uploadLoadingUnloadingSlip(jobId: string, file: File): Promise<{ url: string; fileName: string }> {
    const filePath = `vendorPayments/loadingUnloading/${jobId}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { url: downloadUrl, fileName: file.name };
}

export async function addLoadingUnloadingJob(job: Omit<LoadingUnloadingJob, 'id' | 'createdAt' | 'pendingPayment' | 'paymentStatus' | 'slipUrl' | 'slipFileName'> & { slipFile: File }): Promise<LoadingUnloadingJob> {
    const newJobRef = push(loadingUnloadingPaymentsRef);
    const newId = newJobRef.key;
    if (!newId) throw new Error("Failed to generate a new job ID.");

    const pendingPayment = job.totalCost - (job.advancePaid || 0);
    const uploadResult = await uploadLoadingUnloadingSlip(newId, job.slipFile);

    const newJobData: LoadingUnloadingJob = {
        ...job,
        id: newId,
        pendingPayment,
        paymentStatus: pendingPayment <= 0 ? 'Paid' : 'Pending',
        createdAt: new Date().toISOString(),
        slipUrl: uploadResult.url,
        slipFileName: uploadResult.fileName,
    };

    await set(newJobRef, newJobData);
    return newJobData;
}

export async function updateLoadingUnloadingJob(id: string, job: Omit<LoadingUnloadingJob, 'id' | 'createdAt' | 'pendingPayment' | 'paymentStatus' | 'slipUrl' | 'slipFileName'>): Promise<void> {
    const jobRef = ref(db, `vendorPayments/loadingUnloading/${id}`);
    const pendingPayment = job.totalCost - (job.advancePaid || 0);
    
    const updates = {
        ...job,
        pendingPayment,
        paymentStatus: pendingPayment <= 0 ? 'Paid' : 'Pending',
    };
    
    return update(jobRef, updates);
}

export async function getLoadingUnloadingJobs(): Promise<LoadingUnloadingJob[]> {
    try {
        const snapshot = await get(loadingUnloadingPaymentsRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const jobs = Object.values(data) as LoadingUnloadingJob[];
            return jobs.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch loading/unloading jobs", error);
        throw error;
    }
}

export async function deleteLoadingUnloadingJob(jobId: string): Promise<void> {
    const jobRef = ref(db, `vendorPayments/loadingUnloading/${jobId}`);
    return remove(jobRef);
}

export async function updateLoadingUnloadingPaymentStatus(jobId: string, status: 'Approved' | 'Paid'): Promise<void> {
    const jobRef = ref(db, `vendorPayments/loadingUnloading/${jobId}`);
    const updates: Partial<LoadingUnloadingJob> = { paymentStatus: status };
    if (status === 'Paid') {
        updates.pendingPayment = 0;
    }
    return update(jobRef, updates);
}

export async function batchUpdateLoadingUnloadingPaymentStatus(jobIds: string[], status: 'Paid'): Promise<void> {
    const updates: Record<string, any> = {};
    jobIds.forEach(id => {
        updates[`vendorPayments/loadingUnloading/${id}/paymentStatus`] = status;
        updates[`vendorPayments/loadingUnloading/${id}/pendingPayment`] = 0;
    });
    return update(ref(db), updates);
}
