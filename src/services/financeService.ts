import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Budget,
  CardBrand,
  CardTheme,
  Category,
  CreditCard,
  Goal,
  PaymentMethod,
  Subcategory,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import {
  computeCardBillingMonth,
  generateSafeId,
  sanitizeString,
  shiftMonth,
} from '../utils/formatters';
import { buildSampleData, DEFAULT_CATEGORIES } from '../data/defaults';

export async function ensureUserRootAndDefaults(
  userId: string,
  displayName: string
): Promise<void> {
  const userPath = `users/${userId}`;
  const userRef = doc(db, 'users', userId);
  try {
    const snap = await getDoc(userRef);
    const safeName = sanitizeString(displayName || 'Usuário', 100) || 'Usuário';

    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: userId,
        displayName: safeName,
        currency: 'BRL',
        seededDefaults: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Seed default categories with mandatory subcategories
      const catBatch = writeBatch(db);
      for (const cat of DEFAULT_CATEGORIES) {
        const catRef = doc(db, 'users', userId, 'categories', cat.id);
        catBatch.set(catRef, {
          userId,
          name: sanitizeString(cat.name, 60),
          type: cat.type,
          color: cat.color,
          subcategories: cat.subcategories.slice(0, 30).map((s) => ({
            id: s.id,
            name: sanitizeString(s.name, 60),
          })),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await catBatch.commit();

      await updateDoc(userRef, {
        seededDefaults: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function seedSampleFinancialData(
  userId: string,
  existingCategoryIds: Set<string>
): Promise<void> {
  const sample = buildSampleData();

  // Ensure default categories referenced by sample data exist first
  const missingCats = DEFAULT_CATEGORIES.filter((c) => !existingCategoryIds.has(c.id));
  if (missingCats.length > 0) {
    const catPath = `users/${userId}/categories`;
    try {
      const catBatch = writeBatch(db);
      for (const cat of missingCats) {
        catBatch.set(doc(db, 'users', userId, 'categories', cat.id), {
          userId,
          name: sanitizeString(cat.name, 60),
          type: cat.type,
          color: cat.color,
          subcategories: cat.subcategories.map((s) => ({
            id: s.id,
            name: sanitizeString(s.name, 60),
          })),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await catBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, catPath);
    }
  }

  // Batch 1: Credit Cards
  const cardPath = `users/${userId}/creditCards`;
  try {
    const cardBatch = writeBatch(db);
    for (const card of sample.cards) {
      cardBatch.set(doc(db, 'users', userId, 'creditCards', card.id), {
        userId,
        name: sanitizeString(card.name, 60),
        brand: card.brand,
        lastFour: card.lastFour,
        creditLimit: Number(card.creditLimit),
        closingDay: Math.round(card.closingDay),
        dueDay: Math.round(card.dueDay),
        theme: card.theme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await cardBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, cardPath);
  }

  // Batch 2: Transactions, Budgets, Goals (parent categories & cards now exist)
  const txPath = `users/${userId}/transactions`;
  try {
    const dataBatch = writeBatch(db);
    for (const tx of sample.transactions) {
      const id = generateSafeId('tx');
      dataBatch.set(doc(db, 'users', userId, 'transactions', id), {
        userId,
        description: sanitizeString(tx.description, 120),
        amount: Number(tx.amount),
        type: tx.type,
        date: tx.date,
        billingMonth: tx.billingMonth,
        categoryId: tx.categoryId,
        subcategoryId: tx.subcategoryId,
        paymentMethod: tx.paymentMethod,
        creditCardId: tx.creditCardId,
        installmentGroupId: tx.installmentGroupId,
        installmentNumber: Math.round(tx.installmentNumber),
        installmentTotal: Math.round(tx.installmentTotal),
        status: tx.status,
        notes: sanitizeString(tx.notes, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const b of sample.budgets) {
      const id = generateSafeId('bdg');
      dataBatch.set(doc(db, 'users', userId, 'budgets', id), {
        userId,
        month: b.month,
        categoryId: b.categoryId,
        subcategoryId: b.subcategoryId,
        limitAmount: Number(b.limitAmount),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const g of sample.goals) {
      const id = generateSafeId('goal');
      dataBatch.set(doc(db, 'users', userId, 'goals', id), {
        userId,
        name: sanitizeString(g.name, 80),
        categoryLabel: sanitizeString(g.categoryLabel, 40),
        targetAmount: Number(g.targetAmount),
        currentAmount: Number(g.currentAmount),
        targetDate: g.targetDate,
        status: g.status,
        notes: sanitizeString(g.notes, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await dataBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, txPath);
  }
}

// --- Categories CRUD ---

export async function createCategory(
  userId: string,
  input: {
    name: string;
    type: TransactionType;
    color: string;
    subcategories: Subcategory[];
  }
): Promise<void> {
  const id = generateSafeId('cat');
  const path = `users/${userId}/categories/${id}`;
  const cleanSubs = input.subcategories
    .map((s) => ({
      id: s.id || generateSafeId('sub'),
      name: sanitizeString(s.name, 60),
    }))
    .filter((s) => s.name.length > 0)
    .slice(0, 30);

  if (cleanSubs.length === 0) {
    throw new Error('Cada categoria deve conter pelo menos uma subcategoria.');
  }

  try {
    await setDoc(doc(db, 'users', userId, 'categories', id), {
      userId,
      name: sanitizeString(input.name, 60),
      type: input.type,
      color: /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color : '#0F766E',
      subcategories: cleanSubs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCategory(
  userId: string,
  categoryId: string,
  input: {
    name: string;
    color: string;
    subcategories: Subcategory[];
  }
): Promise<void> {
  const path = `users/${userId}/categories/${categoryId}`;
  const cleanSubs = input.subcategories
    .map((s) => ({
      id: s.id || generateSafeId('sub'),
      name: sanitizeString(s.name, 60),
    }))
    .filter((s) => s.name.length > 0)
    .slice(0, 30);

  if (cleanSubs.length === 0) {
    throw new Error('Cada categoria deve manter pelo menos uma subcategoria.');
  }

  try {
    await updateDoc(doc(db, 'users', userId, 'categories', categoryId), {
      name: sanitizeString(input.name, 60),
      color: /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color : '#0F766E',
      subcategories: cleanSubs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCategory(userId: string, categoryId: string): Promise<void> {
  const path = `users/${userId}/categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Credit Cards CRUD ---

export async function createCreditCard(
  userId: string,
  input: {
    name: string;
    brand: CardBrand;
    lastFour: string;
    creditLimit: number;
    closingDay: number;
    dueDay: number;
    theme: CardTheme;
  }
): Promise<void> {
  const id = generateSafeId('card');
  const path = `users/${userId}/creditCards/${id}`;
  const cleanFour = input.lastFour.replace(/\D/g, '').padStart(4, '0').slice(-4);
  try {
    await setDoc(doc(db, 'users', userId, 'creditCards', id), {
      userId,
      name: sanitizeString(input.name, 60),
      brand: input.brand,
      lastFour: cleanFour,
      creditLimit: Math.min(10000000, Math.max(1, Number(input.creditLimit))),
      closingDay: Math.min(31, Math.max(1, Math.round(input.closingDay))),
      dueDay: Math.min(31, Math.max(1, Math.round(input.dueDay))),
      theme: input.theme,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCreditCard(
  userId: string,
  cardId: string,
  input: {
    name: string;
    brand: CardBrand;
    lastFour: string;
    creditLimit: number;
    closingDay: number;
    dueDay: number;
    theme: CardTheme;
  }
): Promise<void> {
  const path = `users/${userId}/creditCards/${cardId}`;
  const cleanFour = input.lastFour.replace(/\D/g, '').padStart(4, '0').slice(-4);
  try {
    await updateDoc(doc(db, 'users', userId, 'creditCards', cardId), {
      name: sanitizeString(input.name, 60),
      brand: input.brand,
      lastFour: cleanFour,
      creditLimit: Math.min(10000000, Math.max(1, Number(input.creditLimit))),
      closingDay: Math.min(31, Math.max(1, Math.round(input.closingDay))),
      dueDay: Math.min(31, Math.max(1, Math.round(input.dueDay))),
      theme: input.theme,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCreditCard(userId: string, cardId: string): Promise<void> {
  const path = `users/${userId}/creditCards/${cardId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'creditCards', cardId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Transactions CRUD (with Credit Card Installments) ---

export async function createTransaction(
  userId: string,
  input: {
    description: string;
    amount: number;
    type: TransactionType;
    date: string;
    categoryId: string;
    subcategoryId: string;
    paymentMethod: PaymentMethod;
    creditCardId: string;
    installments: number;
    status: TransactionStatus;
    notes: string;
  },
  cards: CreditCard[]
): Promise<void> {
  const path = `users/${userId}/transactions`;
  const isCard = input.paymentMethod === 'credit_card' && input.type === 'expense';
  const totalInstallments = isCard
    ? Math.min(48, Math.max(1, Math.round(input.installments || 1)))
    : 1;

  const selectedCard = isCard
    ? cards.find((c) => c.id === input.creditCardId)
    : undefined;

  const firstBillingMonth =
    isCard && selectedCard
      ? computeCardBillingMonth(input.date, selectedCard.closingDay)
      : input.date.slice(0, 7);

  const installmentAmount =
    totalInstallments > 1
      ? Math.round((Number(input.amount) / totalInstallments) * 100) / 100
      : Math.round(Number(input.amount) * 100) / 100;

  const groupId = totalInstallments > 1 ? generateSafeId('grp') : '';

  try {
    const batch = writeBatch(db);
    for (let i = 1; i <= totalInstallments; i++) {
      const txId = generateSafeId('tx');
      const billingMonth = shiftMonth(firstBillingMonth, i - 1);
      const txStatus: TransactionStatus = isCard
        ? i === 1
          ? input.status
          : 'pending'
        : input.status;

      batch.set(doc(db, 'users', userId, 'transactions', txId), {
        userId,
        description: sanitizeString(input.description, 120),
        amount: Math.max(0.01, installmentAmount),
        type: input.type,
        date: input.date,
        billingMonth,
        categoryId: input.categoryId,
        subcategoryId: input.subcategoryId,
        paymentMethod: input.type === 'income' && isCard ? 'transfer' : input.paymentMethod,
        creditCardId: isCard ? input.creditCardId : '',
        installmentGroupId: groupId,
        installmentNumber: i,
        installmentTotal: totalInstallments,
        status: txStatus,
        notes: sanitizeString(input.notes, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTransaction(
  userId: string,
  transactionId: string,
  input: {
    description: string;
    amount: number;
    type: TransactionType;
    date: string;
    billingMonth: string;
    categoryId: string;
    subcategoryId: string;
    paymentMethod: PaymentMethod;
    creditCardId: string;
    status: TransactionStatus;
    notes: string;
  }
): Promise<void> {
  const path = `users/${userId}/transactions/${transactionId}`;
  const isCard = input.paymentMethod === 'credit_card' && input.type === 'expense';
  try {
    await updateDoc(doc(db, 'users', userId, 'transactions', transactionId), {
      description: sanitizeString(input.description, 120),
      amount: Math.max(0.01, Math.round(Number(input.amount) * 100) / 100),
      type: input.type,
      date: input.date,
      billingMonth: input.billingMonth,
      categoryId: input.categoryId,
      subcategoryId: input.subcategoryId,
      paymentMethod: input.type === 'income' && isCard ? 'transfer' : input.paymentMethod,
      creditCardId: isCard ? input.creditCardId : '',
      status: input.status,
      notes: sanitizeString(input.notes, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleTransactionStatus(
  userId: string,
  transactionId: string,
  nextStatus: TransactionStatus
): Promise<void> {
  const path = `users/${userId}/transactions/${transactionId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'transactions', transactionId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markCardInvoicePaid(
  userId: string,
  transactionsToPay: Transaction[]
): Promise<void> {
  if (transactionsToPay.length === 0) return;
  const path = `users/${userId}/transactions`;
  try {
    const batch = writeBatch(db);
    for (const tx of transactionsToPay) {
      batch.update(doc(db, 'users', userId, 'transactions', tx.id), {
        status: 'paid',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransaction(
  userId: string,
  transactionId: string
): Promise<void> {
  const path = `users/${userId}/transactions/${transactionId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'transactions', transactionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteTransactionBatch(
  userId: string,
  transactionIds: string[]
): Promise<void> {
  const uniqueIds = Array.from(new Set(transactionIds)).filter(Boolean);
  if (uniqueIds.length === 0) return;
  const path = `users/${userId}/transactions`;
  try {
    const batch = writeBatch(db);
    for (const txId of uniqueIds) {
      batch.delete(doc(db, 'users', userId, 'transactions', txId));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Budgets CRUD ---

export async function upsertBudget(
  userId: string,
  existingBudgetId: string | null,
  input: {
    month: string;
    categoryId: string;
    subcategoryId: string;
    limitAmount: number;
  }
): Promise<void> {
  const cleanLimit = Math.min(100000000, Math.max(1, Number(input.limitAmount)));
  if (existingBudgetId) {
    const path = `users/${userId}/budgets/${existingBudgetId}`;
    try {
      await updateDoc(doc(db, 'users', userId, 'budgets', existingBudgetId), {
        limitAmount: cleanLimit,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const id = generateSafeId('bdg');
    const path = `users/${userId}/budgets/${id}`;
    try {
      await setDoc(doc(db, 'users', userId, 'budgets', id), {
        userId,
        month: input.month,
        categoryId: input.categoryId,
        subcategoryId: input.subcategoryId || '',
        limitAmount: cleanLimit,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function copyBudgetsFromPreviousMonth(
  userId: string,
  targetMonth: string,
  previousBudgets: Budget[],
  existingTargetBudgets: Budget[],
  validCategoryIds: Set<string>
): Promise<number> {
  const existingKeys = new Set(
    existingTargetBudgets.map((b) => `${b.categoryId}::${b.subcategoryId}`)
  );
  const toCopy = previousBudgets.filter(
    (b) =>
      validCategoryIds.has(b.categoryId) &&
      !existingKeys.has(`${b.categoryId}::${b.subcategoryId}`)
  );
  if (toCopy.length === 0) return 0;

  const path = `users/${userId}/budgets`;
  try {
    const batch = writeBatch(db);
    for (const b of toCopy) {
      const id = generateSafeId('bdg');
      batch.set(doc(db, 'users', userId, 'budgets', id), {
        userId,
        month: targetMonth,
        categoryId: b.categoryId,
        subcategoryId: b.subcategoryId || '',
        limitAmount: Number(b.limitAmount),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return toCopy.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteBudget(userId: string, budgetId: string): Promise<void> {
  const path = `users/${userId}/budgets/${budgetId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'budgets', budgetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Goals CRUD ---

export async function createGoal(
  userId: string,
  input: {
    name: string;
    categoryLabel: string;
    targetAmount: number;
    currentAmount: number;
    targetDate: string;
    notes: string;
  }
): Promise<void> {
  const id = generateSafeId('goal');
  const path = `users/${userId}/goals/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'goals', id), {
      userId,
      name: sanitizeString(input.name, 80),
      categoryLabel: sanitizeString(input.categoryLabel || 'Objetivo', 40),
      targetAmount: Math.min(1000000000, Math.max(1, Number(input.targetAmount))),
      currentAmount: Math.min(1000000000, Math.max(0, Number(input.currentAmount || 0))),
      targetDate: input.targetDate,
      status: 'active',
      notes: sanitizeString(input.notes, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGoalDetails(
  userId: string,
  goalId: string,
  input: {
    name: string;
    categoryLabel: string;
    targetAmount: number;
    currentAmount: number;
    targetDate: string;
    notes: string;
  }
): Promise<void> {
  const path = `users/${userId}/goals/${goalId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'goals', goalId), {
      name: sanitizeString(input.name, 80),
      categoryLabel: sanitizeString(input.categoryLabel || 'Objetivo', 40),
      targetAmount: Math.min(1000000000, Math.max(1, Number(input.targetAmount))),
      currentAmount: Math.min(1000000000, Math.max(0, Number(input.currentAmount || 0))),
      targetDate: input.targetDate,
      notes: sanitizeString(input.notes, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function contributeToGoal(
  userId: string,
  goal: Goal,
  deltaAmount: number,
  markCompleted = false
): Promise<void> {
  const path = `users/${userId}/goals/${goal.id}`;
  const nextAmount = Math.min(
    1000000000,
    Math.max(0, Math.round((goal.currentAmount + deltaAmount) * 100) / 100)
  );
  try {
    if (markCompleted) {
      await updateDoc(doc(db, 'users', userId, 'goals', goal.id), {
        currentAmount: nextAmount,
        status: 'completed',
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', userId, 'goals', goal.id), {
        currentAmount: nextAmount,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeGoal(userId: string, goalId: string): Promise<void> {
  const path = `users/${userId}/goals/${goalId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'goals', goalId), {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGoal(userId: string, goalId: string): Promise<void> {
  const path = `users/${userId}/goals/${goalId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'goals', goalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function getCategoryLookup(categories: Category[]) {
  const map = new Map<string, Category>();
  for (const c of categories) {
    map.set(c.id, c);
  }
  return map;
}
