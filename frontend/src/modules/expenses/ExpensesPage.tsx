import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Check, Plus, ReceiptIndianRupee } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  fetchExpensesOverview,
  recordSettlement,
} from '@/modules/expenses/api';
import { ExpenseAnalyticsCard } from '@/modules/expenses/ExpenseAnalyticsCard';
import { toUserFacingError } from '@/shared/api/error-mapper';
import { AvatarCircle } from '@/shared/components/AvatarBadge';
import {
  ButtonSpinner,
  EmptyState,
  ErrorBanner,
  ExpensesSkeleton,
} from '@/shared/components/StateFeedback';
import type { SuggestedSettlement } from '@/shared/types/domain';
import { formatInrFromPaise, formatSignedInrFromPaise } from '@/shared/utils/money';

type ExpenseTab = 'ALL' | 'BALANCES' | 'SETTLEMENTS';

const TX_TILE_COLORS = [
  'bg-[var(--color-peach-soft)]',
  'bg-[var(--color-sky-soft)]',
  'bg-[var(--color-green-soft)]',
  'bg-[var(--color-sand-soft)]',
] as const;

export function ExpensesPage() {
  const queryClient = useQueryClient();
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [activeTab, setActiveTab] = useState<ExpenseTab>('ALL');

  const query = useQuery({
    queryKey: ['expenses-overview'],
    queryFn: fetchExpensesOverview,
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

  const data = query.data ?? null;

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
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <h1>Expenses</h1>

        </div>
        <Link to="/expenses/new" className="btn btn--primary btn--compact no-underline">
          <Plus className="size-4" aria-hidden="true" />
          <span>Add expense</span>
        </Link>
      </header>

      {query.isLoading ? <ExpensesSkeleton /> : null}

      {query.isError ? (
        <ErrorBanner error={query.error} onRetry={() => void query.refetch()} />
      ) : null}

      {data ? (
        <>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label="Expense sections">
            {(
              [
                { id: 'ALL', label: 'Analytics' },
                { id: 'BALANCES', label: 'Balances' },
                { id: 'SETTLEMENTS', label: 'Settle up' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`btn btn--compact ${activeTab === tab.id ? 'btn--primary' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'ALL' ? <ExpenseAnalyticsCard expenses={data.expenses} /> : null}

          {activeTab === 'BALANCES' ? (
            <section aria-labelledby="balances-heading" className="space-y-3">
              <h2 id="balances-heading" className="text-[var(--text-section)] font-semibold">
                Member balances
              </h2>
              <ul className="space-y-2.5 m-0 p-0 mt-4 list-none">
                {data.balances.map((row, idx) => (
                  <li
                    key={row.memberId}
                    className="list-card p-4 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarCircle name={row.displayName} index={idx} size="sm" />
                      <div className="min-w-0">
                        <p className="text-[var(--text-sm)] font-semibold text-[var(--color-ink)]">
                          {row.displayName}
                        </p>
                        <p className="text-[var(--text-xs)] text-[var(--color-muted)] font-mono-num">
                          Paid {formatInrFromPaise(row.paidPaise)}, Share {formatInrFromPaise(row.sharePaise)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-[var(--text-sm)] font-bold font-mono-num shrink-0 ${row.netBalancePaise > 0
                          ? 'text-[var(--color-green)]'
                          : row.netBalancePaise < 0
                            ? 'text-[var(--color-error)]'
                            : 'text-[var(--color-muted)]'
                        }`}
                    >
                      {formatSignedInrFromPaise(row.netBalancePaise)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {activeTab === 'SETTLEMENTS' || data.suggestedSettlements.length > 0 ? (
            <section aria-labelledby="settlements-heading" className="space-y-3">
              <h2 id="settlements-heading" className="text-[var(--text-section)] font-semibold">
                Suggested settlements
              </h2>
              {data.suggestedSettlements.length === 0 ? (
                <EmptyState
                  title="Everyone is settled up"
                  description="All member balances are currently at zero."
                />
              ) : (
                <ul className="space-y-2.5 m-0 p-0 list-none mt-4">
                  {data.suggestedSettlements.map((s) => {
                    const isSettling =
                      settleMutation.isPending && settleMutation.variables?.id === s.id;
                    return (
                      <li
                        key={s.id}
                        className="list-card p-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5">
                          <p className="text-[var(--text-sm)] font-semibold text-[var(--color-ink)]">
                            {s.fromName} pays {s.toName}
                          </p>
                          <p className="text-[var(--text-xs)] text-[var(--color-muted)] font-mono-num">
                            {formatInrFromPaise(s.amountPaise)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isSettling}
                          onClick={() => settleMutation.mutate(s)}
                          className="btn btn--primary btn--compact"
                        >
                          {isSettling ? (
                            <ButtonSpinner label="Settling..." />
                          ) : (
                            <>
                              <Check className="size-3.5" aria-hidden="true" />
                              <span>Mark settled</span>
                            </>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ) : null}

          <section aria-labelledby="expenses-list-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="expenses-list-heading" className="text-[var(--text-section)] font-semibold">
                Transactions
              </h2>
              {categories.length > 0 ? (
                <select
                  aria-label="Filter by category"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="field-input min-h-9 w-auto py-1 text-[var(--text-xs)]"
                >
                  <option value="ALL">All categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            {filteredExpenses.length === 0 ? (
              <EmptyState
                title="No expenses logged yet"
                description="Add a shared bill to start splitting automatically."
                action={
                  <Link to="/expenses/new" className="btn btn--primary no-underline">
                    Add first expense
                  </Link>
                }
              />
            ) : (
              <ul className="space-y-2.5 m-0 p-0 list-none">
                {filteredExpenses.map((expense, idx) => {
                  const tileTone = TX_TILE_COLORS[idx % TX_TILE_COLORS.length] ?? TX_TILE_COLORS[0];
                  return (
                    <li
                      key={expense.id}
                      className="list-card p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`size-10 rounded-[12px] inline-flex items-center justify-center shrink-0 ${tileTone}`}>
                          <ReceiptIndianRupee className="size-4 text-[var(--color-ink)]" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[var(--text-sm)] font-semibold text-[var(--color-ink)] truncate">
                            {expense.title}
                          </p>
                          <p className="text-[var(--text-xs)] text-[var(--color-green)] font-medium">
                            Paid by {expense.paidByNames.join(', ')} ({expense.occurredAt})
                          </p>
                        </div>
                      </div>
                      <span className="text-[var(--text-sm)] font-bold font-mono-num text-[var(--color-ink)] shrink-0">
                        {formatInrFromPaise(expense.amountPaise)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
