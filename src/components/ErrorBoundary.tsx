import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Ocorreu um erro inesperado.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyText =
        'Não foi possível concluir a operação com o banco de dados. Tente recarregar a página.';
      if (this.state.errorMessage.includes('Quota exceeded')) {
        friendlyText =
          'O limite diário gratuito de leituras do Firestore foi atingido. A cota é redefinida no dia seguinte.';
      } else if (this.state.errorMessage.includes('Missing or insufficient permissions')) {
        friendlyText =
          'Sua sessão não possui permissão para esta operação. Faça login novamente para sincronizar.';
      }

      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
            <h1 className="text-xl font-bold text-slate-900">
              Algo interrompeu a sincronização
            </h1>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              {friendlyText}
            </p>
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Recarregar painel
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, errorMessage: '' })}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Tentar continuar
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
