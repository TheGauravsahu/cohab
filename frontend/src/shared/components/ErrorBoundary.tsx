import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  readonly children: ReactNode;
}

interface ErrorBoundaryState {
  readonly hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error('[cohab] React boundary caught:', error, info);
    }
  }

  public override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center p-6 bg-[var(--color-paper)] text-[var(--color-ink)]">
          <section role="alert" className="surface-panel max-w-md w-full p-6 space-y-4">
            <h1 className="text-[var(--text-xl)] font-semibold">Something went wrong</h1>
            <p className="text-[var(--text-sm)] text-[var(--color-muted)]">
              We ran into an unexpected problem loading this page. Reload to get back on track.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn btn--primary"
            >
              Reload page
            </button>
          </section>
        </div>
      );
    }

    return this.props.children;
  }
}
