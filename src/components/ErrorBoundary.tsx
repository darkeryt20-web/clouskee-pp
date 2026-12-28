import {Component, ErrorInfo, ReactNode} from 'react';
import {AlertTriangle, Home, RotateCw} from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Global application ErrorBoundary wrapping the root tree.
 * Never leaks stack traces or internal details on crash; renders a clean dark fallback card.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = {
    hasError: false,
  };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return {hasError: true};
  }

  public componentDidCatch(_error: Error, _errorInfo: ErrorInfo) {
    // Intentionally suppressed to prevent exposing runtime details in browser logs
  }

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#07030d] px-4 flex items-center justify-center text-white font-sans">
          <div className="w-full max-w-md rounded-2xl bg-[#0e071a] border border-purple-500/30 p-7 text-center shadow-[0_24px_80px_rgba(7,3,13,0.9)]">
            <div className="mx-auto w-12 h-12 rounded-full bg-rose-500/15 border border-rose-400/30 flex items-center justify-center mb-4">
              <AlertTriangle
                className="w-6 h-6 text-rose-400"
                aria-hidden="true"
              />
            </div>

            <h1 className="text-xl font-bold text-white">
              Something went wrong
            </h1>
            <p className="mt-2.5 text-xs sm:text-sm text-[#b2abc4] leading-relaxed">
              An unexpected error interrupted this view. Reload the page to
              continue safely.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6d28d9] to-[#8b5cf6] hover:brightness-110 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white cursor-pointer transition-all"
              >
                <RotateCw className="w-4 h-4" aria-hidden="true" />
                <span>Reload Page</span>
              </button>

              <a
                href="/"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#160b29] border border-purple-500/30 px-5 py-2.5 text-xs sm:text-sm font-semibold text-slate-200 hover:text-white transition-colors"
              >
                <Home className="w-4 h-4" aria-hidden="true" />
                <span>Home</span>
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
