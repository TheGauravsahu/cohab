import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  type ExpensesOverviewResponse,
  fetchExpensesOverview,
  recordSettlement,
} from '@/modules/expenses/api';
import { toUserFacingError } from '@/shared/api/error-mapper';
import {
  ButtonSpinner,
  EmptyState,
  ErrorBanner,
  ExpensesSkeleton,
} from '@/shared/components/StateFeedback';
import {
  CONCEPT_BALANCES,
  CONCEPT_EXPENSES,
  CONCEPT_SETTLEMENTS,
} from '@/shared/data/concept-preview';
import type { SuggestedSettlement } from '@/shared/types/domain';
import { formatInrFromPaise, formatSignedInrFromPaise } from '@/shared/utils/money';
import { useSessionStore } from '@/stores/session-store';

export function ExpensesPage() {
  const queryClient = useQueryClient();
  const isPreviewConceptEnabled = useSessionStore((s) => s.isPreviewConceptEnabled);
  const setPreviewConceptEnabled = useSessionStore((s) => s.setPreviewConceptEnabled);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  const query = useQuery({
    queryKey: ['expenses-overview'],
    queryFn: fetchExpensesOverview,
    enabled: !isPreviewConceptEnabled,
    retry: false,
  });

  const settleMutation = useMutation({
    mutationFn: (item: SuggestedSettlement) =>
      recordSettlement({
        fromMemberId: item.fromMemberId,
        toMemberId: item.toMemberId,
        amountPaise: item.amountPaise,
        billingMonth: new Date().toISOString().slice(0, 7),
        idempotencyKey: crypto.randomUUID(),
      }),
    onSuccess: () => {
      toast.success('Settlement recorded');
      void queryClient.invalidateQueries({ queryKey: ['expenses-overview'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const data: ExpensesOverviewResponse | null = isPreviewConceptEnabled
    ? {
        expenses: CONCEPT_EXPENSES,
        balances: CONCEPT_BALANCES,
        suggestedSettlements: CONCEPT_SETTLEMENTS,
      }
    : (query.data ?? null);

  const categories = useMemo(() => {
    if (!data) {
      return [];
    }
    return Array.from(new Set(data.expenses.map((e) => e.category)));
  }, [data]);

  const filteredExpenses = useMemo(() => {
    if (!data) {
      return [];
    }
    if (selectedCategory === 'ALL') {
      return data.expenses;
    }
    return data.expenses.filter((e) => e.category === selectedCategory);
  }, [data, selectedCategory]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-rule)] pb-4">
        <div className="space-y-1">
          <h1>Expenses &amp; settlements</h1>
          <p className="text-[var(--text-sm)] text-[var(--color-muted)]">
            Track shared room spending, individual balances, and simplified repayments.
          </p>
        </div>
        <Link to="/expenses/new" className="btn btn--primary no-underline">
          <Plus className="size-4" aria-hidden="true" />
          <span>Add expense</span>
        </Link>
      </header>

      {!isPreviewConceptEnabled && query.isLoading ? <ExpensesSkeleton /> : null}

      {!isPreviewConceptEnabled && query.isError ? (
        <ErrorBanner
          error={query.error}
          onRetry={() => void query.refetch()}
          extraAction={
            <button
              type="button"
              onClick={() => setPreviewConceptEnabled(true)}
              className="btn"
            >
              Preview Room 404 concept
            </button>
          }
        />
      ) : null}

      {data ? (
        <>
          <section aria-labelledby="balances-table-heading" className="space-y-3">
            <h2 id="balances-table-heading">Member balances</h2>
            <div className="surface-panel overflow-x-auto">
              <table className="w-full border-collapse text-left text-[var(--text-sm)]">
                <thead>
                  <tr className="border-b border-[var(--color-rule)] text-[var(--text-xs)] text-[var(--color-muted)]">
                    <th className="py-3 px-4 font-medium">Member</th>
                    <th className="py-3 px-4 font-medium text-right">Paid</th>
                    <th className="py-3 px-4 font-medium text-right">Share</th>
                    <th className="py-3 px-4 font-medium text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {data.balances.map((row) => (
                    <tr key={row.memberId} className="border-b border-[var(--color-rule)] last:border-b-0">
                      <td className="py-3 px-4 font-medium">{row.displayName}</td>
                      <td className="py-3 px-4 text-right font-mono-num">
                        {formatInrFromPaise(row.paidPaise)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num">
                        {formatInrFromPaise(row.sharePaise)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-semibold font-mono-num ${
                          row.netBalancePaise > 0
                            ? 'text-[var(--color-green)]'
                            : row.netBalancePaise < 0
                              ? 'text-[var(--color-error)]'
                              : 'text-[var(--color-muted)]'
                        }`}
                      >
                        {formatSignedInrFromPaise(row.netBalancePaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="settlements-heading" className="space-y-3">
            <h2 id="settlements-heading">Suggested settlements</h2>
            {data.suggestedSettlements.length === 0 ? (
              <EmptyState
                title="Everyone is settled up"
                description="All member balances are currently at zero."
              />
            ) : (
              <ul className="ruled-list m-0 p-0 list-none">
                {data.suggestedSettlements.map((s) => {
                  const isSettling =
                    settleMutation.isPending && settleMutation.variables?.id === s.id;
                  return (
                    <li key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                      <span>
                        <strong className="font-medium">{s.fromName}</strong> pays{' '}
                        <strong className="font-medium">{s.toName}</strong>
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold font-mono-num">
                          {formatInrFromPaise(s.amountPaise)}
                        </span>
                        {!isPreviewConceptEnabled ? (
                          <button
                            type="button"
                            disabled={isSettling}
                            onClick={() => settleMutation.mutate(s)}
                            className="btn min-h-9 px-3 text-[var(--text-xs)]"
                          >
                            {isSettling ? <ButtonSpinner label="Settling..." /> : 'Mark settled'}
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="expenses-list-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="expenses-list-heading">Recent expenses</h2>
              <div className="flex items-center gap-2">
                <label htmlFor="category-filter" className="text-[var(--text-xs)] text-[var(--color-muted)]">
                  Category
                </label>
                <select
                  id="category-filter"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="field-input min-h-9 w-auto"
                >
                  <option value="ALL">All categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredExpenses.length === 0 ? (
              <EmptyState
                title="No expenses match this filter"
                description="Add a shared bill or switch the category filter."
                action={
                  <Link to="/expenses/new" className="btn btn--primary no-underline">
                    Add first expense
                  </Link>
                }
              />
            ) : (
              <ul className="ruled-list m-0 p-0 list-none">
                {filteredExpenses.map((expense) => (
                  <li key={expense.id} className="py-3.5 flex items-start justify-between gap-4">
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-medium text-[var(--color-ink)]">{expense.title}</p>
                      <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                        {expense.category}, paid by {expense.paidByNames.join(', ')} ({expense.occurredAt})
                      </p>
                    </div>
                    <p className="font-semibold font-mono-num shrink-0">
                      {formatInrFromPaise(expense.amountPaise)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
