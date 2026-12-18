import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Database,
  Plus,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { PAYMENT_METHOD_LABELS, Transaction } from '../types/finance';
import {
  formatCurrency,
  formatDateShort,
  formatMonthLabel,
  formatPercent,
  formatShortMonth,
  shiftMonth,
} from '../utils/formatters';

interface OverviewViewProps {
  onNewTransaction: () => void;
  onEditTransaction: (tx: Transaction) => void;
}

export function OverviewView({
  onNewTransaction,
  onEditTransaction,
}: OverviewViewProps) {
  const {
    transactions,
    creditCards,
    budgets,
    goals,
    categoryMap,
    cardMap,
    selectedMonth,
    setActiveSection,
    loadSampleData,
    seedingSample,
    isDark,
  } = useFinance();

  const [expandedCategoryId, setExpandedCategoryId] = useState<string | null>(
    null
  );

  const isBrandNewWorkspace =
    transactions.length === 0 &&
    creditCards.length === 0 &&
    budgets.length === 0 &&
    goals.length === 0;

  // Monthly KPI calculations
  const monthStats = useMemo(() => {
    let income = 0;
    let expense = 0;
    let cardInvoice = 0;
    let totalCardCommitted = 0;

    for (const tx of transactions) {
      if (tx.paymentMethod === 'credit_card' && tx.status === 'pending') {
        totalCardCommitted += tx.amount;
      }
      if (tx.billingMonth !== selectedMonth) continue;
      if (tx.type === 'income') {
        income += tx.amount;
      } else {
        expense += tx.amount;
        if (tx.paymentMethod === 'credit_card') {
          cardInvoice += tx.amount;
        }
      }
    }

    const totalCardLimit = creditCards.reduce((acc, c) => acc + c.creditLimit, 0);
    const limitPct =
      totalCardLimit > 0 ? (totalCardCommitted / totalCardLimit) * 100 : 0;

    return {
      income,
      expense,
      balance: income - expense,
      cardInvoice,
      limitPct,
      savingsRate: income > 0 ? ((income - expense) / income) * 100 : 0,
    };
  }, [transactions, creditCards, selectedMonth]);

  // 6-month trend data ending at selectedMonth
  const sixMonthData = useMemo(() => {
    const months: string[] = [];
    for (let offset = -5; offset <= 0; offset++) {
      months.push(shiftMonth(selectedMonth, offset));
    }

    const sums = new Map<string, { receitas: number; despesas: number }>();
    for (const m of months) {
      sums.set(m, { receitas: 0, despesas: 0 });
    }

    for (const tx of transactions) {
      const bucket = sums.get(tx.billingMonth);
      if (!bucket) continue;
      if (tx.type === 'income') bucket.receitas += tx.amount;
      else bucket.despesas += tx.amount;
    }

    return months.map((m) => ({
      monthKey: m,
      label: formatShortMonth(m),
      receitas: Math.round((sums.get(m)?.receitas || 0) * 100) / 100,
      despesas: Math.round((sums.get(m)?.despesas || 0) * 100) / 100,
    }));
  }, [transactions, selectedMonth]);

  // Expense breakdown by Category -> Subcategories
  const categoryBreakdown = useMemo(() => {
    const catTotals = new Map<
      string,
      {
        categoryId: string;
        name: string;
        color: string;
        total: number;
        subs: Map<string, { id: string; name: string; total: number }>;
      }
    >();

    for (const tx of transactions) {
      if (tx.type !== 'expense' || tx.billingMonth !== selectedMonth) continue;
      const cat = categoryMap.get(tx.categoryId);
      const sub = cat?.subcategories.find((s) => s.id === tx.subcategoryId);

      let entry = catTotals.get(tx.categoryId);
      if (!entry) {
        entry = {
          categoryId: tx.categoryId,
          name: cat?.name || 'Outros',
          color: cat?.color || '#475569',
          total: 0,
          subs: new Map(),
        };
        catTotals.set(tx.categoryId, entry);
      }
      entry.total += tx.amount;

      const subKey = tx.subcategoryId;
      const existingSub = entry.subs.get(subKey);
      if (existingSub) {
        existingSub.total += tx.amount;
      } else {
        entry.subs.set(subKey, {
          id: subKey,
          name: sub?.name || 'Subcategoria',
          total: tx.amount,
        });
      }
    }

    return Array.from(catTotals.values())
      .map((entry) => ({
        ...entry,
        subList: Array.from(entry.subs.values()).sort((a, b) => b.total - a.total),
      }))
      .sort((a, b) => b.total - a.total);
  }, [transactions, selectedMonth, categoryMap]);

  // Budget Watch (top 5 by utilization)
  const budgetWatch = useMemo(() => {
    const monthBudgets = budgets.filter((b) => b.month === selectedMonth);
    const byCat = new Map<string, number>();
    const bySub = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type !== 'expense' || tx.billingMonth !== selectedMonth) continue;
      byCat.set(tx.categoryId, (byCat.get(tx.categoryId) || 0) + tx.amount);
      bySub.set(
        `${tx.categoryId}::${tx.subcategoryId}`,
        (bySub.get(`${tx.categoryId}::${tx.subcategoryId}`) || 0) + tx.amount
      );
    }

    return monthBudgets
      .map((b) => {
        const cat = categoryMap.get(b.categoryId);
        const sub = b.subcategoryId
          ? cat?.subcategories.find((s) => s.id === b.subcategoryId)
          : null;
        const spent = b.subcategoryId
          ? bySub.get(`${b.categoryId}::${b.subcategoryId}`) || 0
          : byCat.get(b.categoryId) || 0;
        const pct = b.limitAmount > 0 ? (spent / b.limitAmount) * 100 : 0;
        return {
          id: b.id,
          label: sub ? `${cat?.name || ''} / ${sub.name}` : cat?.name || 'Categoria',
          spent,
          limit: b.limitAmount,
          pct,
        };
      })
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 5);
  }, [budgets, transactions, selectedMonth, categoryMap]);

  // Recent transactions for selectedMonth
  const recentMonthTransactions = useMemo(
    () =>
      transactions
        .filter((tx) => tx.billingMonth === selectedMonth)
        .slice(0, 6),
    [transactions, selectedMonth]
  );

  const activeGoals = useMemo(
    () => goals.filter((g) => g.status === 'active').slice(0, 4),
    [goals]
  );

  return (
    <div className="space-y-6">
      {/* First-Time Workspace Onboarding Helper */}
      {isBrandNewWorkspace && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Suas categorias e subcategorias padrão já estão prontas
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Comece registrando seu primeiro lançamento mensal ou carregue um
              conjunto de dados de exemplo (cartões, parcelas, orçamentos e objetivos)
              para explorar todo o painel.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={loadSampleData}
              disabled={seedingSample}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Database className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
              <span>
                {seedingSample ? 'Carregando exemplo...' : 'Carregar dados de exemplo'}
              </span>
            </button>
            <button
              type="button"
              onClick={onNewTransaction}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Primeiro lançamento</span>
            </button>
          </div>
        </div>
      )}

      {/* 4-Column Flat KPI Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-6">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Receitas do mês
          </span>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-green-700 dark:text-emerald-400">
            {formatCurrency(monthStats.income)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Competência {formatMonthLabel(selectedMonth)}
          </p>
        </div>

        <div className="p-6">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Despesas do mês
          </span>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(monthStats.expense)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Inclui faturas de cartão do mês
          </p>
        </div>

        <div className="p-6">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Saldo mensal
          </span>
          <p
            className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
              monthStats.balance >= 0
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-red-700 dark:text-rose-400'
            }`}
          >
            {formatCurrency(monthStats.balance)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {monthStats.income > 0 ? (
              <span
                className={
                  monthStats.balance >= 0
                    ? 'text-green-700 dark:text-emerald-400 font-medium'
                    : 'text-red-700 dark:text-rose-400 font-medium'
                }
              >
                {monthStats.balance >= 0 ? 'Superávit' : 'Déficit'} ·{' '}
                {formatPercent(Math.abs(monthStats.savingsRate))} da receita
              </span>
            ) : (
              'Aguardando receitas do mês'
            )}
          </p>
        </div>

        <div className="p-6">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Faturas de cartão no mês
          </span>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(monthStats.cardInvoice)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {creditCards.length > 0
              ? `${formatPercent(monthStats.limitPct)} do limite total em aberto`
              : 'Nenhum cartão cadastrado'}
          </p>
        </div>
      </div>

      {/* Primary Analytical Row: 6-Month Cashflow + Category/Subcategory Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* 6-Month Cashflow Chart */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Fluxo dos últimos 6 meses
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Comparativo mensal entre receitas e despesas totais
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs bg-teal-700 dark:bg-teal-500"
                  aria-hidden="true"
                />
                Receitas
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs bg-slate-700 dark:bg-slate-400"
                  aria-hidden="true"
                />
                Despesas
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-[260px] w-full">
            <ResponsiveContainer width="100%" height={270}>
              <BarChart
                data={sixMonthData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                barGap={6}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={isDark ? '#1E293B' : '#E2E8F0'}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12 }}
                  axisLine={{ stroke: isDark ? '#1E293B' : '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val: number) =>
                    val >= 1000 ? `R$${(val / 1000).toFixed(0)}k` : `R$${val}`
                  }
                  width={56}
                />
                <Tooltip
                  cursor={{ fill: isDark ? '#1E293B' : '#F1F5F9' }}
                  contentStyle={{
                    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                    border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                    boxShadow: isDark
                      ? '0 4px 12px rgba(0, 0, 0, 0.4)'
                      : '0 4px 12px rgba(15, 23, 42, 0.08)',
                  }}
                  labelStyle={{ color: isDark ? '#E2E8F0' : '#0F172A', fontWeight: 600 }}
                  itemStyle={{ color: isDark ? '#CBD5E1' : '#334155' }}
                  formatter={(value: unknown, name: unknown) => [
                    formatCurrency(Number(value) || 0),
                    name === 'receitas' ? 'Receitas' : 'Despesas',
                  ]}
                />
                <Bar
                  dataKey="receitas"
                  fill={isDark ? '#14B8A6' : '#0F766E'}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
                <Bar
                  dataKey="despesas"
                  fill={isDark ? '#94A3B8' : '#334155'}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Expense Breakdown by Category & Subcategory */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Despesas por categoria
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Clique em uma categoria para abrir as subcategorias
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('categories')}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Gerenciar
            </button>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center py-10">
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs">
                Nenhuma despesa lançada em {formatMonthLabel(selectedMonth)}.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto max-h-[290px] pr-1">
              {categoryBreakdown.map((item) => {
                const share =
                  monthStats.expense > 0
                    ? (item.total / monthStats.expense) * 100
                    : 0;
                const isExpanded = expandedCategoryId === item.categoryId;

                return (
                  <div key={item.categoryId} className="py-3 first:pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCategoryId(isExpanded ? null : item.categoryId)
                      }
                      className="w-full text-left space-y-1.5 cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                          )}
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: item.color }}
                            aria-hidden="true"
                          />
                          <span className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-teal-800 dark:group-hover:text-teal-300 truncate">
                            {item.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums">
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            {share.toFixed(0)}%
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatCurrency(item.total)}
                          </span>
                        </div>
                      </div>
                      <div className="pl-6">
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
                    </button>

                    {isExpanded && (
                      <div className="mt-2.5 pl-6 space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-2">
                        {item.subList.map((sub) => (
                          <div
                            key={sub.id}
                            className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400"
                          >
                            <span className="truncate">{sub.name}</span>
                            <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 shrink-0">
                              {formatCurrency(sub.total)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Secondary Operational Row: Budgets & Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Budgets Snapshot */}
        <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Orçamentos em destaque
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ordenados por maior consumo no mês
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('budgets')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              <span>Ver todos</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {budgetWatch.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6">
              Nenhum orçamento definido para {formatMonthLabel(selectedMonth)}.
            </p>
          ) : (
            <div className="space-y-4">
              {budgetWatch.map((item) => {
                const isOver = item.pct > 100;
                const isWarn = !isOver && item.pct >= 80;
                return (
                  <div key={item.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {item.label}
                      </span>
                      <span className="font-mono tabular-nums shrink-0 text-slate-600 dark:text-slate-400">
                        <strong
                          className={
                            isOver
                              ? 'text-red-700 dark:text-rose-400'
                              : isWarn
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }
                        >
                          {formatCurrency(item.spent)}
                        </strong>{' '}
                        / {formatCurrency(item.limit)} ({formatPercent(item.pct)})
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isOver
                            ? 'bg-red-600 dark:bg-rose-500'
                            : isWarn
                            ? 'bg-amber-600 dark:bg-amber-500'
                            : 'bg-teal-700 dark:bg-teal-500'
                        }`}
                        style={{ width: `${Math.min(100, item.pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Goals Snapshot */}
        <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Objetivos financeiros
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Progresso das metas em andamento
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('goals')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              <span>Gerenciar</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {activeGoals.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6">
              Nenhum objetivo financeiro ativo no momento.
            </p>
          ) : (
            <div className="space-y-4">
              {activeGoals.map((goal) => {
                const pct =
                  goal.targetAmount > 0
                    ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100)
                    : 0;
                return (
                  <div key={goal.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {goal.name}
                      </span>
                      <span className="font-mono tabular-nums shrink-0 text-slate-600 dark:text-slate-400">
                        <strong className="text-slate-900 dark:text-slate-100">
                          {formatCurrency(goal.currentAmount)}
                        </strong>{' '}
                        / {formatCurrency(goal.targetAmount)} ({formatPercent(pct)})
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-teal-700 dark:bg-teal-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recent Transactions Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Lançamentos recentes de {formatMonthLabel(selectedMonth)}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveSection('transactions')}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            <span>Ver extrato completo</span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {recentMonthTransactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Nenhum lançamento registrado neste mês.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-6 whitespace-nowrap">Data</th>
                  <th className="py-2.5 px-4">Descrição</th>
                  <th className="py-2.5 px-4">Categoria / Subcategoria</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Pagamento</th>
                  <th className="py-2.5 px-6 text-right whitespace-nowrap">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {recentMonthTransactions.map((tx) => {
                  const cat = categoryMap.get(tx.categoryId);
                  const sub = cat?.subcategories.find(
                    (s) => s.id === tx.subcategoryId
                  );
                  const card = tx.creditCardId
                    ? cardMap.get(tx.creditCardId)
                    : null;

                  return (
                    <tr
                      key={tx.id}
                      onClick={() => onEditTransaction(tx)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-6 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDateShort(tx.date)}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {tx.description}
                        {tx.installmentTotal > 1 && (
                          <span className="ml-1.5 text-xs font-mono text-slate-500 dark:text-slate-400">
                            ({tx.installmentNumber}/{tx.installmentTotal})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        <span>{cat?.name || 'Sem categoria'}</span>
                        <span aria-hidden="true"> / </span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {sub?.name || 'Sem subcategoria'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {tx.paymentMethod === 'credit_card' && card
                          ? card.name
                          : PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                      </td>
                      <td
                        className={`py-3 px-6 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          tx.type === 'income'
                            ? 'text-green-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '−'}{' '}
                        {formatCurrency(tx.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
