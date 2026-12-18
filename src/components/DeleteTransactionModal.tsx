import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import { useFinance } from '../context/FinanceContext';
import { Transaction } from '../types/finance';
import {
  formatCurrency,
  formatDateShort,
  formatMonthLabel,
} from '../utils/formatters';
import {
  deleteTransaction,
  deleteTransactionBatch,
} from '../services/financeService';

interface DeleteTransactionModalProps {
  transaction: Transaction | null;
  onClose: () => void;
  onDeleted?: () => void;
}

export function DeleteTransactionModal({
  transaction,
  onClose,
  onDeleted,
}: DeleteTransactionModalProps) {
  const { user, transactions } = useFinance();
  const [deletingScope, setDeletingScope] = useState<
    'single' | 'from_current' | 'all' | null
  >(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const installmentGroup = useMemo(() => {
    if (!transaction || !transaction.installmentGroupId) {
      return [];
    }
    return transactions
      .filter((tx) => tx.installmentGroupId === transaction.installmentGroupId)
      .sort((a, b) => a.installmentNumber - b.installmentNumber);
  }, [transaction, transactions]);

  const fromCurrentInstallments = useMemo(() => {
    if (!transaction || installmentGroup.length <= 1) return [];
    return installmentGroup.filter(
      (tx) => tx.installmentNumber >= transaction.installmentNumber
    );
  }, [transaction, installmentGroup]);

  const isMultiInstallment = installmentGroup.length > 1;
  const groupTotalAmount = useMemo(
    () => installmentGroup.reduce((sum, tx) => sum + tx.amount, 0),
    [installmentGroup]
  );
  const fromCurrentTotal = useMemo(
    () => fromCurrentInstallments.reduce((sum, tx) => sum + tx.amount, 0),
    [fromCurrentInstallments]
  );

  const handleDeleteScope = async (
    scope: 'single' | 'from_current' | 'all'
  ) => {
    if (!user || !transaction || deletingScope) return;
    setErrorMsg(null);
    setDeletingScope(scope);
    try {
      if (scope === 'single') {
        await deleteTransaction(user.uid, transaction.id);
      } else if (scope === 'from_current') {
        await deleteTransactionBatch(
          user.uid,
          fromCurrentInstallments.map((tx) => tx.id)
        );
      } else {
        await deleteTransactionBatch(
          user.uid,
          installmentGroup.map((tx) => tx.id)
        );
      }
      onDeleted?.();
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível excluir o lançamento.'
      );
    } finally {
      setDeletingScope(null);
    }
  };

  if (!transaction) return null;

  return (
    <Modal
      open={Boolean(transaction)}
      onClose={deletingScope ? () => {} : onClose}
      title={
        isMultiInstallment
          ? 'Excluir lançamento parcelado'
          : 'Excluir lançamento'
      }
      subtitle={
        isMultiInstallment
          ? 'Escolha se deseja apagar apenas esta parcela ou remover o parcelamento completo.'
          : 'Esta ação remove o registro permanentemente do seu extrato.'
      }
      maxWidthClass="max-w-md"
    >
      <div className="space-y-5">
        {/* Selected Entry Summary */}
        <div className="py-3 px-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
          <p className="text-sm font-semibold text-slate-900">
            {transaction.description}
          </p>
          <p className="text-xs text-slate-600">
            <span>Data {formatDateShort(transaction.date)}</span>
            <span aria-hidden="true"> · </span>
            <span>Fatura {formatMonthLabel(transaction.billingMonth)}</span>
            {transaction.installmentTotal > 1 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums font-medium text-slate-800">
                  Parcela {transaction.installmentNumber}/
                  {transaction.installmentTotal}
                </span>
              </>
            )}
          </p>
          <p className="text-sm font-bold font-mono tabular-nums text-slate-900 pt-0.5">
            {formatCurrency(transaction.amount)}
            {isMultiInstallment && (
              <span className="ml-2 text-xs font-normal text-slate-500">
                ({installmentGroup.length} parcelas somam{' '}
                {formatCurrency(groupTotalAmount)})
              </span>
            )}
          </p>
        </div>

        {isMultiInstallment ? (
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={deletingScope !== null}
              onClick={() => handleDeleteScope('single')}
              className="w-full px-4 py-3 text-left border border-slate-200 hover:border-red-300 hover:bg-red-50/40 disabled:opacity-50 rounded-lg transition-colors cursor-pointer flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900">
                  {deletingScope === 'single'
                    ? 'Apagando parcela...'
                    : `Apagar somente esta parcela (${transaction.installmentNumber}/${transaction.installmentTotal})`}
                </span>
                <span className="block text-xs text-slate-500 mt-0.5">
                  Mantém as demais parcelas nos outros meses intactas
                </span>
              </div>
              <span className="text-xs font-mono tabular-nums font-semibold text-red-700 shrink-0">
                {formatCurrency(transaction.amount)}
              </span>
            </button>

            {fromCurrentInstallments.length > 1 &&
              fromCurrentInstallments.length < installmentGroup.length && (
                <button
                  type="button"
                  disabled={deletingScope !== null}
                  onClick={() => handleDeleteScope('from_current')}
                  className="w-full px-4 py-3 text-left border border-slate-200 hover:border-red-300 hover:bg-red-50/40 disabled:opacity-50 rounded-lg transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900">
                      {deletingScope === 'from_current'
                        ? 'Apagando parcelas restantes...'
                        : `Apagar desta parcela em diante (${fromCurrentInstallments.length} parcelas)`}
                    </span>
                    <span className="block text-xs text-slate-500 mt-0.5">
                      Remove da parcela {transaction.installmentNumber} até a{' '}
                      {
                        fromCurrentInstallments[
                          fromCurrentInstallments.length - 1
                        ].installmentNumber
                      }
                    </span>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-semibold text-red-700 shrink-0">
                    {formatCurrency(fromCurrentTotal)}
                  </span>
                </button>
              )}

            <button
              type="button"
              disabled={deletingScope !== null}
              onClick={() => handleDeleteScope('all')}
              className="w-full px-4 py-3 text-left bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded-lg transition-colors cursor-pointer flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <span className="block text-sm font-semibold">
                  {deletingScope === 'all'
                    ? 'Apagando todas as parcelas...'
                    : `Apagar todas as ${installmentGroup.length} parcelas`}
                </span>
                <span className="block text-xs text-red-100 mt-0.5">
                  Remove todo o parcelamento lançado por engano
                </span>
              </div>
              <span className="text-xs font-mono tabular-nums font-semibold shrink-0">
                {formatCurrency(groupTotalAmount)}
              </span>
            </button>
          </div>
        ) : null}

        {errorMsg && (
          <p role="alert" className="text-xs font-medium text-red-700">
            {errorMsg}
          </p>
        )}

        <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
          <button
            type="button"
            disabled={deletingScope !== null}
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Cancelar
          </button>
          {!isMultiInstallment && (
            <button
              type="button"
              disabled={deletingScope !== null}
              onClick={() => handleDeleteScope('single')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {deletingScope === 'single'
                  ? 'Excluindo...'
                  : 'Excluir lançamento'}
              </span>
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
