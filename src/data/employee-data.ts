

import { db, storage } from "@/lib/firebase";
import { Employee, IdProofDocument } from "@/lib/types";
import { get, ref, remove, set, push, update } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";


const employeesRef = ref(db, 'employees');

export async function getEmployees(): Promise<Employee[]> {
    try {
        const snapshot = await get(employeesRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const employees = Object.entries(data).map(([id, employeeData]: [string, any]) => ({
                id,
                ...employeeData
            }));
            return employees.sort((a,b) => a.firstName.localeCompare(b.firstName));
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch employees", error);
        throw error;
    }
}

export async function getEmployee(id: string): Promise<Employee | null> {
    try {
        const employeeRef = ref(db, `employees/${id}`);
        const snapshot = await get(employeeRef);
        if (snapshot.exists()) {
            return { id, ...snapshot.val() };
        }
        return null;
    } catch (error) {
         console.error(`Firebase: Could not fetch employee ${id}`, error);
        throw error;
    }
}

export async function addEmployee(employee: Omit<Employee, 'id' | 'createdAt' | 'updatedAt'>): Promise<Employee> {
    const newEmployeeRef = push(employeesRef);
    const newId = newEmployeeRef.key;
    if (!newId) throw new Error("Failed to generate a new employee ID.");

    const now = new Date().toISOString();
    const newEmployeeData = {
        ...employee,
        id: newId, // Store id inside the object as well
        createdAt: now,
        updatedAt: now,
    };
    
    await set(newEmployeeRef, newEmployeeData);
    
    // Return the full employee object including the generated ID
    const savedEmployee: Employee = {
        ...employee,
        id: newId,
        createdAt: now,
        updatedAt: now,
    };

    return savedEmployee;
}


export async function updateEmployee(id: string, updates: Partial<Omit<Employee, 'id' | 'createdAt'>>): Promise<void> {
    const employeeRef = ref(db, `employees/${id}`);
    const updatesWithTimestamp = {
        ...updates,
        updatedAt: new Date().toISOString(),
    };
    return update(employeeRef, updatesWithTimestamp);
}


export async function deleteEmployee(id: string): Promise<void> {
    const employeeRef = ref(db, `employees/${id}`);
    const employeeSnapshot = await get(employeeRef);
    if (!employeeSnapshot.exists()) return;
    
    const employeeData: Employee = employeeSnapshot.val();
    
    const deletePromises: Promise<any>[] = [];

    // Delete profile picture
    if (employeeData.photoURL) {
        try {
            const photoStorageRef = storageRef(storage, employeeData.photoURL);
            deletePromises.push(deleteObject(photoStorageRef));
        } catch (e) {
             console.warn("Could not find photo to delete, continuing.", e)
        }
    }
    
    // Delete ID proofs
    if (employeeData.idProofs && employeeData.idProofs.length > 0) {
        employeeData.idProofs.forEach(proof => {
            deletePromises.push(deleteEmployeeIdProof(id, proof));
        });
    }

    // Delete database record
    deletePromises.push(remove(employeeRef));
    
    await Promise.all(deletePromises);
}


export async function uploadEmployeeFile(employeeId: string, file: File, fileType: 'profile' | 'idProof', proofId?: string): Promise<{downloadUrl: string, fileName: string}> {
    let filePath;
    if (fileType === 'profile') {
        filePath = `employees/${employeeId}/profile/${file.name}`;
    } else {
        if (!proofId) throw new Error("Proof ID is required for ID proof uploads.");
        filePath = `employees/${employeeId}/idProofs/${proofId}/${file.name}`;
    }

    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { downloadUrl, fileName: file.name };
}


export async function deleteEmployeeIdProof(employeeId: string, proof: IdProofDocument): Promise<void> {
    const filePath = `employees/${employeeId}/idProofs/${proof.id}/${proof.fileName}`;
    const fileStorageRef = storageRef(storage, filePath);
    try {
        await deleteObject(fileStorageRef);
    } catch (error: any) {
        // If file doesn't exist in storage, we can still proceed to remove the DB record.
        if (error.code !== 'storage/object-not-found') {
            console.error("Failed to delete proof from Storage:", error);
            throw error;
        }
    }
}

export async function deleteEmployeeProfilePicture(employee: Employee): Promise<void> {
    if (!employee.photoURL) return;
    const photoRef = storageRef(storage, employee.photoURL);
    try {
        await deleteObject(photoRef);
    } catch (error: any) {
        if (error.code !== 'storage/object-not-found') {
             console.error("Failed to delete profile picture:", error);
            throw error;
        }
    }
}

export async function getNextEmployeeNumber(): Promise<string> {
    const snapshot = await get(employeesRef);
    if (!snapshot.exists()) {
        return "JU-EMP-0001";
    }
    const data = snapshot.val();
    const employeeNumbers = Object.values(data).map((emp: any) => emp.employeeNumber)
                                     .filter((num: string) => num && num.startsWith('JU-EMP-'))
                                     .map((num: string) => parseInt(num.split('-')[2], 10));

    if (employeeNumbers.length === 0) {
        return "JU-EMP-0001";
    }
    
    const maxNum = Math.max(...employeeNumbers);
    return `JU-EMP-${String(maxNum + 1).padStart(4, '0')}`;
}

export async function uploadIdCard(employeeId: string, dataUri: string): Promise<{ downloadUrl: string }> {
    const filePath = `employees/${employeeId}/id-card/id_card.png`;
    const fileStorageRef = storageRef(storage, filePath);

    // Convert data URI to blob
    const response = await fetch(dataUri);
    const blob = await response.blob();

    await uploadBytes(fileStorageRef, blob);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { downloadUrl };
}
