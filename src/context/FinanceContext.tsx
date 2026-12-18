import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  Budget,
  Category,
  CreditCard,
  Goal,
  NavSection,
  Transaction,
} from '../types/finance';
import { getCurrentMonthKey } from '../utils/formatters';
import {
  ensureUserRootAndDefaults,
  seedSampleFinancialData,
} from '../services/financeService';

interface FinanceContextValue {
  user: User | null;
  authLoading: boolean;
  dataLoading: boolean;
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;
  categories: Category[];
  creditCards: CreditCard[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: Goal[];
  categoryMap: Map<string, Category>;
  cardMap: Map<string, CreditCard>;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  loadSampleData: () => Promise<void>;
  seedingSample: boolean;
  authError: string | null;
  theme: 'light' | 'dark';
  isDark: boolean;
  toggleTheme: () => void;
}

const THEME_STORAGE_KEY = 'vertice-theme';

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
  } catch {
    // Ignore storage errors
  }
  return 'light';
}

const FinanceContext = createContext<FinanceContextValue | undefined>(undefined);

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [seedingSample, setSeedingSample] = useState(false);

  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey());
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);

  const isDark = theme === 'dark';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme, isDark]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const [categories, setCategories] = useState<Category[]>([]);
  const [creditCards, setCreditCards] = useState<CreditCard[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
      if (currentUser) {
        try {
          await ensureUserRootAndDefaults(
            currentUser.uid,
            currentUser.displayName || currentUser.email?.split('@')[0] || 'Usuário'
          );
        } catch (err) {
          console.error('Failed to ensure user root:', err);
        }
      } else {
        setCategories([]);
        setCreditCards([]);
        setTransactions([]);
        setBudgets([]);
        setGoals([]);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) {
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    let readyCount = 0;
    const markReady = () => {
      readyCount += 1;
      if (readyCount >= 5) {
        setDataLoading(false);
      }
    };

    const uid = user.uid;

    const catPath = `users/${uid}/categories`;
    const unsubCategories = onSnapshot(
      query(collection(db, catPath), where('userId', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
        setCategories(list);
        markReady();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, catPath)
    );

    const cardPath = `users/${uid}/creditCards`;
    const unsubCards = onSnapshot(
      query(collection(db, cardPath), where('userId', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CreditCard, 'id'>) }))
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
        setCreditCards(list);
        markReady();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, cardPath)
    );

    const txPath = `users/${uid}/transactions`;
    const unsubTransactions = onSnapshot(
      query(collection(db, txPath), where('userId', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Transaction, 'id'>) }))
          .sort((a, b) => {
            if (b.date !== a.date) return b.date.localeCompare(a.date);
            return a.description.localeCompare(b.description, 'pt-BR');
          });
        setTransactions(list);
        markReady();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, txPath)
    );

    const budgetPath = `users/${uid}/budgets`;
    const unsubBudgets = onSnapshot(
      query(collection(db, budgetPath), where('userId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Budget, 'id'>),
        }));
        setBudgets(list);
        markReady();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, budgetPath)
    );

    const goalPath = `users/${uid}/goals`;
    const unsubGoals = onSnapshot(
      query(collection(db, goalPath), where('userId', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Goal, 'id'>) }))
          .sort((a, b) => {
            if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
            return a.targetDate.localeCompare(b.targetDate);
          });
        setGoals(list);
        markReady();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, goalPath)
    );

    return () => {
      unsubCategories();
      unsubCards();
      unsubTransactions();
      unsubBudgets();
      unsubGoals();
    };
  }, [user]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const cardMap = useMemo(() => {
    const map = new Map<string, CreditCard>();
    for (const c of creditCards) map.set(c.id, c);
    return map;
  }, [creditCards]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Não foi possível concluir o login.';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError('Falha ao autenticar com o Google. Verifique pop-ups e tente novamente.');
      }
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  const loadSampleData = async () => {
    if (!user || seedingSample) return;
    setSeedingSample(true);
    try {
      await ensureUserRootAndDefaults(
        user.uid,
        user.displayName || user.email?.split('@')[0] || 'Usuário'
      );
      await seedSampleFinancialData(
        user.uid,
        new Set(categories.map((c) => c.id))
      );
    } finally {
      setSeedingSample(false);
    }
  };

  const value: FinanceContextValue = {
    user,
    authLoading,
    dataLoading,
    selectedMonth,
    setSelectedMonth,
    activeSection,
    setActiveSection,
    categories,
    creditCards,
    transactions,
    budgets,
    goals,
    categoryMap,
    cardMap,
    signInWithGoogle,
    logout,
    loadSampleData,
    seedingSample,
    authError,
    theme,
    isDark,
    toggleTheme,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) {
    throw new Error('useFinance deve ser utilizado dentro de FinanceProvider');
  }
  return ctx;
}
