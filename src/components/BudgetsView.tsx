import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Budget } from '../types/finance';
import {
  formatCurrency,
  formatMonthLabel,
  formatPercent,
  shiftMonth,
} from '../utils/formatters';
import {
  copyBudgetsFromPreviousMonth,
  deleteBudget,
  upsertBudget,
} from '../services/financeService';
import { Modal } from './Modal';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import {
  CurrencyInput,
  formatCurrencyInput,
  parseCurrencyInput,
} from './CurrencyInput';

export function BudgetsView() {
  const { user, budgets, categories, transactions, categoryMap, selectedMonth } =
    useFinance();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [limitAmount, setLimitAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [expandedBudgetIds, setExpandedBudgetIds] = useState<Set<string>>(
    new Set()
  );
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const [budgetToDelete, setBudgetToDelete] = useState<{
    id: string;
    label: string;
  } | null>(null);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );

  const monthBudgets = useMemo(
    () => budgets.filter((b) => b.month === selectedMonth),
    [budgets, selectedMonth]
  );

  const prevMonthKey = useMemo(
    () => shiftMonth(selectedMonth, -1),
    [selectedMonth]
  );

  const prevMonthBudgets = useMemo(
    () => budgets.filter((b) => b.month === prevMonthKey),
    [budgets, prevMonthKey]
  );

  // Actual spending in selectedMonth by category & by subcategory
  const spendMaps = useMemo(() => {
    const byCat = new Map<string, number>();
    const bySub = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type !== 'expense' || tx.billingMonth !== selectedMonth) continue;
      byCat.set(tx.categoryId, (byCat.get(tx.categoryId) || 0) + tx.amount);
      const subKey = `${tx.categoryId}::${tx.subcategoryId}`;
      bySub.set(subKey, (bySub.get(subKey) || 0) + tx.amount);
    }
    return { byCat, bySub };
  }, [transactions, selectedMonth]);

  const enrichedBudgets = useMemo(() => {
    return monthBudgets
      .map((b) => {
        const cat = categoryMap.get(b.categoryId);
        const sub = b.subcategoryId
          ? cat?.subcategories.find((s) => s.id === b.subcategoryId)
          : null;
        const spent = b.subcategoryId
          ? spendMaps.bySub.get(`${b.categoryId}::${b.subcategoryId}`) || 0
          : spendMaps.byCat.get(b.categoryId) || 0;
        const pct = b.limitAmount > 0 ? (spent / b.limitAmount) * 100 : 0;
        const remaining = b.limitAmount - spent;
        const status: 'ok' | 'warning' | 'over' =
          pct > 100 ? 'over' : pct >= 80 ? 'warning' : 'ok';
        return { budget: b, cat, sub, spent, pct, remaining, status };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [monthBudgets, categoryMap, spendMaps]);

  const summary = useMemo(() => {
    const catLevelIds = new Set(
      monthBudgets.filter((b) => !b.subcategoryId).map((b) => b.categoryId)
    );
    let totalPlanned = 0;
    let totalSpentInPlanned = 0;
    for (const item of enrichedBudgets) {
      if (item.budget.subcategoryId && catLevelIds.has(item.budget.categoryId)) {
        continue;
      }
      totalPlanned += item.budget.limitAmount;
      totalSpentInPlanned += item.spent;
    }
    const pct = totalPlanned > 0 ? (totalSpentInPlanned / totalPlanned) * 100 : 0;
    return {
      totalPlanned,
      totalSpentInPlanned,
      remaining: totalPlanned - totalSpentInPlanned,
      pct,
    };
  }, [monthBudgets, enrichedBudgets]);

  const selectedFormCategory = useMemo(
    () => expenseCategories.find((c) => c.id === categoryId) ?? null,
    [expenseCategories, categoryId]
  );

  const openCreateModal = () => {
    setEditingBudget(null);
    setCategoryId(expenseCategories[0]?.id || '');
    setSubcategoryId('');
    setLimitAmount('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (b: Budget) => {
    setEditingBudget(b);
    setCategoryId(b.categoryId);
    setSubcategoryId(b.subcategoryId || '');
    setLimitAmount(formatCurrencyInput(b.limitAmount));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);

    const parsed = parseCurrencyInput(limitAmount);
    if (!categoryId) {
      setFormError('Selecione uma categoria de despesa.');
      return;
    }
    if (Number.isNaN(parsed) || parsed <= 0) {
      setFormError('Informe um limite mensal maior que zero.');
      return;
    }

    const duplicate = !editingBudget
      ? monthBudgets.find(
          (b) => b.categoryId === categoryId && b.subcategoryId === subcategoryId
        )
      : null;

    setSaving(true);
    try {
      await upsertBudget(
        user.uid,
        editingBudget?.id || duplicate?.id || null,
        {
          month: selectedMonth,
          categoryId,
          subcategoryId,
          limitAmount: parsed,
        }
      );
      setModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Erro ao salvar o orçamento.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPrevious = async () => {
    if (!user) return;
    const copied = await copyBudgetsFromPreviousMonth(
      user.uid,
      selectedMonth,
      prevMonthBudgets,
      monthBudgets,
      new Set(categories.map((c) => c.id))
    );
    setCopyMessage(
      copied > 0
        ? `${copied} orçamento(s) copiado(s) de ${formatMonthLabel(prevMonthKey)}.`
        : 'Todos os orçamentos do mês anterior já existem neste mês.'
    );
    window.setTimeout(() => setCopyMessage(null), 4000);
  };

  const toggleExpand = (id: string) => {
    setExpandedBudgetIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      {/* Budget Summary Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total orçado ({formatMonthLabel(selectedMonth)})
          </span>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(summary.totalPlanned)}
          </p>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Realizado nas categorias orçadas
          </span>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(summary.totalSpentInPlanned)}
          </p>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {summary.remaining >= 0 ? 'Margem disponível' : 'Valor excedido'}
          </span>
          <p
            className={`mt-1 text-xl font-bold font-mono tabular-nums ${
              summary.remaining >= 0
                ? 'text-green-700 dark:text-emerald-400'
                : 'text-red-700 dark:text-rose-400'
            }`}
          >
            {formatCurrency(Math.abs(summary.remaining))}
          </p>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Consumo geral do orçamento
          </span>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatPercent(summary.pct)}
          </p>
        </div>
      </div>

      {/* Actions Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Limites por categoria e subcategoria
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Clique em um orçamento de categoria para expandir os gastos detalhados por subcategoria.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {prevMonthBudgets.length > 0 && (
            <button
              type="button"
              onClick={handleCopyPrevious}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copiar de {formatMonthLabel(prevMonthKey).split(' ')[0]}</span>
            </button>
          )}
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Definir orçamento</span>
          </button>
        </div>
      </div>

      {copyMessage && (
        <p className="text-xs font-medium text-teal-800 dark:text-teal-300">
          {copyMessage}
        </p>
      )}

      {/* Budgets List */}
      {enrichedBudgets.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Nenhum orçamento definido para {formatMonthLabel(selectedMonth)}
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Defina tetos de gasto por categoria ou por subcategoria específica para
            acompanhar o consumo mensal em tempo real.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer"
          >
            Definir primeiro orçamento
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
          {enrichedBudgets.map(({ budget, cat, sub, spent, pct, remaining, status }) => {
            const isCategoryWide = !budget.subcategoryId;
            const isExpanded = expandedBudgetIds.has(budget.id);
            const barWidth = Math.min(100, pct);
            const label = `${cat?.name || 'Categoria removida'}${
              sub ? ` / ${sub.name}` : ''
            }`;

            return (
              <div key={budget.id} className="p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {isCategoryWide ? (
                      <button
                        type="button"
                        onClick={() => toggleExpand(budget.id)}
                        aria-label={
                          isExpanded
                            ? 'Ocultar subcategorias'
                            : 'Expandir subcategorias'
                        }
                        className="mt-0.5 p-1 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer shrink-0"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </button>
                    ) : (
                      <span className="w-6 shrink-0" aria-hidden="true" />
                    )}

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: cat?.color || '#475569' }}
                          aria-hidden="true"
                        />
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {label}
                        </h3>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {isCategoryWide
                          ? 'Orçamento da categoria inteira'
                          : 'Orçamento focado em subcategoria'}
                        {' · '}
                        <span
                          className={
                            status === 'over'
                              ? 'font-medium text-red-700 dark:text-rose-400'
                              : status === 'warning'
                              ? 'font-medium text-amber-700 dark:text-amber-400'
                              : 'font-medium text-green-700 dark:text-emerald-400'
                          }
                        >
                          {status === 'over'
                            ? `Limite excedido em ${formatCurrency(Math.abs(remaining))}`
                            : status === 'warning'
                            ? `Atenção — restam ${formatCurrency(remaining)}`
                            : `Dentro do limite — restam ${formatCurrency(remaining)}`}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pl-9 sm:pl-0">
                    <div className="text-left sm:text-right font-mono tabular-nums">
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {formatCurrency(spent)}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {' '}
                        / {formatCurrency(budget.limitAmount)} ({formatPercent(pct)})
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(budget)}
                        aria-label="Editar orçamento"
                        className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setBudgetToDelete({ id: budget.id, label })
                        }
                        aria-label={`Excluir orçamento ${label}`}
                        className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-3 pl-9">
                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        status === 'over'
                          ? 'bg-red-600 dark:bg-rose-500'
                          : status === 'warning'
                          ? 'bg-amber-600 dark:bg-amber-500'
                          : 'bg-teal-700 dark:bg-teal-500'
                      }`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>

                {/* Expanded Subcategory Breakdown */}
                {isCategoryWide && isExpanded && cat && (
                  <div className="mt-4 pl-9 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Consumo por subcategoria em {formatMonthLabel(selectedMonth)}
                    </p>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {cat.subcategories.map((subItem) => {
                        const subSpent =
                          spendMaps.bySub.get(`${cat.id}::${subItem.id}`) || 0;
                        const shareOfLimit =
                          budget.limitAmount > 0
                            ? (subSpent / budget.limitAmount) * 100
                            : 0;
                        return (
                          <div
                            key={subItem.id}
                            className="py-2 flex items-center justify-between gap-4 text-xs"
                          >
                            <span className="text-slate-700 dark:text-slate-300">
                              {subItem.name}
                            </span>
                            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                                {formatCurrency(subSpent)}
                              </strong>{' '}
                              <span className="text-slate-400 dark:text-slate-500">
                                ({shareOfLimit.toFixed(0)}% do teto)
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Budget Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingBudget ? 'Ajustar orçamento mensal' : 'Definir orçamento mensal'}
        subtitle={`Referência: ${formatMonthLabel(selectedMonth)}`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Categoria de despesa
            </label>
            <select
              required
              disabled={Boolean(editingBudget)}
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setSubcategoryId('');
              }}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none disabled:bg-slate-50 dark:disabled:bg-slate-800/60"
            >
              {expenseCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Escopo da subcategoria
            </label>
            <select
              disabled={Boolean(editingBudget) || !selectedFormCategory}
              value={subcategoryId}
              onChange={(e) => setSubcategoryId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none disabled:bg-slate-50 dark:disabled:bg-slate-800/60"
            >
              <option value="">Categoria inteira (todas as subcategorias)</option>
              {selectedFormCategory?.subcategories.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  Apenas subcategoria: {sub.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Limite mensal (R$)
            </label>
            <CurrencyInput
              required
              value={limitAmount}
              onChange={setLimitAmount}
              placeholder="1.500,00"
              ariaLabel="Limite mensal em reais"
            />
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
              {saving ? 'Salvando...' : 'Salvar orçamento'}
            </button>
          </div>
        </form>
      </Modal>

      <DeleteConfirmModal
        open={Boolean(budgetToDelete)}
        onClose={() => setBudgetToDelete(null)}
        title="Excluir orçamento mensal"
        itemName={budgetToDelete?.label}
        description={`O teto mensal definido para ${formatMonthLabel(selectedMonth)} será removido permanentemente.`}
        onConfirm={async () => {
          if (!user || !budgetToDelete) return;
          await deleteBudget(user.uid, budgetToDelete.id);
        }}
      />
    </div>
  );
}
