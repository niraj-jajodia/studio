

import { db, storage, auth as firebaseAuth } from "@/lib/firebase";
import { Employee, IdProofDocument, SalaryAdvanceRequest, SalaryAdvanceStatus, UserDetails } from "@/lib/types";
import { get, ref, remove, set, push, update } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";
import { format } from "date-fns";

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

export async function addEmployee(employee: Omit<Employee, 'id' | 'createdAt' | 'updatedAt' | 'uid'>): Promise<Employee> {
    // This function is used by admins to create the core employee record.
    const newEmployeeRef = push(employeesRef);
    const newId = newEmployeeRef.key;
    if (!newId) throw new Error("Failed to generate a new employee ID.");

    const now = new Date().toISOString();
    const newEmployeeData: Omit<Employee, 'id' | 'uid'> & { id: string } = {
        ...employee,
        id: newId,
        createdAt: now,
        updatedAt: now,
    };
    await set(newEmployeeRef, newEmployeeData);
    
    // The link between auth user and employee record is now done at signup.
    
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

    // Note: Deleting from Firebase Auth is a sensitive operation and should be handled with care,
    // possibly via a backend function, so it's omitted here. We'll just delete the data.

    if (employeeData.uid) {
        deletePromises.push(remove(ref(db, `users/${employeeData.uid}`)));
    } else if (employeeData.email) {
        // If no UID, try to delete by the temporary email key
        deletePromises.push(remove(ref(db, `users/${employeeData.email.replace(/\./g, ',')}`)));
    }
    
    if (employeeData.photoURL) {
        try {
            const photoStorageRef = storageRef(storage, employeeData.photoURL);
            deletePromises.push(deleteObject(photoStorageRef));
        } catch (e) {
             console.warn("Could not find photo to delete, continuing.", e)
        }
    }
    
    if (employeeData.idProofs && employeeData.idProofs.length > 0) {
        employeeData.idProofs.forEach(proof => {
            if(proof.url) {
                 deletePromises.push(deleteEmployeeIdProof(id, proof));
            }
        });
    }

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

export async function uploadIdCard(employeeId: string, dataUri: string): Promise<{ downloadUrl: string }> {
    const filePath = `employees/${employeeId}/idCard/ID-Card.png`;
    const fileStorageRef = storageRef(storage, filePath);
    // Convert data URI to blob
    const response = await fetch(dataUri);
    const blob = await response.blob();
    
    await uploadBytes(fileStorageRef, blob, { contentType: 'image/png' });
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { downloadUrl };
}

export async function deleteEmployeeIdProof(employeeId: string, proof: IdProofDocument): Promise<void> {
    if(!proof.fileName) return; // Nothing to delete
    const filePath = `employees/${employeeId}/idProofs/${proof.id}/${proof.fileName}`;
    const fileStorageRef = storageRef(storage, filePath);
    try {
        await deleteObject(fileStorageRef);
    } catch (error: any) {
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


// --- Salary Advance ---

export async function requestSalaryAdvance(employeeId: string, amount: number, requestDate: Date): Promise<void> {
    const monthKey = format(requestDate, 'yyyy-MM');
    const advanceRef = ref(db, `employees/${employeeId}/salaryAdvance/${monthKey}/advanceTakenThisMonth`);
    const newAdvanceRef = push(advanceRef);
    
    const newRequest: SalaryAdvanceRequest = {
        id: newAdvanceRef.key!,
        date: requestDate.toISOString(),
        amount,
        status: 'Pending Approval',
    };

    await set(newAdvanceRef, newRequest);
}

export async function updateSalaryAdvanceStatus(employeeId: string, advanceId: string, monthKey: string, status: SalaryAdvanceStatus): Promise<void> {
    const advanceRef = ref(db, `employees/${employeeId}/salaryAdvance/${monthKey}/advanceTakenThisMonth/${advanceId}`);
    const updates: Partial<SalaryAdvanceRequest> = { status };

    if (status === 'Approved') {
        updates.approvedDate = new Date().toISOString();
    } else if (status === 'Dispatched') {
        updates.dispatchedDate = new Date().toISOString();
    }

    await update(advanceRef, updates);
}

export async function updateEmployeeSalaryAdvance(employeeId: string, updates: Record<string, any>): Promise<void> {
    const advanceRef = ref(db, `employees/${employeeId}/salaryAdvance`);
    return update(advanceRef, updates);
}
