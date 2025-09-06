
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

export async function addOrUpdateDailyCashExpense(expense: DailyCashExpense): Promise<void> {
    const { date, creditItems = [], debitItems = [] } = expense;
    const expenseRef = ref(db, `cashExpenses/${date}`);
    const updates: Record<string, any> = {};

    const oldSnapshot = await get(expenseRef);
    const oldExpense: Omit<DailyCashExpense, 'date'> = oldSnapshot.exists() ? oldSnapshot.val() : { creditItems: [], debitItems: [] };

    // When editing, the incoming items list is the full new list. 
    // When adding (from the modal), we want to append. 
    // We can differentiate by checking if any of the new items have an ID that starts with 'new-'.
    // However, a simpler approach that works for both is to just combine and save.
    // The page UI sends the full list, so appending new items is handled there.
    // The key is how the data function here handles the balance updates.
    
    const isEdit = creditItems.some(i => !i.id.startsWith('new-')) || debitItems.some(i => !i.id.startsWith('new-'));
    
    let finalCreditItems: CashExpenseItem[];
    let finalDebitItems: CashExpenseItem[];
    
    if (isEdit) {
        // In edit mode, the incoming list is the complete, final list for the day.
        finalCreditItems = creditItems.map(i => ({...i, id: i.id.startsWith('new-') ? push(expenseRef).key! : i.id}));
        finalDebitItems = debitItems.map(i => ({...i, id: i.id.startsWith('new-') ? push(expenseRef).key! : i.id}));
    } else {
        // In add mode, append new items to existing ones.
        const newCreditItems = creditItems.map(i => ({...i, id: push(expenseRef).key! }));
        const newDebitItems = debitItems.map(i => ({...i, id: push(expenseRef).key! }));
        finalCreditItems = [...(oldExpense.creditItems || []), ...newCreditItems];
        finalDebitItems = [...(oldExpense.debitItems || []), ...newDebitItems];
    }
    
    // Calculate the difference in wallet balances based on the change from old to new.
    // This logic works because it compares the totals of the old vs final arrays.
    const allWalletIds = new Set([
        ...(oldExpense.creditItems || []).map(i => i.walletId), 
        ...(oldExpense.debitItems || []).map(i => i.walletId),
        ...finalCreditItems.map(i => i.walletId),
        ...finalDebitItems.map(i => i.walletId),
    ]);

    allWalletIds.forEach(walletId => {
        const oldCredit = (oldExpense.creditItems || []).filter(i => i.walletId === walletId).reduce((sum, i) => sum + i.amount, 0);
        const newCredit = finalCreditItems.filter(i => i.walletId === walletId).reduce((sum, i) => sum + i.amount, 0);
        const oldDebit = (oldExpense.debitItems || []).filter(i => i.walletId === walletId).reduce((sum, i) => sum + i.amount, 0);
        const newDebit = finalDebitItems.filter(i => i.walletId === walletId).reduce((sum, i) => sum + i.amount, 0);
        
        const creditDiff = newCredit - oldCredit;
        const debitDiff = newDebit - oldDebit;
        
        const balanceChange = creditDiff - debitDiff;

        if (balanceChange !== 0) {
            updates[`wallets/${walletId}/balance`] = increment(balanceChange);
        }
    });


    // Set the new, complete expense data for the date.
    updates[`cashExpenses/${date}`] = { 
        creditItems: finalCreditItems, 
        debitItems: finalDebitItems 
    };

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
