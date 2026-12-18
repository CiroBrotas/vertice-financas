import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard as CreditCardIcon,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  CARD_THEME_STYLES,
  CardBrand,
  CardTheme,
  CreditCard,
  Transaction,
} from '../types/finance';
import {
  formatCurrency,
  formatDateShort,
  formatMonthLabel,
  formatPercent,
} from '../utils/formatters';
import {
  createCreditCard,
  deleteCreditCard,
  markCardInvoicePaid,
  updateCreditCard,
} from '../services/financeService';
import { Modal } from './Modal';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import { DeleteTransactionModal } from './DeleteTransactionModal';
import {
  CurrencyInput,
  formatCurrencyInput,
  parseCurrencyInput,
} from './CurrencyInput';

interface CreditCardsViewProps {
  onNewCardPurchase: (cardId: string) => void;
  onEditTransaction: (tx: Transaction) => void;
}

const BRANDS: CardBrand[] = ['Mastercard', 'Visa', 'Elo', 'Amex', 'Outro'];
const THEMES: CardTheme[] = ['obsidian', 'emerald', 'navy', 'slate', 'burgundy'];

export function CreditCardsView({
  onNewCardPurchase,
  onEditTransaction,
}: CreditCardsViewProps) {
  const { user, creditCards, transactions, categoryMap, selectedMonth } =
    useFinance();

  const [selectedCardId, setSelectedCardId] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null);
  const [cardToDelete, setCardToDelete] = useState<CreditCard | null>(null);
  const [payingInvoice, setPayingInvoice] = useState(false);
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);

  // Card form state
  const [name, setName] = useState('');
  const [brand, setBrand] = useState<CardBrand>('Mastercard');
  const [lastFour, setLastFour] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [closingDay, setClosingDay] = useState('25');
  const [dueDay, setDueDay] = useState('5');
  const [theme, setTheme] = useState<CardTheme>('obsidian');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const activeCardId = useMemo(() => {
    if (selectedCardId && creditCards.some((c) => c.id === selectedCardId)) {
      return selectedCardId;
    }
    return creditCards[0]?.id || '';
  }, [selectedCardId, creditCards]);

  const activeCard = useMemo(
    () => creditCards.find((c) => c.id === activeCardId) ?? null,
    [creditCards, activeCardId]
  );

  // Compute utilization and selected month invoice per card
  const cardMetrics = useMemo(() => {
    const map = new Map<
      string,
      {
        committedTotal: number;
        monthInvoiceTotal: number;
        monthPendingTotal: number;
        monthTransactions: Transaction[];
      }
    >();

    for (const card of creditCards) {
      map.set(card.id, {
        committedTotal: 0,
        monthInvoiceTotal: 0,
        monthPendingTotal: 0,
        monthTransactions: [],
      });
    }

    for (const tx of transactions) {
      if (tx.paymentMethod !== 'credit_card' || !tx.creditCardId) continue;
      const entry = map.get(tx.creditCardId);
      if (!entry) continue;

      if (tx.status === 'pending') {
        entry.committedTotal += tx.amount;
      }
      if (tx.billingMonth === selectedMonth) {
        entry.monthInvoiceTotal += tx.amount;
        if (tx.status === 'pending') {
          entry.monthPendingTotal += tx.amount;
        }
        entry.monthTransactions.push(tx);
      }
    }

    return map;
  }, [creditCards, transactions, selectedMonth]);

  const consolidated = useMemo(() => {
    let totalLimit = 0;
    let totalCommitted = 0;
    let totalMonthInvoice = 0;
    for (const card of creditCards) {
      totalLimit += card.creditLimit;
      const m = cardMetrics.get(card.id);
      if (m) {
        totalCommitted += m.committedTotal;
        totalMonthInvoice += m.monthInvoiceTotal;
      }
    }
    return {
      totalLimit,
      totalCommitted,
      available: Math.max(0, totalLimit - totalCommitted),
      totalMonthInvoice,
      utilizationPct: totalLimit > 0 ? (totalCommitted / totalLimit) * 100 : 0,
    };
  }, [creditCards, cardMetrics]);

  const activeCardStats = activeCard ? cardMetrics.get(activeCard.id) : null;

  const invoiceByCategory = useMemo(() => {
    if (!activeCardStats) return [];
    const totals = new Map<string, { name: string; color: string; amount: number }>();
    for (const tx of activeCardStats.monthTransactions) {
      const cat = categoryMap.get(tx.categoryId);
      const sub = cat?.subcategories.find((s) => s.id === tx.subcategoryId);
      const key = `${tx.categoryId}::${tx.subcategoryId}`;
      const label = `${cat?.name || 'Sem categoria'} / ${sub?.name || 'Sem subcategoria'}`;
      const existing = totals.get(key);
      if (existing) {
        existing.amount += tx.amount;
      } else {
        totals.set(key, {
          name: label,
          color: cat?.color || '#475569',
          amount: tx.amount,
        });
      }
    }
    return Array.from(totals.values()).sort((a, b) => b.amount - a.amount);
  }, [activeCardStats, categoryMap]);

  const openCreateModal = () => {
    setEditingCard(null);
    setName('');
    setBrand('Mastercard');
    setLastFour('');
    setCreditLimit('');
    setClosingDay('25');
    setDueDay('5');
    setTheme('obsidian');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (card: CreditCard) => {
    setEditingCard(card);
    setName(card.name);
    setBrand(card.brand);
    setLastFour(card.lastFour);
    setCreditLimit(formatCurrencyInput(card.creditLimit));
    setClosingDay(String(card.closingDay));
    setDueDay(String(card.dueDay));
    setTheme(card.theme);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);

    const parsedLimit = parseCurrencyInput(creditLimit);
    const cleanFour = lastFour.replace(/\D/g, '');
    if (!name.trim()) {
      setFormError('Informe o nome do cartão.');
      return;
    }
    if (cleanFour.length !== 4) {
      setFormError('Informe os 4 últimos dígitos numéricos do cartão.');
      return;
    }
    if (Number.isNaN(parsedLimit) || parsedLimit <= 0) {
      setFormError('Informe um limite total válido.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        brand,
        lastFour: cleanFour,
        creditLimit: parsedLimit,
        closingDay: Number(closingDay) || 25,
        dueDay: Number(dueDay) || 5,
        theme,
      };
      if (editingCard) {
        await updateCreditCard(user.uid, editingCard.id, payload);
      } else {
        await createCreditCard(user.uid, payload);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Não foi possível salvar o cartão.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePayInvoice = async () => {
    if (!user || !activeCardStats) return;
    const pendingTxs = activeCardStats.monthTransactions.filter(
      (t) => t.status === 'pending'
    );
    if (pendingTxs.length === 0) return;
    setPayingInvoice(true);
    try {
      await markCardInvoicePaid(user.uid, pendingTxs);
    } finally {
      setPayingInvoice(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Consolidated Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Faturas em {formatMonthLabel(selectedMonth)}
          </span>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(consolidated.totalMonthInvoice)}
          </p>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Limite comprometido (faturas abertas)
          </span>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(consolidated.totalCommitted)}
          </p>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Limite disponível total
          </span>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-green-700 dark:text-emerald-400">
            {formatCurrency(consolidated.available)}
          </p>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Uso do limite consolidado
          </span>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatPercent(consolidated.utilizationPct)}
          </p>
        </div>
      </div>

      {/* Section Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Seus cartões
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Selecione um cartão para detalhar a fatura mensal por categoria e subcategoria.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Novo cartão</span>
        </button>
      </div>

      {creditCards.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <CreditCardIcon
            className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto"
            aria-hidden="true"
          />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
            Nenhum cartão de crédito cadastrado
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Cadastre seus cartões para controlar limite disponível, dia de fechamento,
            parcelamentos e o fechamento mensal de cada fatura.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer"
          >
            Cadastrar primeiro cartão
          </button>
        </div>
      ) : (
        <>
          {/* Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {creditCards.map((card) => {
              const metrics = cardMetrics.get(card.id);
              const committed = metrics?.committedTotal || 0;
              const monthTotal = metrics?.monthInvoiceTotal || 0;
              const available = Math.max(0, card.creditLimit - committed);
              const pct = Math.min(100, (committed / card.creditLimit) * 100);
              const style = CARD_THEME_STYLES[card.theme] || CARD_THEME_STYLES.obsidian;
              const isSelected = card.id === activeCardId;

              return (
                <div
                  key={card.id}
                  onClick={() => setSelectedCardId(card.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedCardId(card.id);
                    }
                  }}
                  className={`bg-white dark:bg-slate-900 rounded-xl border transition-colors cursor-pointer overflow-hidden ${
                    isSelected
                      ? 'border-teal-700 dark:border-teal-500 ring-1 ring-teal-700 dark:ring-teal-500'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  {/* Visual Card Header */}
                  <div className={`p-5 ${style.bg}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className={`text-xs font-medium ${style.accent}`}>
                          {card.brand}
                        </p>
                        <h3 className="mt-0.5 text-base font-bold tracking-tight truncate">
                          {card.name}
                        </h3>
                      </div>
                      {/* Minimalist SVG Chip */}
                      <svg
                        width="32"
                        height="24"
                        viewBox="0 0 32 24"
                        fill="none"
                        aria-hidden="true"
                        className="opacity-80 shrink-0"
                      >
                        <rect
                          x="1"
                          y="1"
                          width="30"
                          height="22"
                          rx="4"
                          stroke="currentColor"
                          strokeWidth="1.2"
                        />
                        <path
                          d="M1 9H11M21 9H31M1 15H11M21 15H31M11 1V23M21 1V23"
                          stroke="currentColor"
                          strokeWidth="1"
                        />
                      </svg>
                    </div>

                    <div className="mt-6 flex items-end justify-between">
                      <span className="font-mono text-sm tracking-widest opacity-90">
                        •••• •••• •••• {card.lastFour}
                      </span>
                      <span className={`text-xs ${style.accent}`}>
                        Fecha dia {card.closingDay} · Vence dia {card.dueDay}
                      </span>
                    </div>
                  </div>

                  {/* Card Metrics */}
                  <div className="p-5 space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Fatura de {formatMonthLabel(selectedMonth).split(' ')[0]}
                      </span>
                      <span className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(monthTotal)}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            pct >= 85
                              ? 'bg-red-600 dark:bg-rose-500'
                              : pct >= 60
                              ? 'bg-amber-600 dark:bg-amber-500'
                              : 'bg-teal-700 dark:bg-teal-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span>Disponível: {formatCurrency(available)}</span>
                        <span>Limite: {formatCurrency(card.creditLimit)}</span>
                      </div>
                    </div>

                    <div
                      className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onNewCardPurchase(card.id)}
                        className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        + Lançar compra
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(card)}
                          aria-label={`Editar cartão ${card.name}`}
                          className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCardToDelete(card)}
                          aria-label={`Excluir cartão ${card.name}`}
                          className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/50 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active Card Monthly Invoice Detail */}
          {activeCard && activeCardStats && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Fatura — {activeCard.name} ({formatMonthLabel(selectedMonth)})
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Final •••• {activeCard.lastFour} · Fechamento dia{' '}
                    {activeCard.closingDay} · Vencimento dia {activeCard.dueDay} ·{' '}
                    <span
                      className={
                        activeCardStats.monthPendingTotal > 0
                          ? 'font-medium text-amber-700 dark:text-amber-400'
                          : 'font-medium text-green-700 dark:text-emerald-400'
                      }
                    >
                      {activeCardStats.monthInvoiceTotal === 0
                        ? 'Sem lançamentos nesta fatura'
                        : activeCardStats.monthPendingTotal > 0
                        ? `Em aberto (${formatCurrency(activeCardStats.monthPendingTotal)} pendente)`
                        : 'Fatura quitada'}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => onNewCardPurchase(activeCard.id)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    + Nova compra
                  </button>
                  {activeCardStats.monthPendingTotal > 0 && (
                    <button
                      type="button"
                      onClick={handlePayInvoice}
                      disabled={payingInvoice}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {payingInvoice
                          ? 'Quitando...'
                          : `Quitar fatura (${formatCurrency(activeCardStats.monthPendingTotal)})`}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {activeCardStats.monthTransactions.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  Nenhuma compra registrada na fatura de{' '}
                  {formatMonthLabel(selectedMonth)} para este cartão.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
                  {/* Invoice Items Table */}
                  <div className="lg:col-span-8 overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-5">Compra</th>
                          <th className="py-2.5 px-4">Descrição / Subcategoria</th>
                          <th className="py-2.5 px-4 text-right">Parcela</th>
                          <th className="py-2.5 px-4 text-right">Valor</th>
                          <th className="py-2.5 px-4 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                        {activeCardStats.monthTransactions.map((tx) => {
                          const cat = categoryMap.get(tx.categoryId);
                          const sub = cat?.subcategories.find(
                            (s) => s.id === tx.subcategoryId
                          );
                          return (
                            <tr
                              key={tx.id}
                              onClick={() => onEditTransaction(tx)}
                              className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                            >
                              <td className="py-3 px-5 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {formatDateShort(tx.date)}
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-medium text-slate-900 dark:text-slate-100">
                                  {tx.description}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {cat?.name || 'Sem categoria'} /{' '}
                                  {sub?.name || 'Sem subcategoria'} ·{' '}
                                  <span
                                    className={
                                      tx.status === 'paid'
                                        ? 'text-green-700 dark:text-emerald-400'
                                        : 'text-amber-700 dark:text-amber-400'
                                    }
                                  >
                                    {tx.status === 'paid' ? 'Pago' : 'Em aberto'}
                                  </span>
                                </p>
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {tx.installmentNumber}/{tx.installmentTotal}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                {formatCurrency(tx.amount)}
                              </td>
                              <td
                                className="py-3 px-4 text-right whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => setTxToDelete(tx)}
                                  aria-label={`Excluir ${tx.description}`}
                                  className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/50 rounded-md transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Invoice Subcategory Breakdown */}
                  <div className="lg:col-span-4 p-5 space-y-4">
                    <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Distribuição por categoria / subcategoria
                    </h4>
                    <div className="space-y-3">
                      {invoiceByCategory.map((item) => {
                        const share =
                          activeCardStats.monthInvoiceTotal > 0
                            ? (item.amount / activeCardStats.monthInvoiceTotal) * 100
                            : 0;
                        return (
                          <div key={item.name} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="text-slate-700 dark:text-slate-300 truncate">
                                {item.name}
                              </span>
                              <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 shrink-0">
                                {formatCurrency(item.amount)}
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${share}%`,
                                  backgroundColor: item.color,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Create / Edit Credit Card Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCard ? 'Editar cartão de crédito' : 'Novo cartão de crédito'}
        subtitle="Configure limite e ciclo de fechamento para cálculo automático de faturas."
      >
        <form onSubmit={handleSaveCard} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-8">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nome do cartão
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Nubank Ultravioleta, Itaú Black"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                4 últimos dígitos
              </label>
              <input
                type="text"
                required
                maxLength={4}
                inputMode="numeric"
                value={lastFour}
                onChange={(e) => setLastFour(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4829"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Bandeira
              </label>
              <select
                value={brand}
                onChange={(e) => setBrand(e.target.value as CardBrand)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
              >
                {BRANDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Limite total (R$)
              </label>
              <CurrencyInput
                required
                value={creditLimit}
                onChange={setCreditLimit}
                placeholder="10.000,00"
                ariaLabel="Limite total em reais"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Dia de fechamento (1–31)
              </label>
              <input
                type="number"
                min="1"
                max="31"
                required
                value={closingDay}
                onChange={(e) => setClosingDay(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Dia de vencimento (1–31)
              </label>
              <input
                type="number"
                min="1"
                max="31"
                required
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Visual do cartão
            </label>
            <div className="grid grid-cols-5 gap-2">
              {THEMES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTheme(t)}
                  className={`py-2 px-1 text-[11px] font-medium rounded-lg border transition-all cursor-pointer ${
                    CARD_THEME_STYLES[t].bg
                  } ${
                    theme === t
                      ? 'ring-2 ring-offset-2 ring-teal-700 dark:ring-teal-400 dark:ring-offset-slate-900 border-transparent'
                      : 'border-slate-300 dark:border-slate-700 opacity-85 hover:opacity-100'
                  }`}
                >
                  {CARD_THEME_STYLES[t].label}
                </button>
              ))}
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-red-700 dark:text-rose-400">
              {formError}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              {saving ? 'Salvando...' : editingCard ? 'Salvar cartão' : 'Cadastrar cartão'}
            </button>
          </div>
        </form>
      </Modal>

      <DeleteConfirmModal
        open={Boolean(cardToDelete)}
        onClose={() => setCardToDelete(null)}
        title="Excluir cartão de crédito"
        itemName={
          cardToDelete
            ? `${cardToDelete.name} (•••• ${cardToDelete.lastFour})`
            : undefined
        }
        description="O cartão será removido da lista de cartões. Os lançamentos já registrados continuam salvos no seu extrato."
        onConfirm={async () => {
          if (!user || !cardToDelete) return;
          await deleteCreditCard(user.uid, cardToDelete.id);
        }}
      />

      <DeleteTransactionModal
        transaction={txToDelete}
        onClose={() => setTxToDelete(null)}
      />
    </div>
  );
}
