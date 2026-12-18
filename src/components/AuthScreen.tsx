import { ArrowRight, CreditCard, FolderTree, PiggyBank, Target } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';

export function AuthScreen() {
  const { signInWithGoogle, authError } = useFinance();

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-6 flex items-center justify-between gap-8">
        <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Vértice Finanças
        </span>
        <button
          type="button"
          onClick={signInWithGoogle}
          className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Entrar com Google
        </button>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-sm font-medium text-teal-700">
            Controle financeiro pessoal em tempo real
          </p>
          <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] max-w-2xl">
            Clareza mensal sobre cada gasto, fatura, orçamento e objetivo.
          </h1>
          <p className="text-base text-slate-600 leading-relaxed max-w-xl">
            Organize suas receitas e despesas com hierarquia obrigatória de categorias e
            subcategorias, acompanhe limites e parcelamentos no cartão de crédito e mantenha
            seus planos financeiros sincronizados na sua conta.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-4">
            <button
              type="button"
              onClick={signInWithGoogle}
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Continuar com conta Google</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-xs text-slate-500">
              Seus dados ficam isolados e protegidos na sua conta pessoal.
            </span>
          </div>

          {authError && (
            <p role="alert" className="text-sm text-red-700 pt-1">
              {authError}
            </p>
          )}
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            <div className="p-6 flex items-start gap-4">
              <FolderTree className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Categorias com subcategorias obrigatórias
                </h2>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Detalhe gastos de Alimentação em Supermercado, Restaurantes ou Delivery
                  para enxergar exatamente onde o dinheiro vai.
                </p>
              </div>
            </div>

            <div className="p-6 flex items-start gap-4">
              <CreditCard className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Cartões de crédito, fechamento e parcelas
                </h2>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Controle limite disponível, compras parceladas distribuídas automaticamente
                  nas faturas futuras e quitação mensal.
                </p>
              </div>
            </div>

            <div className="p-6 flex items-start gap-4">
              <PiggyBank className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Orçamentos mensais por categoria e subcategoria
                </h2>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Defina tetos de gasto por mês, receba alertas visuais claros ao atingir 80%
                  do limite e copie planejamentos entre meses.
                </p>
              </div>
            </div>

            <div className="p-6 flex items-start gap-4">
              <Target className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Objetivos financeiros com cálculo de aporte
                </h2>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Acompanhe reserva de emergência, viagens ou compras planejadas com aporte
                  mensal sugerido até a data meta.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
