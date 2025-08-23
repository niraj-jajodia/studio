
import { db } from "@/lib/firebase";
import { AttendanceData, AttendanceRecord, ProductConfig } from "@/lib/types";
import { get, ref, set, update } from "firebase/database";


const attendanceRef = (date: string) => ref(db, `attendance/${date}`);
const configRef = ref(db, 'productConfiguration');


export async function getAttendanceForDate(date: string): Promise<AttendanceData | null> {
    try {
        const snapshot = await get(attendanceRef(date));
        if (snapshot.exists()) {
            return snapshot.val();
        }
        return null;
    } catch (error) {
        console.error("Firebase: Could not fetch attendance data", error);
        throw error;
    }
}

export async function saveAttendanceForDate(date: string, records: Record<string, AttendanceRecord>): Promise<void> {
    try {
        const dateRef = attendanceRef(date);
        await update(dateRef, records);
    } catch(error) {
        console.error("Firebase: Could not save attendance data", error);
        throw error;
    }
}

export async function setDayAsShutdown(date: string, isShutdown: boolean): Promise<void> {
    try {
        const dateRef = attendanceRef(date);
         await update(dateRef, { isShutdown });
    } catch(error) {
        console.error("Firebase: Could not update shutdown status", error);
        throw error;
    }
}

export async function getProductConfig(): Promise<ProductConfig> {
    try {
        const snapshot = await get(configRef);
        if (snapshot.exists()) {
            return snapshot.val();
        }
        return {} as ProductConfig;
    } catch (error) {
        console.error("Firebase read failed for product config:", error);
        throw error;
    }
}
