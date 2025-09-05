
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
    
    const newWallet: Wallet = { id: newId, name };
    await set(newWalletRef, newWallet);
    return newWallet;
}

export async function deleteWallet(id: string): Promise<void> {
    const walletRef = ref(db, `wallets/${id}`);
    const expensesForWalletRef = ref(db, `cashExpenses/${id}`);

    const expensesSnapshot = await get(expensesForWalletRef);
    if(expensesSnapshot.exists()) {
        throw new Error("Cannot delete a wallet that has expense entries associated with it.");
    }
    
    return remove(walletRef);
}


// --- Cash Expense Management ---

export async function getDailyCashExpenses(walletId: string): Promise<DailyCashExpense[]> {
    if (!walletId) return [];
    const expensesForWalletRef = ref(db, `cashExpenses/${walletId}`);
    try {
        const snapshot = await get(expensesForWalletRef);
        if (snapshot.exists()) {
            const data = snapshot.val();
            const expenses = Object.entries(data).map(([date, values]) => ({
                date,
                walletId,
                ...(values as Omit<DailyCashExpense, 'date' | 'walletId'>)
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
    const { date, walletId, ...dataToSave } = expense;
    // Date is the key, so it's not saved inside the object itself.
    const expenseRef = ref(db, `cashExpenses/${walletId}/${date}`);
    return set(expenseRef, dataToSave);
}

export async function deleteDailyCashExpense(walletId: string, date: string): Promise<void> {
    const expenseRef = ref(db, `cashExpenses/${walletId}/${date}`);
    return remove(expenseRef);
}

    