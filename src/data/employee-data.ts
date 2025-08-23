
import { db, storage, auth as firebaseAuth } from "@/lib/firebase";
import { Employee, IdProofDocument, SalaryAdvanceRequest, SalaryAdvanceStatus, UserDetails } from "@/lib/types";
import { get, ref, remove, set, push, update } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";
import { format } from "date-fns";
import { createUserWithEmailAndPassword, updateProfile } from "firebase/auth";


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

export async function addEmployee(employee: Omit<Employee, 'id' | 'createdAt' | 'updatedAt'>, email?: string, password?: string): Promise<Employee> {
    if (!email || !password) {
        throw new Error("Email and password are required to create a user.");
    }
    
    // 1. Create user in Firebase Authentication
    const userCredential = await createUserWithEmailAndPassword(firebaseAuth, email, password);
    const user = userCredential.user;
    
    // 2. Create the employee record in Realtime Database
    const newEmployeeRef = push(employeesRef);
    const newId = newEmployeeRef.key;
    if (!newId) throw new Error("Failed to generate a new employee ID.");

    const now = new Date().toISOString();
    const newEmployeeData = {
        ...employee,
        id: newId,
        uid: user.uid, // Link employee to auth user
        createdAt: now,
        updatedAt: now,
    };
    await set(newEmployeeRef, newEmployeeData);
    
    // 3. Create the user details record in /users node
    const displayName = `${employee.firstName} ${employee.middleName || ''} ${employee.lastName}`.trim();
    
    const userDetails: Omit<UserDetails, 'activeOrdersFilters' | 'pastOrdersFilters' | 'activeOrdersSort' | 'pastOrdersSort' | 'theme'> = {
        uid: user.uid,
        email: employee.email || '',
        firstName: employee.firstName,
        lastName: employee.lastName,
        displayName: displayName,
        contactNumber: employee.contactNumber,
        photoURL: employee.photoURL,
        role: employee.jobTitle as UserDetails['role'], // Map job title to role
    };

    await set(ref(db, `users/${user.uid}`), userDetails);
    await updateProfile(user, { displayName, photoURL: employee.photoURL });
    
    const savedEmployee: Employee = {
        ...employee,
        id: newId,
        uid: user.uid,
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

export async function uploadIdCard(employeeId: string, dataUri: string): Promise<{ downloadUrl: string }> {
    const filePath = `employees/${employeeId}/id-card/id_card.png`;
    const fileStorageRef = storageRef(storage, filePath);

    const response = await fetch(dataUri);
    const blob = await response.blob();

    await uploadBytes(fileStorageRef, blob);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { downloadUrl };
}


// --- Salary Advance ---

export async function requestSalaryAdvance(employeeId: string, amount: number): Promise<void> {
    const monthKey = format(new Date(), 'yyyy-MM');
    const advanceRef = ref(db, `employees/${employeeId}/salaryAdvance/${monthKey}/advanceTakenThisMonth`);
    const newAdvanceRef = push(advanceRef);
    
    const newRequest: SalaryAdvanceRequest = {
        id: newAdvanceRef.key!,
        date: new Date().toISOString(),
        amount,
        status: 'Pending Approval',
    };

    await set(newAdvanceRef, newRequest);
}

export async function updateSalaryAdvanceStatus(employeeId: string, advanceId: string, status: SalaryAdvanceStatus): Promise<void> {
    const monthKey = format(new Date(), 'yyyy-MM');
    const advanceStatusRef = ref(db, `employees/${employeeId}/salaryAdvance/${monthKey}/advanceTakenThisMonth/${advanceId}/status`);
    await set(advanceStatusRef, status);
}
