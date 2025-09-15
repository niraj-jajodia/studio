

import { db, storage } from "@/lib/firebase";
import { DailyCashExpense, Wallet, CashExpenseItem, CashExpenseTotals } from "@/lib/types";
import { get, ref, remove, set, push, update, increment } from "firebase/database";
import { uploadBytes, ref as storageRef, getDownloadURL, deleteObject } from "firebase/storage";

const walletsRef = ref(db, 'wallets');
const cashExpensesRef = ref(db, 'cashExpenses');
const totalsRef = ref(db, 'cashExpenseTotals');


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

export async function getCashExpenseTotals(): Promise<CashExpenseTotals> {
    try {
        const snapshot = await get(totalsRef);
        if (snapshot.exists()) {
            return snapshot.val();
        }
        return { totalCredit: 0, totalDebit: 0 };
    } catch (error) {
        console.error("Firebase: Could not fetch cash expense totals", error);
        throw error;
    }
}


export async function uploadCashExpenseSlip(date: string, file: File): Promise<{ url: string; fileName: string }> {
    const filePath = `cashExpenses/${date}/${file.name}`;
    const fileStorageRef = storageRef(storage, filePath);
    await uploadBytes(fileStorageRef, file);
    const downloadUrl = await getDownloadURL(fileStorageRef);
    return { url: downloadUrl, fileName: file.name };
}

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

export async function addOrUpdateDailyCashExpense(expense: DailyCashExpense & { slipFile?: File }, isEditMode: boolean, oldDate?: string): Promise<void> {
    const { date, creditItems = [], debitItems = [], slipFile } = expense;
    const dateToUpdate = oldDate || date;
    const expenseRef = ref(db, `cashExpenses/${dateToUpdate}`);
    const updates: Record<string, any> = {};

    const oldSnapshot = await get(expenseRef);
    const oldExpense: Omit<DailyCashExpense, 'date'> = oldSnapshot.exists() ? oldSnapshot.val() : { creditItems: [], debitItems: [] };
    
    // Ensure all items have a real ID before processing
    creditItems.forEach(i => { if (i.id.startsWith('new-')) i.id = push(expenseRef).key! });
    debitItems.forEach(i => { if (i.id.startsWith('new-')) i.id = push(expenseRef).key! });
    
    // If not in edit mode, we are appending items, not replacing the whole day's entry.
    const finalCreditItems = isEditMode ? creditItems : [...(oldExpense.creditItems || []), ...creditItems];
    const finalDebitItems = isEditMode ? debitItems : [...(oldExpense.debitItems || []), ...debitItems];


    // Calculate the difference in wallet balances based on the change from old to new.
    const allWalletIds = new Set([
        ...(oldExpense.creditItems || []).map(i => i.walletId), 
        ...(oldExpense.debitItems || []).map(i => i.walletId),
        ...finalCreditItems.map(i => i.walletId),
        ...finalDebitItems.map(i => i.walletId),
    ]);
    
    const oldCreditTotalForDiff = (oldExpense.creditItems || []).reduce((sum, i) => sum + i.amount, 0);
    const newCreditTotalForDiff = finalCreditItems.reduce((sum, i) => sum + i.amount, 0);
    const totalCreditDiff = newCreditTotalForDiff - oldCreditTotalForDiff;

    const oldDebitTotalForDiff = (oldExpense.debitItems || []).reduce((sum, i) => sum + i.amount, 0);
    const newDebitTotalForDiff = finalDebitItems.reduce((sum, i) => sum + i.amount, 0);
    const totalDebitDiff = newDebitTotalForDiff - oldDebitTotalForDiff;

    if (totalCreditDiff !== 0) {
        updates['cashExpenseTotals/totalCredit'] = increment(totalCreditDiff);
    }
    if (totalDebitDiff !== 0) {
        updates['cashExpenseTotals/totalDebit'] = increment(totalDebitDiff);
    }

    // Wallet balance updates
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

    const finalData: Omit<DailyCashExpense, 'date'> = {
        creditItems: finalCreditItems,
        debitItems: finalDebitItems,
        slipUrl: oldExpense.slipUrl,
        slipFileName: oldExpense.slipFileName,
    };
    
    if (slipFile) {
        if(oldExpense.slipUrl) {
            try {
                const oldSlipRef = storageRef(storage, oldExpense.slipUrl);
                await deleteObject(oldSlipRef);
            } catch (e) {
                console.warn(`Could not delete old slip for ${date}, continuing with update.`, e);
            }
        }
        const { url, fileName } = await uploadCashExpenseSlip(date, slipFile);
        finalData.slipUrl = url;
        finalData.slipFileName = fileName;
    }


    updates[`cashExpenses/${date}`] = finalData;

    return update(ref(db), updates);
}

export async function deleteDailyCashExpense(date: string): Promise<void> {
    const expenseRef = ref(db, `cashExpenses/${date}`);
    const snapshot = await get(expenseRef);
    if (!snapshot.exists()) return;

    const expenseToDelete: DailyCashExpense = { ...snapshot.val(), date };
    const updates: Record<string, any> = {};

    const allWalletIds = new Set([
        ...(expenseToDelete.creditItems || []).map(i => i.walletId),
        ...(expenseToDelete.debitItems || []).map(i => i.walletId)
    ]);
    
    allWalletIds.forEach(walletId => {
        const totalCreditToDelete = (expenseToDelete.creditItems || [])
            .filter(item => item.walletId === walletId)
            .reduce((sum, item) => sum + item.amount, 0);
            
        const totalDebitToDelete = (expenseToDelete.debitItems || [])
            .filter(item => item.walletId === walletId)
            .reduce((sum, item) => sum + item.amount, 0);

        const balanceChange = totalDebitToDelete - totalCreditToDelete;
        if (balanceChange !== 0) {
            updates[`wallets/${walletId}/balance`] = increment(balanceChange);
        }
    });

    const totalCreditToDelete = (expenseToDelete.creditItems || []).reduce((s, i) => s + i.amount, 0);
    const totalDebitToDelete = (expenseToDelete.debitItems || []).reduce((s, i) => s + i.amount, 0);
    if (totalCreditToDelete !== 0) {
        updates['cashExpenseTotals/totalCredit'] = increment(-totalCreditToDelete);
    }
    if (totalDebitToDelete !== 0) {
        updates['cashExpenseTotals/totalDebit'] = increment(-totalDebitToDelete);
    }
    
    if (expenseToDelete.slipUrl) {
        try {
            const slipStorageRef = storageRef(storage, expenseToDelete.slipUrl);
            await deleteObject(slipStorageRef);
        } catch(e) {
             console.warn(`Could not delete slip from storage for date ${date}, continuing.`, e);
        }
    }

    // Delete the expense entry
    updates[`cashExpenses/${date}`] = null;

    return update(ref(db), updates);
}

export async function mergeCashExpenses(targetDate: string, mergedData: {creditItems: CashExpenseItem[], debitItems: CashExpenseItem[]}, sourceDate: string): Promise<void> {
    const updates: Record<string, any> = {};
    const dbRef = ref(db);
    
    // First, delete the source entry to revert its wallet/total balances
    await deleteDailyCashExpense(sourceDate);

    // Then, add/update the target date with the merged data
    await addOrUpdateDailyCashExpense({date: targetDate, ...mergedData}, true, targetDate);
}


export async function recalculateAndSetCashExpenseTotals(): Promise<CashExpenseTotals> {
    const allExpenses = await getDailyCashExpenses();
    const totals = allExpenses.reduce((acc, expense) => {
        const credit = (expense.creditItems || []).reduce((sum, item) => sum + item.amount, 0);
        const debit = (expense.debitItems || []).reduce((sum, item) => sum + item.amount, 0);
        acc.totalCredit += credit;
        acc.totalDebit += debit;
        return acc;
    }, { totalCredit: 0, totalDebit: 0 });

    await set(totalsRef, totals);
    return totals;
}

    