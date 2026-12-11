import { Component, type ErrorInfo, type ReactNode } from "react";
import { CircleAlert, RotateCcw } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : "Erro inesperado na aplicação.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[app] Erro capturado pela barreira:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="error-boundary">
          <div className="error-boundary__card">
            <div className="error-boundary__icon">
              <CircleAlert size={25} aria-hidden="true" />
            </div>
            <h1>Algo saiu do foco.</h1>
            <p>
              O Visual AI encontrou um erro inesperado. Recarregue a página para
              reiniciar a câmera e o detector com segurança.
            </p>
            {import.meta.env.DEV && <pre>{this.state.message}</pre>}
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => window.location.reload()}
            >
              <RotateCcw size={16} aria-hidden="true" />
              Recarregar Visual AI
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
