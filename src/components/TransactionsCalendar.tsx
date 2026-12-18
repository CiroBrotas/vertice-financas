import { useMemo } from 'react';
import { CalendarDays, X } from 'lucide-react';
import { Transaction } from '../types/finance';
import { formatCurrency, formatDateShort, formatMonthLabel } from '../utils/formatters';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

interface DayStats {
  income: number;
  expense: number;
  count: number;
}

interface TransactionsCalendarProps {
  selectedMonth: string;
  transactions: Transaction[];
  selectedDayFilter: string | null; // 'YYYY-MM-DD' | 'other_month' | null
  onSelectDay: (dayKey: string | null) => void;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function TransactionsCalendar({
  selectedMonth,
  transactions,
  selectedDayFilter,
  onSelectDay,
}: TransactionsCalendarProps) {
  const todayIso = getTodayIso();

  const { cells, daysWithEntriesCount, otherMonthStats } = useMemo(() => {
    const [yearStr, monthStr] = selectedMonth.split('-');
    const year = Number(yearStr);
    const monthIndex = Number(monthStr) - 1;

    const firstDayOfMonth = new Date(year, monthIndex, 1);
    const startWeekday = firstDayOfMonth.getDay();
    const totalDays = new Date(year, monthIndex + 1, 0).getDate();

    const statsByDay = new Map<string, DayStats>();
    let otherCount = 0;
    let otherIncome = 0;
    let otherExpense = 0;

    for (const tx of transactions) {
      if (tx.date.startsWith(selectedMonth)) {
        const current = statsByDay.get(tx.date) || {
          income: 0,
          expense: 0,
          count: 0,
        };
        if (tx.type === 'income') {
          current.income += tx.amount;
        } else {
          current.expense += tx.amount;
        }
        current.count += 1;
        statsByDay.set(tx.date, current);
      } else {
        otherCount += 1;
        if (tx.type === 'income') otherIncome += tx.amount;
        else otherExpense += tx.amount;
      }
    }

    const gridCells: Array<
      | { empty: true; key: string }
      | { empty: false; key: string; day: number; iso: string; stats?: DayStats }
    > = [];

    for (let i = 0; i < startWeekday; i += 1) {
      gridCells.push({ empty: true, key: `empty-start-${i}` });
    }

    for (let d = 1; d <= totalDays; d += 1) {
      const iso = `${selectedMonth}-${String(d).padStart(2, '0')}`;
      gridCells.push({
        empty: false,
        key: iso,
        day: d,
        iso,
        stats: statsByDay.get(iso),
      });
    }

    const remainder = gridCells.length % 7;
    if (remainder !== 0) {
      for (let i = 0; i < 7 - remainder; i += 1) {
        gridCells.push({ empty: true, key: `empty-end-${i}` });
      }
    }

    return {
      cells: gridCells,
      daysWithEntriesCount: statsByDay.size,
      otherMonthStats: {
        count: otherCount,
        income: otherIncome,
        expense: otherExpense,
      },
    };
  }, [selectedMonth, transactions]);

  const handleToggleDay = (key: string) => {
    onSelectDay(selectedDayFilter === key ? null : key);
  };

  return (
    <section
      aria-label={`Calendário de lançamentos de ${formatMonthLabel(selectedMonth)}`}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
    >
      {/* Calendar Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <CalendarDays
            className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
            aria-hidden="true"
          />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Calendário de {formatMonthLabel(selectedMonth)}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            · {daysWithEntriesCount}{' '}
            {daysWithEntriesCount === 1 ? 'dia com movimento' : 'dias com movimento'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-full bg-green-600 dark:bg-emerald-400"
              aria-hidden="true"
            />
            Receita
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-full bg-red-600 dark:bg-rose-400"
              aria-hidden="true"
            />
            Despesa
          </span>
          {selectedDayFilter && (
            <button
              type="button"
              onClick={() => onSelectDay(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/70 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {selectedDayFilter === 'other_month'
                  ? 'Mostrando compras de outros meses'
                  : `Dia ${formatDateShort(selectedDayFilter)}`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Weekday Labels */}
      <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
        {WEEKDAYS.map((label) => (
          <div
            key={label}
            className="py-2 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide"
          >
            {label}
          </div>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800/80 border-b border-slate-100 dark:border-slate-800/80">
        {cells.map((cell) => {
          if (cell.empty) {
            return (
              <div
                key={cell.key}
                className="min-h-[56px] sm:min-h-[78px] bg-slate-50/40 dark:bg-slate-950/40"
                aria-hidden="true"
              />
            );
          }

          const isToday = cell.iso === todayIso;
          const isSelected = selectedDayFilter === cell.iso;
          const hasStats = Boolean(cell.stats && cell.stats.count > 0);
          const hasIncome = Boolean(cell.stats && cell.stats.income > 0);
          const hasExpense = Boolean(cell.stats && cell.stats.expense > 0);

          const ariaLabelParts = [`Dia ${cell.day}`];
          if (cell.stats) {
            ariaLabelParts.push(
              `${cell.stats.count} ${
                cell.stats.count === 1 ? 'lançamento' : 'lançamentos'
              }`
            );
            if (hasIncome) {
              ariaLabelParts.push(`receitas ${formatCurrency(cell.stats.income)}`);
            }
            if (hasExpense) {
              ariaLabelParts.push(`despesas ${formatCurrency(cell.stats.expense)}`);
            }
          } else {
            ariaLabelParts.push('sem lançamentos');
          }

          return (
            <button
              key={cell.key}
              type="button"
              onClick={() => handleToggleDay(cell.iso)}
              aria-pressed={isSelected}
              aria-label={ariaLabelParts.join(', ')}
              className={`min-h-[56px] sm:min-h-[78px] p-1.5 sm:p-2 text-left flex flex-col justify-between transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 ${
                isSelected
                  ? 'bg-teal-50/90 dark:bg-teal-950/60 ring-2 ring-inset ring-teal-600 dark:ring-teal-400'
                  : hasStats
                  ? 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  : 'bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span
                  className={`inline-flex items-center justify-center min-w-[22px] h-[22px] px-1 text-xs font-mono tabular-nums rounded-md ${
                    isToday
                      ? 'bg-teal-700 dark:bg-teal-500 text-white font-bold'
                      : isSelected
                      ? 'text-teal-800 dark:text-teal-200 font-bold'
                      : hasStats
                      ? 'text-slate-900 dark:text-slate-100 font-semibold'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {cell.day}
                </span>
                {hasStats && cell.stats && (
                  <span className="hidden sm:inline text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    {cell.stats.count}×
                  </span>
                )}
              </div>

              {/* Mobile: compact indicator dots */}
              {hasStats && (
                <div className="flex sm:hidden items-center gap-1 mt-1">
                  {hasIncome && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-green-600 dark:bg-emerald-400"
                      aria-hidden="true"
                    />
                  )}
                  {hasExpense && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-red-600 dark:bg-rose-400"
                      aria-hidden="true"
                    />
                  )}
                </div>
              )}

              {/* Desktop: daily totals */}
              {hasStats && cell.stats && (
                <div className="hidden sm:flex flex-col gap-0.5 mt-1 w-full min-w-0">
                  {hasIncome && (
                    <span className="text-[10px] leading-tight font-mono tabular-nums font-medium text-green-700 dark:text-emerald-400 truncate">
                      +{formatCurrency(cell.stats.income).replace('R$', '').trim()}
                    </span>
                  )}
                  {hasExpense && (
                    <span className="text-[10px] leading-tight font-mono tabular-nums font-medium text-red-700 dark:text-rose-400 truncate">
                      -{formatCurrency(cell.stats.expense).replace('R$', '').trim()}
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Prior/Cross-month credit card entries belonging to this billing month */}
      {otherMonthStats.count > 0 && (
        <div className="px-4 sm:px-5 py-2.5 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="text-slate-600 dark:text-slate-400">
            <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
              {otherMonthStats.count}{' '}
              {otherMonthStats.count === 1 ? 'lançamento' : 'lançamentos'}
            </span>{' '}
            com data de compra em outro mês, mas cobrados na fatura de{' '}
            {formatMonthLabel(selectedMonth)}.
          </p>
          <button
            type="button"
            onClick={() => handleToggleDay('other_month')}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
              selectedDayFilter === 'other_month'
                ? 'bg-teal-700 dark:bg-teal-600 text-white'
                : 'text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/60'
            }`}
          >
            {selectedDayFilter === 'other_month'
              ? 'Mostrar todos do mês'
              : 'Filtrar estes lançamentos'}
          </button>
        </div>
      )}
    </section>
  );
}
