
import { db } from "@/lib/firebase";
import { DailyCashExpense } from "@/lib/types";
import { get, ref, remove, set } from "firebase/database";

const cashExpensesRef = ref(db, 'cashExpenses');

export async function getDailyCashExpenses(): Promise<DailyCashExpense[]> {
    try {
        const snapshot = await get(cashExpensesRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const expenses = Object.entries(data).map(([date, values]) => ({
                date,
                ...(values as Omit<DailyCashExpense, 'date'>)
            }));
            return expenses.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch cash expenses", error);
        throw error;
    }
}

export async function addOrUpdateDailyCashExpense(expense: DailyCashExpense): Promise<void> {
    const { date, ...dataToSave } = expense;
    // Date is the key, so it's not saved inside the object itself.
    const expenseRef = ref(db, `cashExpenses/${date}`);
    return set(expenseRef, dataToSave);
}

export async function deleteDailyCashExpense(date: string): Promise<void> {
    const expenseRef = ref(db, `cashExpenses/${date}`);
    return remove(expenseRef);
}
