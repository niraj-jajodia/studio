
import { db } from "@/lib/firebase";
import { DailyCashExpense, Wallet } from "@/lib/types";
import { get, ref, remove, set, push } from "firebase/database";

const walletsRef = ref(db, 'wallets');
const cashExpensesRef = ref(db, 'cashExpenses');

// --- Wallet Management ---

export async function getWallets(): Promise<Wallet[]> {
    try {
        const snapshot = await get(walletsRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            return Object.entries(data).map(([id, values]) => ({
                id,
                ...(values as Omit<Wallet, 'id'>)
            }));
        }
        return [];
    } catch (error) {
        console.error("Firebase: Could not fetch wallets", error);
        throw error;
    }
}

export async function addWallet(name: string): Promise<Wallet> {
    const newWalletRef = push(walletsRef);
    const newId = newWalletRef.key;
    if (!newId) throw new Error("Failed to create new wallet ID.");
    
    const newWalletData = { name };
    await set(newWalletRef, newWalletData);
    return { id: newId, name };
}

export async function deleteWallet(id: string): Promise<void> {
    const walletRef = ref(db, `wallets/${id}`);
    // Optional: Check for transactions before deleting? For now, we allow it.
    // A more robust system might prevent deleting wallets with transactions.
    return remove(walletRef);
}


// --- Cash Expense Management ---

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

export async function addOrUpdateDailyCashExpense(expense: Omit<DailyCashExpense, 'walletName'>): Promise<void> {
    const { date, ...dataToSave } = expense;
    // Date is the key, so it's not saved inside the object itself.
    const expenseRef = ref(db, `cashExpenses/${date}`);
    return set(expenseRef, dataToSave);
}

export async function deleteDailyCashExpense(date: string): Promise<void> {
    const expenseRef = ref(db, `cashExpenses/${date}`);
    return remove(expenseRef);
}

    
