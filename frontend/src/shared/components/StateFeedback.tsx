import { Link } from '@tanstack/react-router';
import { AlertTriangle, Loader2, Lock, RefreshCw, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { toUserFacingError } from '@/shared/api/error-mapper';

export function ButtonSpinner({ label }: { readonly label?: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      {label ? <span>{label}</span> : null}
    </span>
  );
}

export function PageLoader({ label = 'Loading...' }: { readonly label?: string }) {
  return (
    <div
      className="flex items-center justify-center gap-2.5 py-10 text-[var(--text-sm)] text-[var(--color-muted)]"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="size-5 animate-spin motion-reduce:animate-none text-[var(--color-accent)]" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }: { readonly rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }, (_, idx) => (
        <div key={idx} className="surface-card p-4 animate-pulse">
          <div className="h-4 w-1/3 rounded-full bg-[var(--color-paper-3)]" />
          <div className="mt-2.5 h-3 w-2/3 rounded-full bg-[var(--color-paper-3)]" />
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="surface-card p-6 animate-pulse space-y-3">
        <div className="h-3 w-28 rounded-full bg-[var(--color-paper-3)]" />
        <div className="h-10 w-44 rounded-full bg-[var(--color-paper-3)]" />
        <div className="h-3 w-36 rounded-full bg-[var(--color-paper-3)]" />
      </div>
      <LoadingSkeleton rows={3} />
    </div>
  );
}

export function ExpensesSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading expenses">
      <div className="surface-card p-5 animate-pulse space-y-3">
        <div className="h-4 w-1/4 rounded-full bg-[var(--color-paper-3)]" />
        <div className="h-24 w-full rounded-[14px] bg-[var(--color-paper-3)]" />
      </div>
      <LoadingSkeleton rows={4} />
    </div>
  );
}

export function RoomSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading room overview">
      <div className="surface-card p-6 animate-pulse space-y-3">
        <div className="mx-auto h-12 w-12 rounded-full bg-[var(--color-paper-3)]" />
        <div className="mx-auto h-8 w-36 rounded-full bg-[var(--color-paper-3)]" />
      </div>
      <LoadingSkeleton rows={3} />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  readonly title: string;
  readonly description: string;
  readonly action?: ReactNode;
}) {
  return (
    <section className="surface-card p-6 space-y-3">
      <h2 className="text-[var(--text-title)] font-semibold text-[var(--color-ink)]">{title}</h2>
      <p className="text-[var(--text-sm)] text-[var(--color-muted)]">{description}</p>
      {action ? <div className="pt-1">{action}</div> : null}
    </section>
  );
}

export function ErrorBanner({
  error,
  title,
  message,
  onRetry,
  extraAction,
}: {
  readonly error?: unknown;
  readonly title?: string;
  readonly message?: string;
  readonly onRetry?: () => void;
  readonly extraAction?: ReactNode;
}) {
  const normalized = error !== undefined ? toUserFacingError(error) : null;
  const resolvedTitle = title ?? normalized?.title ?? 'Something went wrong';
  const resolvedMessage =
    message ?? normalized?.message ?? 'We had trouble completing this request. Please try again.';
  const showRetry = Boolean(onRetry) && (normalized ? normalized.canRetry : true);
  const showSignIn = Boolean(normalized?.requiresAuth);

  return (
    <section
      role="alert"
      className="surface-card p-5 space-y-3.5"
    >
      <div className="flex items-start gap-3">
        <span
          className={`size-9 rounded-full inline-flex items-center justify-center shrink-0 ${
            showSignIn
              ? 'bg-[var(--color-paper-3)] text-[var(--color-ink)]'
              : 'bg-[var(--color-error-soft)] text-[var(--color-error)]'
          }`}
        >
          {showSignIn ? (
            <Lock className="size-4" aria-hidden="true" />
          ) : (
            <AlertTriangle className="size-4" aria-hidden="true" />
          )}
        </span>
        <div className="space-y-1 min-w-0">
          <h2 className="text-[var(--text-title)] font-semibold text-[var(--color-ink)]">{resolvedTitle}</h2>
          <p className="text-[var(--text-sm)] text-[var(--color-muted)]">{resolvedMessage}</p>
        </div>
      </div>
      {(showRetry || showSignIn || extraAction) ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {showSignIn ? (
            <Link to="/login" className="btn btn--primary no-underline">
              Sign in
            </Link>
          ) : null}
          {showRetry && onRetry ? (
            <button type="button" onClick={onRetry} className="btn">
              <RefreshCw className="size-4" aria-hidden="true" />
              <span>Try again</span>
            </button>
          ) : null}
          {extraAction}
        </div>
      ) : null}
    </section>
  );
}

export function OfflineBanner() {
  return (
    <div
      role="status"
      className="border-b border-[var(--color-rule)] bg-[var(--color-accent-soft)] px-4 py-2 text-[var(--text-xs)] text-[var(--color-ink)] flex items-center justify-center gap-2"
    >
      <WifiOff className="size-3.5 shrink-0" aria-hidden="true" />
      <span>Offline mode: viewing cached data. Settlements and duty swaps wait for connection.</span>
    </div>
  );
}

export function PermissionDeniedState({
  featureName,
}: {
  readonly featureName: string;
}) {
  return (
    <section className="surface-card p-6 space-y-2" role="alert">
      <div className="flex items-center gap-2.5 text-[var(--color-ink)]">
        <span className="icon-tile size-9">
          <Lock className="size-4" aria-hidden="true" />
        </span>
        <h2 className="text-[var(--text-title)] font-semibold">Room Head access required</h2>
      </div>
      <p className="text-[var(--text-sm)] text-[var(--color-muted)]">
        {featureName} is restricted to the Room Head account. Ask your Room Head if changes are needed.
      </p>
    </section>
  );
}
