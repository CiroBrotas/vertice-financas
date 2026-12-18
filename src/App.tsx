import React, { useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Plus,
  Sun,
  Target,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { AuthScreen } from './components/AuthScreen';
import { OverviewView } from './components/OverviewView';
import { TransactionsView } from './components/TransactionsView';
import { CreditCardsView } from './components/CreditCardsView';
import { BudgetsView } from './components/BudgetsView';
import { GoalsView } from './components/GoalsView';
import { CategoriesView } from './components/CategoriesView';
import { TransactionModal } from './components/TransactionModal';
import { NavSection, Transaction } from './types/finance';
import {
  formatMonthLabel,
  getCurrentMonthKey,
  shiftMonth,
} from './utils/formatters';

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'overview',
    label: 'Visão Geral',
    description: 'Resumo mensal, fluxo de caixa e distribuição por subcategoria.',
    icon: LayoutDashboard,
  },
  {
    id: 'transactions',
    label: 'Lançamentos',
    description: 'Extrato completo de receitas e despesas com filtros detalhados.',
    icon: ArrowLeftRight,
  },
  {
    id: 'cards',
    label: 'Cartões de Crédito',
    description: 'Limites disponíveis, fechamento de ciclo, parcelas e faturas.',
    icon: CreditCard,
  },
  {
    id: 'budgets',
    label: 'Orçamentos',
    description: 'Tetos mensais por categoria ou subcategoria específica.',
    icon: PiggyBank,
  },
  {
    id: 'goals',
    label: 'Objetivos',
    description: 'Metas financeiras com acompanhamento de aportes e prazos.',
    icon: Target,
  },
  {
    id: 'categories',
    label: 'Categorias',
    description: 'Estrutura de categorias e subcategorias obrigatórias.',
    icon: FolderTree,
  },
];

function WorkspaceShell() {
  const {
    user,
    authLoading,
    dataLoading,
    selectedMonth,
    setSelectedMonth,
    activeSection,
    setActiveSection,
    logout,
    isDark,
    toggleTheme,
  } = useFinance();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [defaultCardForModal, setDefaultCardForModal] = useState('');

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="space-y-2 text-center">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Vértice Finanças
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Carregando sua conta...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const currentNav =
    NAV_ITEMS.find((item) => item.id === activeSection) || NAV_ITEMS[0];
  const currentMonthKey = getCurrentMonthKey();

  const openNewTransaction = (cardId = '') => {
    setEditingTx(null);
    setDefaultCardForModal(cardId);
    setTxModalOpen(true);
  };

  const openEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setDefaultCardForModal('');
    setTxModalOpen(true);
  };

  const userInitial = (
    user.displayName ||
    user.email ||
    'U'
  )
    .trim()
    .charAt(0)
    .toUpperCase();

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
          Vértice Finanças
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Fechar menu"
          className="lg:hidden p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-md cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Navegação principal">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveSection(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active
                    ? 'text-teal-700 dark:text-teal-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Theme Toggle & Account Footer */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2.5">
        <button
          type="button"
          onClick={toggleTheme}
          aria-pressed={isDark}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            )}
            <span>{isDark ? 'Fundo claro' : 'Fundo escuro'}</span>
          </span>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            {isDark ? 'Ativo' : 'Desativado'}
          </span>
        </button>

        <div className="px-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Foto do usuário'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-teal-700 dark:bg-teal-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                {userInitial}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {user.displayName || 'Conta pessoal'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            title="Sair da conta"
            aria-label="Sair da conta"
            className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 fixed inset-y-0 left-0 z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-950/50 dark:bg-slate-950/75"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className="w-64 bg-white dark:bg-slate-900 h-full border-r border-slate-200 dark:border-slate-800">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb Left — Single Primary CTA Right */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de navegação"
              className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-nowrap">
                Vértice
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Ativar fundo claro' : 'Ativar fundo escuro'}
              title={isDark ? 'Ativar fundo claro' : 'Ativar fundo escuro'}
              className="lg:hidden p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => openNewTransaction()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Novo lançamento</span>
            </button>
          </div>
        </header>

        {/* Workspace Content Viewport */}
        <main className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Workspace Toolbar: Section Subtitle + Month Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {currentNav.description}
            </p>

            {activeSection !== 'goals' && (
              <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                <div className="inline-flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setSelectedMonth(shiftMonth(selectedMonth, -1))}
                    aria-label="Mês anterior"
                    className="p-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-3 py-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 min-w-[152px] text-center whitespace-nowrap">
                    {formatMonthLabel(selectedMonth)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedMonth(shiftMonth(selectedMonth, 1))}
                    aria-label="Próximo mês"
                    className="p-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {selectedMonth !== currentMonthKey && (
                  <button
                    type="button"
                    onClick={() => setSelectedMonth(currentMonthKey)}
                    className="px-3 py-2 text-xs font-medium text-teal-700 dark:text-teal-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Mês atual
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Loading Skeleton vs Active View */}
          {dataLoading ? (
            <div className="space-y-6" aria-busy="true" aria-label="Carregando dados financeiros">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl h-28 animate-pulse" />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl h-72 animate-pulse" />
                <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl h-72 animate-pulse" />
              </div>
            </div>
          ) : (
            <>
              {activeSection === 'overview' && (
                <OverviewView
                  onNewTransaction={() => openNewTransaction()}
                  onEditTransaction={openEditTransaction}
                />
              )}
              {activeSection === 'transactions' && (
                <TransactionsView
                  onNewTransaction={() => openNewTransaction()}
                  onEditTransaction={openEditTransaction}
                />
              )}
              {activeSection === 'cards' && (
                <CreditCardsView
                  onNewCardPurchase={(cardId) => openNewTransaction(cardId)}
                  onEditTransaction={openEditTransaction}
                />
              )}
              {activeSection === 'budgets' && <BudgetsView />}
              {activeSection === 'goals' && <GoalsView />}
              {activeSection === 'categories' && <CategoriesView />}
            </>
          )}
        </main>
      </div>

      {/* Global Transaction Create / Edit Modal */}
      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
          setDefaultCardForModal('');
        }}
        editingTransaction={editingTx}
        defaultCardId={defaultCardForModal}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FinanceProvider>
        <WorkspaceShell />
      </FinanceProvider>
    </ErrorBoundary>
  );
}
