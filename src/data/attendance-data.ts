

import { db } from "@/lib/firebase";
import { AttendanceData, AttendanceRecord, ProductConfig } from "@/lib/types";
import { get, ref, set, update, query, orderByKey, startAt, endAt } from "firebase/database";


const attendanceRef = ref(db, 'attendance');
const configRef = ref(db, 'productConfiguration');


export async function getAttendanceForDate(date: string): Promise<AttendanceData | null> {
    try {
        const dateRef = ref(db, `attendance/${date}`);
        const snapshot = await get(dateRef);
        if (snapshot.exists()) {
            return snapshot.val();
        }
        return null;
    } catch (error) {
        console.error("Firebase: Could not fetch attendance data", error);
        throw error;
    }
}

export async function getAttendanceForDateRange(startDate: Date, endDate: Date, employeeId?: string): Promise<Record<string, Record<string, AttendanceRecord>>> {
    try {
        const startKey = startDate.toISOString().split('T')[0];
        const endKey = endDate.toISOString().split('T')[0];
        
        const q = query(attendanceRef, orderByKey(), startAt(startKey), endAt(endKey));
        const snapshot = await get(q);
        
        const attendanceData: Record<string, Record<string, AttendanceRecord>> = {};

        if (snapshot.exists()) {
            const data = snapshot.val();
            if (employeeId) { // Fetching for a single employee
                 Object.entries(data).forEach(([date, dailyRecords]: [string, any]) => {
                    if (dailyRecords[employeeId]) {
                        if (!attendanceData[date]) attendanceData[date] = {};
                        attendanceData[date][employeeId] = dailyRecords[employeeId];
                    }
                });
            } else { // Fetching for all employees
                 Object.entries(data).forEach(([date, dailyRecords]: [string, any]) => {
                    attendanceData[date] = dailyRecords;
                });
            }
        }
        return attendanceData;
    } catch (error) {
        console.error("Firebase: Could not fetch attendance data for range", error);
        throw error;
    }
}


export async function saveAttendanceForDate(date: string, records: Record<string, AttendanceRecord>): Promise<void> {
    try {
        const dateRef = ref(db, `attendance/${date}`);
        await update(dateRef, records);
    } catch(error) {
        console.error("Firebase: Could not save attendance data", error);
        throw error;
    }
}

export async function setDayAsShutdown(date: string, isShutdown: boolean): Promise<void> {
    try {
        const dateRef = ref(db, `attendance/${date}`);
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
