import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  CATEGORY_COLOR_PALETTE,
  Category,
  Subcategory,
  TransactionType,
} from '../types/finance';
import { formatCurrency, generateSafeId } from '../utils/formatters';
import {
  createCategory,
  deleteCategory,
  updateCategory,
} from '../services/financeService';
import { Modal } from './Modal';
import { DeleteConfirmModal } from './DeleteConfirmModal';

export function CategoriesView() {
  const { user, categories, transactions, selectedMonth } = useFinance();

  const [typeFilter, setTypeFilter] = useState<TransactionType>('expense');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  // Modal form state
  const [name, setName] = useState('');
  const [formType, setFormType] = useState<TransactionType>('expense');
  const [color, setColor] = useState(CATEGORY_COLOR_PALETTE[0]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [newSubName, setNewSubName] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [subToDelete, setSubToDelete] = useState<Subcategory | null>(null);

  const visibleCategories = useMemo(
    () => categories.filter((c) => c.type === typeFilter),
    [categories, typeFilter]
  );

  // Compute monthly totals per category & subcategory
  const monthlyStats = useMemo(() => {
    const byCat = new Map<string, number>();
    const bySub = new Map<string, number>();
    const txCountByCat = new Map<string, number>();

    for (const tx of transactions) {
      txCountByCat.set(tx.categoryId, (txCountByCat.get(tx.categoryId) || 0) + 1);
      if (tx.billingMonth === selectedMonth) {
        byCat.set(tx.categoryId, (byCat.get(tx.categoryId) || 0) + tx.amount);
        const subKey = `${tx.categoryId}::${tx.subcategoryId}`;
        bySub.set(subKey, (bySub.get(subKey) || 0) + tx.amount);
      }
    }
    return { byCat, bySub, txCountByCat };
  }, [transactions, selectedMonth]);

  const openCreateModal = () => {
    setEditingCategory(null);
    setName('');
    setFormType(typeFilter);
    setColor(CATEGORY_COLOR_PALETTE[categories.length % CATEGORY_COLOR_PALETTE.length]);
    setSubcategories([{ id: generateSafeId('sub'), name: '' }]);
    setNewSubName('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (cat: Category) => {
    setEditingCategory(cat);
    setName(cat.name);
    setFormType(cat.type);
    setColor(cat.color);
    setSubcategories(cat.subcategories.map((s) => ({ ...s })));
    setNewSubName('');
    setFormError(null);
    setModalOpen(true);
  };

  const handleAddSubField = () => {
    if (subcategories.length >= 30) return;
    const trimmed = newSubName.trim();
    if (trimmed) {
      setSubcategories((prev) => [
        ...prev,
        { id: generateSafeId('sub'), name: trimmed },
      ]);
      setNewSubName('');
    } else {
      setSubcategories((prev) => [
        ...prev,
        { id: generateSafeId('sub'), name: '' },
      ]);
    }
  };

  const requestRemoveSubField = (sub: Subcategory) => {
    if (subcategories.length <= 1) {
      setFormError('Cada categoria deve manter ao menos uma subcategoria obrigatória.');
      return;
    }
    setFormError(null);
    setSubToDelete(sub);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);

    if (!name.trim()) {
      setFormError('Informe o nome da categoria.');
      return;
    }

    const mergedSubs = [
      ...subcategories,
      ...(newSubName.trim()
        ? [{ id: generateSafeId('sub'), name: newSubName.trim() }]
        : []),
    ]
      .map((s) => ({ id: s.id, name: s.name.trim() }))
      .filter((s) => s.name.length > 0);

    if (mergedSubs.length === 0) {
      setFormError('Adicione pelo menos uma subcategoria antes de salvar.');
      return;
    }

    setSaving(true);
    try {
      if (editingCategory) {
        await updateCategory(user.uid, editingCategory.id, {
          name: name.trim(),
          color,
          subcategories: mergedSubs,
        });
      } else {
        await createCategory(user.uid, {
          name: name.trim(),
          type: formType,
          color,
          subcategories: mergedSubs,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Erro ao salvar a categoria.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTypeFilter('expense')}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              typeFilter === 'expense'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Categorias de Despesa
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('income')}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              typeFilter === 'income'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Categorias de Receita
          </button>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Nova categoria</span>
        </button>
      </div>

      {/* Categories List */}
      {visibleCategories.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Nenhuma categoria de {typeFilter === 'expense' ? 'despesa' : 'receita'} cadastrada
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Crie categorias estruturadas com suas subcategorias obrigatórias para
            classificar seus lançamentos mensais com precisão.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer"
          >
            Criar primeira categoria
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {visibleCategories.map((cat) => {
            const catMonthTotal = monthlyStats.byCat.get(cat.id) || 0;
            const linkedCount = monthlyStats.txCountByCat.get(cat.id) || 0;

            return (
              <div
                key={cat.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col"
              >
                <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-3 h-3 rounded-xs shrink-0"
                      style={{ backgroundColor: cat.color }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {cat.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {cat.subcategories.length}{' '}
                        {cat.subcategories.length === 1
                          ? 'subcategoria'
                          : 'subcategorias'}
                        {' · '}
                        {linkedCount}{' '}
                        {linkedCount === 1
                          ? 'lançamento no histórico'
                          : 'lançamentos no histórico'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        No mês
                      </span>
                      <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(catMonthTotal)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditModal(cat)}
                      aria-label={`Editar categoria ${cat.name}`}
                      className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setCategoryToDelete(cat)}
                      disabled={linkedCount > 0}
                      title={
                        linkedCount > 0
                          ? 'Remova ou reclassifique os lançamentos vinculados antes de excluir'
                          : `Excluir categoria ${cat.name}`
                      }
                      aria-label={`Excluir categoria ${cat.name}`}
                      className="p-2 text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/50 disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-slate-400 dark:disabled:hover:text-slate-500 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Subcategories List */}
                <div className="px-6 py-2 divide-y divide-slate-100 dark:divide-slate-800/70">
                  {cat.subcategories.map((sub) => {
                    const subTotal =
                      monthlyStats.bySub.get(`${cat.id}::${sub.id}`) || 0;
                    const share =
                      catMonthTotal > 0 ? (subTotal / catMonthTotal) * 100 : 0;

                    return (
                      <div
                        key={sub.id}
                        className="py-2.5 flex items-center justify-between gap-4 text-sm"
                      >
                        <span className="text-slate-700 dark:text-slate-300 truncate">
                          {sub.name}
                        </span>
                        <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                          {catMonthTotal > 0 && (
                            <span className="text-xs text-slate-400 dark:text-slate-500 w-12 text-right">
                              {share.toFixed(0)}%
                            </span>
                          )}
                          <span
                            className={`text-sm ${
                              subTotal > 0
                                ? 'font-medium text-slate-900 dark:text-slate-100'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {formatCurrency(subTotal)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Category Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCategory ? 'Editar categoria e subcategorias' : 'Nova categoria'}
        subtitle="Cada categoria deve conter pelo menos uma subcategoria ativa."
      >
        <form onSubmit={handleSave} className="space-y-5">
          {!editingCategory && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setFormType('expense')}
                className={`py-2 px-3 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  formType === 'expense'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Despesa
              </button>
              <button
                type="button"
                onClick={() => setFormType('income')}
                className={`py-2 px-3 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  formType === 'income'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Receita
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Nome da categoria
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Alimentação, Moradia, Investimentos"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Cor identificadora
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              {CATEGORY_COLOR_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  aria-label={`Selecionar cor ${hex}`}
                  className={`w-7 h-7 rounded-md transition-transform cursor-pointer ${
                    color === hex
                      ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-slate-100 dark:ring-offset-slate-900 scale-105'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          {/* Subcategories Builder */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Subcategorias (mínimo 1, máximo 30)
              </label>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {subcategories.length}/30
              </span>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {subcategories.map((sub, index) => (
                <div key={sub.id} className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={sub.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSubcategories((prev) =>
                        prev.map((item) =>
                          item.id === sub.id ? { ...item, name: val } : item
                        )
                      );
                    }}
                    placeholder={`Subcategoria ${index + 1} (ex.: Supermercado)`}
                    className="flex-1 px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => requestRemoveSubField(sub)}
                    aria-label={`Remover subcategoria ${sub.name || index + 1}`}
                    className="p-2 text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {subcategories.length < 30 && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  maxLength={60}
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSubField();
                    }
                  }}
                  placeholder="Adicionar nova subcategoria..."
                  className="flex-1 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-950 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddSubField}
                  className="px-3.5 py-2 text-sm font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/70 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Adicionar
                </button>
              </div>
            )}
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
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {saving ? 'Salvando...' : 'Salvar categoria'}
            </button>
          </div>
        </form>
      </Modal>

      <DeleteConfirmModal
        open={Boolean(categoryToDelete)}
        onClose={() => setCategoryToDelete(null)}
        title="Excluir categoria"
        itemName={categoryToDelete?.name}
        description="Esta categoria e todas as suas subcategorias serão excluídas permanentemente."
        onConfirm={async () => {
          if (!user || !categoryToDelete) return;
          await deleteCategory(user.uid, categoryToDelete.id);
        }}
      />

      <DeleteConfirmModal
        open={Boolean(subToDelete)}
        onClose={() => setSubToDelete(null)}
        title="Remover subcategoria"
        itemName={subToDelete?.name || 'Subcategoria sem nome'}
        description="A subcategoria será removida desta categoria ao salvar as alterações."
        confirmLabel="Sim, remover"
        onConfirm={() => {
          if (!subToDelete) return;
          setSubcategories((prev) => prev.filter((s) => s.id !== subToDelete.id));
        }}
      />
    </div>
  );
}
