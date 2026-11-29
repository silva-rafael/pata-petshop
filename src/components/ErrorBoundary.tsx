import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Ocorreu um erro inesperado na aplicação.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <h2 className="font-serif text-2xl font-semibold text-[#14261C]">
              Ops, algo não saiu como esperado
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Não foi possível concluir esta operação agora. Você pode recarregar a página para tentar novamente.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 bg-[#1E6B52] text-white text-sm font-medium rounded-lg hover:bg-[#16523E] transition-colors cursor-pointer"
            >
              Recarregar loja
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
