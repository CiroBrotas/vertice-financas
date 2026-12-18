export type TransactionType = 'expense' | 'income';

export type PaymentMethod = 'debit' | 'pix' | 'cash' | 'transfer' | 'credit_card';

export type TransactionStatus = 'paid' | 'pending';

export type CardBrand = 'Mastercard' | 'Visa' | 'Elo' | 'Amex' | 'Outro';

export type CardTheme = 'obsidian' | 'emerald' | 'navy' | 'slate' | 'burgundy';

export type GoalStatus = 'active' | 'completed';

export type NavSection =
  | 'overview'
  | 'transactions'
  | 'cards'
  | 'budgets'
  | 'goals'
  | 'categories';

export interface Subcategory {
  id: string;
  name: string;
}

export interface Category {
  id: string;
  userId: string;
  name: string;
  type: TransactionType;
  color: string;
  subcategories: Subcategory[];
}

export interface CreditCard {
  id: string;
  userId: string;
  name: string;
  brand: CardBrand;
  lastFour: string;
  creditLimit: number;
  closingDay: number;
  dueDay: number;
  theme: CardTheme;
}

export interface Transaction {
  id: string;
  userId: string;
  description: string;
  amount: number;
  type: TransactionType;
  date: string; // YYYY-MM-DD
  billingMonth: string; // YYYY-MM
  categoryId: string;
  subcategoryId: string;
  paymentMethod: PaymentMethod;
  creditCardId: string;
  installmentGroupId: string;
  installmentNumber: number;
  installmentTotal: number;
  status: TransactionStatus;
  notes: string;
}

export interface Budget {
  id: string;
  userId: string;
  month: string; // YYYY-MM
  categoryId: string;
  subcategoryId: string; // "" for entire category
  limitAmount: number;
}

export interface Goal {
  id: string;
  userId: string;
  name: string;
  categoryLabel: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string; // YYYY-MM-DD
  status: GoalStatus;
  notes: string;
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  debit: 'Débito',
  pix: 'PIX',
  cash: 'Dinheiro',
  transfer: 'Transferência',
  credit_card: 'Cartão de Crédito',
};

export const CARD_THEME_STYLES: Record<
  CardTheme,
  { label: string; bg: string; accent: string }
> = {
  obsidian: {
    label: 'Obsidiana',
    bg: 'bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 text-white',
    accent: 'text-slate-300',
  },
  emerald: {
    label: 'Esmeralda',
    bg: 'bg-gradient-to-br from-teal-900 via-emerald-900 to-slate-900 text-white',
    accent: 'text-teal-200',
  },
  navy: {
    label: 'Marinho',
    bg: 'bg-gradient-to-br from-blue-950 via-indigo-950 to-slate-900 text-white',
    accent: 'text-blue-200',
  },
  slate: {
    label: 'Grafite',
    bg: 'bg-gradient-to-br from-zinc-700 via-zinc-800 to-zinc-900 text-white',
    accent: 'text-zinc-300',
  },
  burgundy: {
    label: 'Borgonha',
    bg: 'bg-gradient-to-br from-rose-950 via-red-950 to-slate-950 text-white',
    accent: 'text-rose-200',
  },
};

export const CATEGORY_COLOR_PALETTE = [
  '#0F766E',
  '#1D4ED8',
  '#B45309',
  '#BE123C',
  '#4338CA',
  '#047857',
  '#7C2D12',
  '#475569',
  '#0369A1',
  '#6D28D9',
];
