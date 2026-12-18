import { useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  Clock,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  Transaction,
} from '../types/finance';
import {
  formatCurrency,
  formatDateShort,
  formatMonthLabel,
} from '../utils/formatters';
import { toggleTransactionStatus } from '../services/financeService';
import { DeleteTransactionModal } from './DeleteTransactionModal';
import { TransactionsCalendar } from './TransactionsCalendar';

interface TransactionsViewProps {
  onNewTransaction: () => void;
  onEditTransaction: (tx: Transaction) => void;
}

export function TransactionsView({
  onNewTransaction,
  onEditTransaction,
}: TransactionsViewProps) {
  const {
    user,
    transactions,
    categories,
    creditCards,
    categoryMap,
    cardMap,
    selectedMonth,
  } = useFinance();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [subcategoryFilter, setSubcategoryFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending'>('all');
  const [showCalendar, setShowCalendar] = useState(true);
  const [selectedDayFilter, setSelectedDayFilter] = useState<string | null>(null);
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);

  const activeDayFilter =
    selectedDayFilter === 'other_month' ||
    (selectedDayFilter && selectedDayFilter.startsWith(selectedMonth))
      ? selectedDayFilter
      : null;

  const selectedCategoryObj = useMemo(
    () => (categoryFilter !== 'all' ? categoryMap.get(categoryFilter) ?? null : null),
    [categoryFilter, categoryMap]
  );

  const monthTransactions = useMemo(
    () => transactions.filter((tx) => tx.billingMonth === selectedMonth),
    [transactions, selectedMonth]
  );

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monthTransactions.filter((tx) => {
      if (activeDayFilter === 'other_month') {
        if (tx.date.startsWith(selectedMonth)) return false;
      } else if (activeDayFilter) {
        if (tx.date !== activeDayFilter) return false;
      }
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
      if (subcategoryFilter !== 'all' && tx.subcategoryId !== subcategoryFilter) {
        return false;
      }
      if (paymentFilter !== 'all') {
        if (paymentFilter.startsWith('card:')) {
          const cid = paymentFilter.slice(5);
          if (tx.creditCardId !== cid) return false;
        } else if (tx.paymentMethod !== (paymentFilter as PaymentMethod)) {
          return false;
        }
      }
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      if (q) {
        const cat = categoryMap.get(tx.categoryId);
        const sub = cat?.subcategories.find((s) => s.id === tx.subcategoryId);
        const haystack = [
          tx.description,
          tx.notes,
          cat?.name || '',
          sub?.name || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    monthTransactions,
    activeDayFilter,
    selectedMonth,
    typeFilter,
    categoryFilter,
    subcategoryFilter,
    paymentFilter,
    statusFilter,
    search,
    categoryMap,
  ]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filteredTransactions) {
      if (tx.type === 'income') income += tx.amount;
      else expense += tx.amount;
    }
    return { income, expense, net: income - expense };
  }, [filteredTransactions]);

  const handleToggleStatus = async (tx: Transaction) => {
    if (!user) return;
    const next = tx.status === 'paid' ? 'pending' : 'paid';
    await toggleTransactionStatus(user.uid, tx.id, next);
  };

  const handleExportCSV = () => {
    const headers = [
      'Data',
      'Mês Referência',
      'Tipo',
      'Descrição',
      'Categoria',
      'Subcategoria',
      'Forma de Pagamento',
      'Cartão',
      'Parcela',
      'Situação',
      'Valor (BRL)',
      'Observações',
    ];
    const rows = filteredTransactions.map((tx) => {
      const cat = categoryMap.get(tx.categoryId);
      const sub = cat?.subcategories.find((s) => s.id === tx.subcategoryId);
      const card = tx.creditCardId ? cardMap.get(tx.creditCardId) : null;
      return [
        tx.date,
        tx.billingMonth,
        tx.type === 'income' ? 'Receita' : 'Despesa',
        tx.description,
        cat?.name || '',
        sub?.name || '',
        PAYMENT_METHOD_LABELS[tx.paymentMethod],
        card ? `${card.name} (${card.lastFour})` : '',
        tx.installmentTotal > 1 ? `${tx.installmentNumber}/${tx.installmentTotal}` : '1/1',
        tx.status === 'paid' ? 'Pago' : 'Pendente',
        tx.amount.toFixed(2).replace('.', ','),
        tx.notes || '',
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(';');
    });

    const csv = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vertice-lancamentos-${selectedMonth}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const hasActiveFilters =
    search !== '' ||
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    subcategoryFilter !== 'all' ||
    paymentFilter !== 'all' ||
    statusFilter !== 'all' ||
    activeDayFilter !== null;

  return (
    <div className="space-y-6">
      {/* Filtered Totals Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Receitas listadas ({filteredTransactions.filter((t) => t.type === 'income').length})
          </span>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-green-700 dark:text-emerald-400">
            {formatCurrency(summary.income)}
          </p>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Despesas listadas ({filteredTransactions.filter((t) => t.type === 'expense').length})
          </span>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-red-700 dark:text-rose-400">
            {formatCurrency(summary.expense)}
          </p>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Resultado do filtro
          </span>
          <p
            className={`mt-1 text-xl font-bold font-mono tabular-nums ${
              summary.net >= 0
                ? 'text-slate-900 dark:text-slate-100'
                : 'text-red-700 dark:text-rose-400'
            }`}
          >
            {formatCurrency(summary.net)}
          </p>
        </div>
      </div>

      {/* Monthly Calendar */}
      {showCalendar && (
        <TransactionsCalendar
          selectedMonth={selectedMonth}
          transactions={monthTransactions}
          selectedDayFilter={activeDayFilter}
          onSelectDay={setSelectedDayFilter}
        />
      )}

      {/* Filters Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search
              className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por descrição, categoria ou subcategoria..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-950 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0 self-start">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'expense', label: 'Despesas' },
                { id: 'income', label: 'Receitas' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  typeFilter === opt.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowCalendar((prev) => !prev)}
              aria-pressed={showCalendar}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium border rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                showCalendar
                  ? 'text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800'
                  : 'text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showCalendar ? 'Ocultar calendário' : 'Calendário'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              disabled={filteredTransactions.length === 0}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <select
            aria-label="Filtrar por categoria"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setSubcategoryFilter('all');
            }}
            className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
          >
            <option value="all">Todas as categorias</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.type === 'expense' ? 'Despesa' : 'Receita'})
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por subcategoria"
            value={subcategoryFilter}
            onChange={(e) => setSubcategoryFilter(e.target.value)}
            disabled={!selectedCategoryObj}
            className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none disabled:bg-slate-50 dark:disabled:bg-slate-800/60 disabled:text-slate-400 dark:disabled:text-slate-500"
          >
            <option value="all">
              {selectedCategoryObj
                ? `Subcategorias de ${selectedCategoryObj.name}`
                : 'Selecione uma categoria'}
            </option>
            {selectedCategoryObj?.subcategories.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por forma de pagamento"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
          >
            <option value="all">Todas as formas de pagamento</option>
            {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABELS[m]}
              </option>
            ))}
            {creditCards.length > 0 && (
              <optgroup label="Por cartão de crédito">
                {creditCards.map((card) => (
                  <option key={card.id} value={`card:${card.id}`}>
                    {card.name} (•••• {card.lastFour})
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filtrar por situação"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'paid' | 'pending')
              }
              className="flex-1 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
            >
              <option value="all">Todas as situações</option>
              <option value="paid">Pagos / Recebidos</option>
              <option value="pending">Pendentes</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setTypeFilter('all');
                  setCategoryFilter('all');
                  setSubcategoryFilter('all');
                  setPaymentFilter('all');
                  setStatusFilter('all');
                  setSelectedDayFilter(null);
                }}
                className="px-2.5 py-2 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                Limpar
              </button>
            )}
          </div>
        </div>
      </div>

      {/* High-Density Ledger Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filteredTransactions.length === 0 ? (
          <div className="p-10 text-center">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {monthTransactions.length === 0
                ? `Nenhum lançamento em ${formatMonthLabel(selectedMonth)}`
                : activeDayFilter && activeDayFilter !== 'other_month'
                ? `Nenhum lançamento no dia ${formatDateShort(activeDayFilter)}`
                : 'Nenhum lançamento corresponde aos filtros aplicados'}
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              {monthTransactions.length === 0
                ? 'Registre despesas, receitas ou compras parceladas no cartão vinculando categoria e subcategoria.'
                : 'Clique novamente no dia selecionado ou limpe os filtros para visualizar outros registros.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {activeDayFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedDayFilter(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  Ver mês inteiro
                </button>
              )}
              <button
                type="button"
                onClick={onNewTransaction}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Registrar lançamento</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 whitespace-nowrap">Data</th>
                  <th className="py-3 px-4">Descrição e Classificação</th>
                  <th className="py-3 px-4 whitespace-nowrap">Pagamento</th>
                  <th className="py-3 px-4 whitespace-nowrap">Situação</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Valor</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {filteredTransactions.map((tx) => {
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
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatDateShort(tx.date)}
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: cat?.color || '#64748B' }}
                            aria-hidden="true"
                          />
                          <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {tx.description}
                          </span>
                          {tx.installmentTotal > 1 && (
                            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                              ({tx.installmentNumber}/{tx.installmentTotal})
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate pl-4">
                          <span>{cat?.name || 'Sem categoria'}</span>
                          <span aria-hidden="true"> / </span>
                          <span className="text-slate-700 dark:text-slate-300 font-medium">
                            {sub?.name || 'Sem subcategoria'}
                          </span>
                          {tx.notes && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{tx.notes}</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {tx.paymentMethod === 'credit_card' && card
                          ? `${card.name} · •••• ${card.lastFour}`
                          : PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(tx)}
                          className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer hover:underline ${
                            tx.status === 'paid'
                              ? 'text-green-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {tx.status === 'paid' ? (
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {tx.status === 'paid'
                              ? tx.type === 'income'
                                ? 'Recebido'
                                : 'Pago'
                              : 'Pendente'}
                          </span>
                        </button>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          tx.type === 'income'
                            ? 'text-green-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '−'}{' '}
                        {formatCurrency(tx.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditTransaction(tx)}
                            aria-label={`Editar ${tx.description}`}
                            className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setTxToDelete(tx)}
                            aria-label={`Excluir ${tx.description}`}
                            className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <DeleteTransactionModal
        transaction={txToDelete}
        onClose={() => setTxToDelete(null)}
      />
    </div>
  );
}
