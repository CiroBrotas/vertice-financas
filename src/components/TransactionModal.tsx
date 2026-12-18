import React, { useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import { DeleteTransactionModal } from './DeleteTransactionModal';
import {
  CurrencyInput,
  formatCurrencyInput,
  parseCurrencyInput,
} from './CurrencyInput';
import { useFinance } from '../context/FinanceContext';
import {
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import {
  computeCardBillingMonth,
  formatCurrency,
  formatMonthLabel,
  getTodayISO,
} from '../utils/formatters';
import { createTransaction, updateTransaction } from '../services/financeService';

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  editingTransaction?: Transaction | null;
  defaultCardId?: string;
}

export function TransactionModal({
  open,
  onClose,
  editingTransaction = null,
  defaultCardId = '',
}: TransactionModalProps) {
  const { user, categories, creditCards, selectedMonth } = useFinance();

  const [type, setType] = useState<TransactionType>('expense');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [billingMonth, setBillingMonth] = useState(selectedMonth);
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [creditCardId, setCreditCardId] = useState('');
  const [installments, setInstallments] = useState('1');
  const [status, setStatus] = useState<TransactionStatus>('paid');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );

  const selectedCategory = useMemo(
    () => filteredCategories.find((c) => c.id === categoryId) ?? null,
    [filteredCategories, categoryId]
  );

  // Initialize form state when modal opens
  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingTransaction) {
      setType(editingTransaction.type);
      setDescription(editingTransaction.description);
      setAmount(formatCurrencyInput(editingTransaction.amount));
      setDate(editingTransaction.date);
      setBillingMonth(editingTransaction.billingMonth);
      setCategoryId(editingTransaction.categoryId);
      setSubcategoryId(editingTransaction.subcategoryId);
      setPaymentMethod(editingTransaction.paymentMethod);
      setCreditCardId(editingTransaction.creditCardId);
      setInstallments(String(editingTransaction.installmentTotal || 1));
      setStatus(editingTransaction.status);
      setNotes(editingTransaction.notes || '');
    } else {
      const initialType: TransactionType = 'expense';
      const defaultCats = categories.filter((c) => c.type === initialType);
      const firstCat = defaultCats[0];
      const today = getTodayISO();
      const defaultDate = today.startsWith(selectedMonth)
        ? today
        : `${selectedMonth}-01`;

      setType(initialType);
      setDescription('');
      setAmount('');
      setDate(defaultDate);
      setBillingMonth(selectedMonth);
      setCategoryId(firstCat?.id || '');
      setSubcategoryId(firstCat?.subcategories[0]?.id || '');
      if (defaultCardId && creditCards.some((c) => c.id === defaultCardId)) {
        setPaymentMethod('credit_card');
        setCreditCardId(defaultCardId);
        setStatus('pending');
      } else {
        setPaymentMethod('pix');
        setCreditCardId(creditCards[0]?.id || '');
        setStatus('paid');
      }
      setInstallments('1');
      setNotes('');
    }
  }, [open, editingTransaction, categories, creditCards, defaultCardId, selectedMonth]);

  // Keep category & subcategory valid whenever type changes
  useEffect(() => {
    if (!open) return;
    const validCat = filteredCategories.find((c) => c.id === categoryId);
    if (!validCat) {
      const first = filteredCategories[0];
      setCategoryId(first?.id || '');
      setSubcategoryId(first?.subcategories[0]?.id || '');
    } else if (!validCat.subcategories.some((s) => s.id === subcategoryId)) {
      setSubcategoryId(validCat.subcategories[0]?.id || '');
    }
  }, [type, filteredCategories, categoryId, subcategoryId, open]);

  // If income selected, disable credit_card payment method
  useEffect(() => {
    if (type === 'income' && paymentMethod === 'credit_card') {
      setPaymentMethod('transfer');
    }
  }, [type, paymentMethod]);

  const selectedCard = useMemo(
    () => creditCards.find((c) => c.id === creditCardId) ?? null,
    [creditCards, creditCardId]
  );

  const computedInvoicePreview = useMemo(() => {
    if (paymentMethod !== 'credit_card' || type !== 'expense' || !selectedCard) {
      return null;
    }
    const firstMonth = computeCardBillingMonth(date, selectedCard.closingDay);
    const total = Math.max(1, Math.min(24, Number(installments) || 1));
    const parsedAmt = parseCurrencyInput(amount) || 0;
    const each = total > 1 ? parsedAmt / total : parsedAmt;
    return { firstMonth, total, each };
  }, [paymentMethod, type, selectedCard, date, installments, amount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);

    const parsedAmount = parseCurrencyInput(amount);
    if (!description.trim()) {
      setErrorMsg('Informe uma descrição para o lançamento.');
      return;
    }
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Informe um valor maior que zero.');
      return;
    }
    if (!categoryId || !subcategoryId) {
      setErrorMsg('Selecione obrigatoriamente uma categoria e uma subcategoria.');
      return;
    }
    if (type === 'expense' && paymentMethod === 'credit_card' && !creditCardId) {
      setErrorMsg('Selecione um cartão de crédito ou cadastre um cartão primeiro.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingTransaction) {
        await updateTransaction(user.uid, editingTransaction.id, {
          description: description.trim(),
          amount: parsedAmount,
          type,
          date,
          billingMonth:
            paymentMethod === 'credit_card' && type === 'expense'
              ? billingMonth
              : date.slice(0, 7),
          categoryId,
          subcategoryId,
          paymentMethod,
          creditCardId: paymentMethod === 'credit_card' ? creditCardId : '',
          status,
          notes: notes.trim(),
        });
      } else {
        await createTransaction(
          user.uid,
          {
            description: description.trim(),
            amount: parsedAmount,
            type,
            date,
            categoryId,
            subcategoryId,
            paymentMethod,
            creditCardId: paymentMethod === 'credit_card' ? creditCardId : '',
            installments: Number(installments) || 1,
            status,
            notes: notes.trim(),
          },
          creditCards
        );
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível salvar o lançamento.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingTransaction ? 'Editar lançamento' : 'Novo lançamento'}
      subtitle="Todo lançamento exige categoria e subcategoria para detalhamento mensal."
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Segmented Type Selector */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setType('expense')}
            className={`py-2 px-3 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              type === 'expense'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Despesa
          </button>
          <button
            type="button"
            onClick={() => setType('income')}
            className={`py-2 px-3 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              type === 'income'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Receita
          </button>
        </div>

        {/* Description & Amount */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-7">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Descrição
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                type === 'expense'
                  ? 'Ex.: Supermercado, Aluguel, Farmácia'
                  : 'Ex.: Salário, Projeto freelance'
              }
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Valor total (R$)
            </label>
            <CurrencyInput
              required
              value={amount}
              onChange={setAmount}
              placeholder="0,00"
              ariaLabel="Valor total em reais"
            />
          </div>
        </div>

        {/* Mandatory Category + Subcategory */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Categoria
            </label>
            <select
              required
              value={categoryId}
              onChange={(e) => {
                const nextId = e.target.value;
                setCategoryId(nextId);
                const found = filteredCategories.find((c) => c.id === nextId);
                setSubcategoryId(found?.subcategories[0]?.id || '');
              }}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
            >
              {filteredCategories.length === 0 && (
                <option value="">Cadastre uma categoria primeiro</option>
              )}
              {filteredCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Subcategoria (obrigatória)
            </label>
            <select
              required
              value={subcategoryId}
              onChange={(e) => setSubcategoryId(e.target.value)}
              disabled={!selectedCategory || selectedCategory.subcategories.length === 0}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none disabled:bg-slate-50 dark:disabled:bg-slate-800/60"
            >
              {selectedCategory?.subcategories.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Date, Payment Method & Status */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Data
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                if (paymentMethod !== 'credit_card') {
                  setBillingMonth(e.target.value.slice(0, 7));
                }
              }}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Forma de pagamento
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => {
                const next = e.target.value as PaymentMethod;
                setPaymentMethod(next);
                if (next === 'credit_card') {
                  if (!creditCardId && creditCards[0]) {
                    setCreditCardId(creditCards[0].id);
                  }
                  if (!editingTransaction) setStatus('pending');
                }
              }}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
            >
              {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[])
                .filter((m) => type === 'expense' || m !== 'credit_card')
                .map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Situação
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TransactionStatus)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
            >
              <option value="paid">
                {type === 'expense' ? 'Pago' : 'Recebido'}
              </option>
              <option value="pending">Pendente</option>
            </select>
          </div>
        </div>

        {/* Credit Card Details */}
        {type === 'expense' && paymentMethod === 'credit_card' && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Cartão de crédito
                </label>
                {creditCards.length > 0 ? (
                  <select
                    required
                    value={creditCardId}
                    onChange={(e) => setCreditCardId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
                  >
                    {creditCards.map((card) => (
                      <option key={card.id} value={card.id}>
                        {card.name} (•••• {card.lastFour})
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="text-xs text-amber-700 dark:text-amber-400 py-2">
                    Nenhum cartão cadastrado. Cadastre um cartão na aba Cartões de Crédito.
                  </p>
                )}
              </div>

              {!editingTransaction ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Parcelamento
                  </label>
                  <select
                    value={installments}
                    onChange={(e) => setInstallments(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
                  >
                    {Array.from({ length: 24 }, (_, idx) => idx + 1).map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? 'À vista (1x)' : `${n}x parcelas mensais`}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Mês da fatura
                  </label>
                  <input
                    type="month"
                    required
                    value={billingMonth}
                    onChange={(e) => setBillingMonth(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {!editingTransaction && computedInvoicePreview && (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                1ª fatura prevista:{' '}
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatMonthLabel(computedInvoicePreview.firstMonth)}
                </strong>{' '}
                (fechamento dia {selectedCard?.closingDay})
                {computedInvoicePreview.total > 1 && computedInvoicePreview.each > 0 && (
                  <>
                    {' · '}
                    <span className="font-mono tabular-nums">
                      {computedInvoicePreview.total}x de{' '}
                      {formatCurrency(computedInvoicePreview.each)}
                    </span>
                  </>
                )}
              </p>
            )}
          </div>
        )}

        {/* Notes */}
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Observações (opcional)
          </label>
          <input
            type="text"
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Detalhes adicionais, comprovante ou referência"
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
          />
        </div>

        {errorMsg && (
          <p role="alert" className="text-xs font-medium text-red-700 dark:text-rose-400">
            {errorMsg}
          </p>
        )}

        <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            {editingTransaction && (
              <button
                type="button"
                onClick={() => setDeleteDialogOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-red-700 dark:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>
                  {editingTransaction.installmentTotal > 1
                    ? 'Excluir parcela(s)'
                    : 'Excluir'}
                </span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {submitting
                ? 'Salvando...'
                : editingTransaction
                ? 'Salvar alterações'
                : 'Registrar lançamento'}
            </button>
          </div>
        </div>
      </form>

      <DeleteTransactionModal
        transaction={deleteDialogOpen ? editingTransaction : null}
        onClose={() => setDeleteDialogOpen(false)}
        onDeleted={() => {
          setDeleteDialogOpen(false);
          onClose();
        }}
      />
    </Modal>
  );
}
