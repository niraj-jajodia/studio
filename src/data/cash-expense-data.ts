
import { db } from "@/lib/firebase";
import { DailyCashExpense, Wallet, CashExpenseItem } from "@/lib/types";
import { get, ref, remove, set, push, update, increment } from "firebase/database";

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
    
    const newWalletData = { name, balance: 0 };
    await set(newWalletRef, newWalletData);
    return { id: newId, ...newWalletData };
}

export async function deleteWallet(id: string): Promise<void> {
    const walletRef = ref(db, `wallets/${id}`);
    const snapshot = await get(walletRef);
    if(snapshot.exists()) {
        const walletData = snapshot.val() as Wallet;
        if(walletData.balance && walletData.balance !== 0) {
            throw new Error("Cannot delete a wallet with a non-zero balance.");
        }
    }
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

const getWalletBalanceChanges = (
    oldItems: CashExpenseItem[] = [],
    newItems: CashExpenseItem[] = []
): Record<string, { creditChange: number, debitChange: number }> => {
    const changes: Record<string, { creditChange: number, debitChange: number }> = {};
    const allWalletIds = new Set([...oldItems.map(i => i.walletId), ...newItems.map(i => i.walletId)]);

    allWalletIds.forEach(walletId => {
        const oldCredit = oldItems.filter(i => i.walletId === walletId).reduce((sum, i) => sum + i.amount, 0);
        const newCredit = newItems.filter(i => i.walletId === walletId).reduce((sum, i) => sum + i.amount, 0);
        const oldDebit = oldItems.filter(i => i.walletId === walletId).reduce((sum, i) => sum + i.amount, 0);
        const newDebit = newItems.filter(i => i.walletId === walletId).reduce((sum, i) => sum + i.amount, 0);
        
        changes[walletId] = {
            creditChange: newCredit - oldCredit,
            debitChange: newDebit - oldDebit
        };
    });

    return changes;
}

export async function addOrUpdateDailyCashExpense(expense: DailyCashExpense): Promise<void> {
    const { date, creditItems = [], debitItems = [] } = expense;
    const expenseRef = ref(db, `cashExpenses/${date}`);
    const updates: Record<string, any> = {};

    // Get the old expense entry to calculate the diff
    const oldSnapshot = await get(expenseRef);
    const oldExpense: Omit<DailyCashExpense, 'date'> = oldSnapshot.exists() ? oldSnapshot.val() : { creditItems: [], debitItems: [] };

    // Calculate changes for credits
    const creditChanges = getWalletBalanceChanges(oldExpense.creditItems, creditItems);
    Object.entries(creditChanges).forEach(([walletId, { creditChange }]) => {
        if(creditChange !== 0) {
            updates[`wallets/${walletId}/balance`] = increment(creditChange);
        }
    });

    // Calculate changes for debits
    const debitChanges = getWalletBalanceChanges(oldExpense.debitItems, debitItems);
    Object.entries(debitChanges).forEach(([walletId, { debitChange }]) => {
        if(debitChange !== 0) {
            updates[`wallets/${walletId}/balance`] = increment(-debitChange); // Subtract debits
        }
    });

    // Set the new expense data
    updates[`cashExpenses/${date}`] = { creditItems, debitItems };

    return update(ref(db), updates);
}

export async function deleteDailyCashExpense(date: string): Promise<void> {
    const expenseRef = ref(db, `cashExpenses/${date}`);
    const snapshot = await get(expenseRef);
    if (!snapshot.exists()) return;

    const expenseToDelete: Omit<DailyCashExpense, 'date'> = snapshot.val();
    const updates: Record<string, any> = {};

    // Revert credit amounts
    (expenseToDelete.creditItems || []).forEach(item => {
        updates[`wallets/${item.walletId}/balance`] = increment(-item.amount);
    });

    // Revert debit amounts
    (expenseToDelete.debitItems || []).forEach(item => {
        updates[`wallets/${item.walletId}/balance`] = increment(item.amount);
    });

    // Delete the expense entry
    updates[`cashExpenses/${date}`] = null;

    return update(ref(db), updates);
}
