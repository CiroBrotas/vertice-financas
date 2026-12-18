import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Pencil,
  Plus,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Goal } from '../types/finance';
import {
  formatCurrency,
  formatDateShort,
  formatPercent,
  monthsUntil,
} from '../utils/formatters';
import {
  completeGoal,
  contributeToGoal,
  createGoal,
  deleteGoal,
  updateGoalDetails,
} from '../services/financeService';
import { Modal } from './Modal';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import {
  CurrencyInput,
  formatCurrencyInput,
  parseCurrencyInput,
} from './CurrencyInput';

const GOAL_CATEGORIES = [
  'Segurança',
  'Viagem',
  'Patrimônio',
  'Educação',
  'Equipamento',
  'Aposentadoria',
  'Outro',
];

export function GoalsView() {
  const { user, goals } = useFinance();

  const [formOpen, setFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [contribGoal, setContribGoal] = useState<Goal | null>(null);
  const [contribMode, setContribMode] = useState<'add' | 'withdraw'>('add');
  const [contribAmount, setContribAmount] = useState('');
  const [goalToDelete, setGoalToDelete] = useState<Goal | null>(null);

  // Create/Edit form fields
  const [name, setName] = useState('');
  const [categoryLabel, setCategoryLabel] = useState('Segurança');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0,00');
  const [targetDate, setTargetDate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const summary = useMemo(() => {
    let totalSaved = 0;
    let totalTarget = 0;
    let activeCount = 0;
    let completedCount = 0;

    for (const g of goals) {
      totalSaved += g.currentAmount;
      totalTarget += g.targetAmount;
      if (g.status === 'completed') completedCount += 1;
      else activeCount += 1;
    }

    return {
      totalSaved,
      totalTarget,
      overallPct: totalTarget > 0 ? Math.min(100, (totalSaved / totalTarget) * 100) : 0,
      activeCount,
      completedCount,
    };
  }, [goals]);

  const openCreateModal = () => {
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    const defaultDate = `${nextYear.getFullYear()}-${String(
      nextYear.getMonth() + 1
    ).padStart(2, '0')}-${String(nextYear.getDate()).padStart(2, '0')}`;

    setEditingGoal(null);
    setName('');
    setCategoryLabel('Segurança');
    setTargetAmount('');
    setCurrentAmount('0,00');
    setTargetDate(defaultDate);
    setNotes('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (goal: Goal) => {
    setEditingGoal(goal);
    setName(goal.name);
    setCategoryLabel(goal.categoryLabel);
    setTargetAmount(formatCurrencyInput(goal.targetAmount));
    setCurrentAmount(formatCurrencyInput(goal.currentAmount));
    setTargetDate(goal.targetDate);
    setNotes(goal.notes || '');
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);

    const parsedTarget = parseCurrencyInput(targetAmount);
    const parsedCurrent =
      currentAmount.trim() === '' ? 0 : parseCurrencyInput(currentAmount) || 0;

    if (!name.trim()) {
      setFormError('Informe o nome do objetivo.');
      return;
    }
    if (Number.isNaN(parsedTarget) || parsedTarget <= 0) {
      setFormError('Informe um valor meta maior que zero.');
      return;
    }
    if (parsedCurrent < 0) {
      setFormError('O valor acumulado não pode ser negativo.');
      return;
    }
    if (!targetDate) {
      setFormError('Informe a data prevista para atingir o objetivo.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        categoryLabel: categoryLabel.trim() || 'Objetivo',
        targetAmount: parsedTarget,
        currentAmount: parsedCurrent,
        targetDate,
        notes: notes.trim(),
      };
      if (editingGoal) {
        await updateGoalDetails(user.uid, editingGoal.id, payload);
      } else {
        await createGoal(user.uid, payload);
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Erro ao salvar o objetivo.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleContributionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !contribGoal) return;
    const val = parseCurrencyInput(contribAmount);
    if (Number.isNaN(val) || val <= 0) {
      setFormError('Informe um valor positivo.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const delta = contribMode === 'add' ? val : -val;
      const reachedTarget =
        contribMode === 'add' &&
        contribGoal.currentAmount + delta >= contribGoal.targetAmount;
      await contributeToGoal(user.uid, contribGoal, delta, reachedTarget);
      setContribGoal(null);
      setContribAmount('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Não foi possível atualizar o saldo.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Goals Consolidated Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total acumulado
          </span>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400">
            {formatCurrency(summary.totalSaved)}
          </p>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Soma das metas
          </span>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(summary.totalTarget)}
          </p>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Progresso consolidado
          </span>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatPercent(summary.overallPct)}
          </p>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Situação dos planos
          </span>
          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 pt-1">
            {summary.activeCount} em andamento · {summary.completedCount} concluído(s)
          </p>
        </div>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Objetivos financeiros
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Acompanhe metas de curto, médio e longo prazo com aporte mensal sugerido.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Novo objetivo</span>
        </button>
      </div>

      {/* Goals Grid */}
      {goals.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <Target className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto" aria-hidden="true" />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
            Nenhum objetivo cadastrado ainda
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Defina metas como reserva de emergência, viagens ou aquisição de bens e
            acompanhe quanto precisa aportar por mês.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer"
          >
            Criar primeiro objetivo
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {goals.map((goal) => {
            const pct =
              goal.targetAmount > 0
                ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100)
                : 0;
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const monthsLeft = monthsUntil(goal.targetDate);
            const suggestedMonthly = remaining > 0 ? remaining / monthsLeft : 0;
            const isCompleted = goal.status === 'completed';

            return (
              <div
                key={goal.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                        {goal.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span>{goal.categoryLabel}</span>
                        <span aria-hidden="true"> · </span>
                        <span>Prazo {formatDateShort(goal.targetDate)}</span>
                        <span aria-hidden="true"> · </span>
                        <span
                          className={
                            isCompleted
                              ? 'font-medium text-green-700 dark:text-emerald-400'
                              : 'font-medium text-teal-700 dark:text-teal-400'
                          }
                        >
                          {isCompleted
                            ? 'Objetivo concluído'
                            : `${monthsLeft} ${monthsLeft === 1 ? 'mês' : 'meses'} restantes`}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!isCompleted && (
                        <button
                          type="button"
                          onClick={() => openEditModal(goal)}
                          aria-label={`Editar objetivo ${goal.name}`}
                          className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setGoalToDelete(goal)}
                        aria-label={`Excluir objetivo ${goal.name}`}
                        className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Amounts & Progress */}
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                      <div>
                        <span className="text-xl font-bold text-slate-900 dark:text-slate-100">
                          {formatCurrency(goal.currentAmount)}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {' '}
                          de {formatCurrency(goal.targetAmount)}
                        </span>
                      </div>
                      <span className="text-sm font-semibold text-teal-700 dark:text-teal-400">
                        {formatPercent(pct)}
                      </span>
                    </div>

                    <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isCompleted
                            ? 'bg-green-600 dark:bg-emerald-500'
                            : 'bg-teal-700 dark:bg-teal-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {/* Key Planning Metrics */}
                  <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        Falta acumular
                      </span>
                      <span className="mt-0.5 block font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatCurrency(remaining)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        Aporte mensal sugerido
                      </span>
                      <span className="mt-0.5 block font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {isCompleted
                          ? 'Meta atingida'
                          : `${formatCurrency(suggestedMonthly)}/mês`}
                      </span>
                    </div>
                  </div>

                  {goal.notes && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {goal.notes}
                    </p>
                  )}
                </div>

                {/* Footer Actions */}
                {!isCompleted && (
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setContribGoal(goal);
                        setContribMode('add');
                        setContribAmount('');
                        setFormError(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Registrar aporte</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        if (!user) return;
                        await completeGoal(user.uid, goal.id);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-green-700 dark:hover:text-emerald-400 cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Marcar como concluído</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingGoal ? 'Editar objetivo financeiro' : 'Novo objetivo financeiro'}
        subtitle="Defina valor alvo e data prevista para acompanhar seu progresso."
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-8">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nome do objetivo
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Reserva de Emergência, Viagem"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Classificação
              </label>
              <select
                value={categoryLabel}
                onChange={(e) => setCategoryLabel(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
              >
                {GOAL_CATEGORIES.map((label) => (
                  <option key={label} value={label}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Valor meta (R$)
              </label>
              <CurrencyInput
                required
                value={targetAmount}
                onChange={setTargetAmount}
                placeholder="25.000,00"
                ariaLabel="Valor meta em reais"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Já acumulado (R$)
              </label>
              <CurrencyInput
                value={currentAmount}
                onChange={setCurrentAmount}
                placeholder="0,00"
                ariaLabel="Valor já acumulado em reais"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Data meta
              </label>
              <input
                type="date"
                required
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Estratégia / Observações (opcional)
            </label>
            <input
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Tesouro Selic, CDB liquidez diária"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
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
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              {saving ? 'Salvando...' : editingGoal ? 'Salvar alterações' : 'Criar objetivo'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Contribution / Withdrawal Modal */}
      <Modal
        open={Boolean(contribGoal)}
        onClose={() => setContribGoal(null)}
        title={contribGoal ? `Movimentar — ${contribGoal.name}` : ''}
        subtitle={
          contribGoal
            ? `Saldo atual: ${formatCurrency(contribGoal.currentAmount)} de ${formatCurrency(
                contribGoal.targetAmount
              )}`
            : ''
        }
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleContributionSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setContribMode('add')}
              className={`py-2 text-sm font-medium rounded-md cursor-pointer ${
                contribMode === 'add'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Aportar (+)
            </button>
            <button
              type="button"
              onClick={() => setContribMode('withdraw')}
              className={`py-2 text-sm font-medium rounded-md cursor-pointer ${
                contribMode === 'withdraw'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Resgatar (−)
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Valor da movimentação (R$)
            </label>
            <CurrencyInput
              required
              value={contribAmount}
              onChange={setContribAmount}
              placeholder="500,00"
              ariaLabel="Valor da movimentação em reais"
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
              onClick={() => setContribGoal(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              {saving ? 'Atualizando...' : 'Confirmar movimentação'}
            </button>
          </div>
        </form>
      </Modal>

      <DeleteConfirmModal
        open={Boolean(goalToDelete)}
        onClose={() => setGoalToDelete(null)}
        title="Excluir objetivo financeiro"
        itemName={goalToDelete?.name}
        description="Este objetivo e todo o acompanhamento de saldo acumulado serão excluídos permanentemente."
        onConfirm={async () => {
          if (!user || !goalToDelete) return;
          await deleteGoal(user.uid, goalToDelete.id);
        }}
      />
    </div>
  );
}
