import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Plus,
  ReceiptIndianRupee,
} from 'lucide-react';
import { toast } from 'sonner';
import { completeDutyAssignment } from '@/modules/duties/api';
import { fetchExpensesOverview } from '@/modules/expenses/api';
import { fetchDashboard } from '@/modules/rooms/api';
import { toUserFacingError } from '@/shared/api/error-mapper';
import {
  ButtonSpinner,
  DashboardSkeleton,
  EmptyState,
  ErrorBanner,
} from '@/shared/components/StateFeedback';
import { formatInrFromPaise, formatSignedInrFromPaise } from '@/shared/utils/money';

const TX_TILE_COLORS = [
  'bg-[var(--color-peach-soft)]',
  'bg-[var(--color-sky-soft)]',
  'bg-[var(--color-green-soft)]',
  'bg-[var(--color-sand-soft)]',
] as const;

export function DashboardPage() {
  const queryClient = useQueryClient();

  const dashboardQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: fetchDashboard,
    retry: false,
  });

  const expensesQuery = useQuery({
    queryKey: ['expenses-overview'],
    queryFn: fetchExpensesOverview,
    enabled: Boolean(dashboardQuery.data),
    retry: false,
  });

  const completeMutation = useMutation({
    mutationFn: completeDutyAssignment,
    onSuccess: () => {
      toast.success('Duty completed');
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['duties'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  if (dashboardQuery.isLoading) {
    return <DashboardSkeleton />;
  }

  if (dashboardQuery.isError) {
    return <ErrorBanner error={dashboardQuery.error} onRetry={() => void dashboardQuery.refetch()} />;
  }

  const activeData = dashboardQuery.data;
  if (!activeData) {
    return null;
  }

  const recentExpenses = expensesQuery.data?.expenses.slice(0, 3) ?? [];
  const featuredDuty = activeData.todayDuties[0] ?? null;
  const secondaryDuties = activeData.todayDuties.slice(1);

  return (
    <div className="space-y-6">
      <section aria-labelledby="balance-heading" className="hero-balance-card p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="balance-heading" className="text-[var(--text-sm)] font-medium opacity-80">
            Balance
          </h2>
          <span className="px-3 py-1 rounded-full bg-[var(--color-paper-2)] text-[var(--color-ink)] text-[var(--text-xs)] font-semibold">
            {activeData.room.name}
          </span>
        </div>

        <div>
          <p className="font-display text-[2.5rem] leading-none font-bold tracking-[var(--tracking-display)] font-mono-num">
            {formatSignedInrFromPaise(activeData.selfBalance.netBalancePaise)}
          </p>
          <p className="text-[var(--text-sm)] opacity-80 mt-2">
            {activeData.selfBalance.netBalancePaise > 0
              ? 'You are owed money'
              : activeData.selfBalance.netBalancePaise < 0
                ? 'You owe the room'
                : 'All settled up'}
          </p>
        </div>

        <dl className="flex items-center justify-between gap-4 border-t border-black/10 pt-3.5 m-0 text-[var(--text-xs)]">
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <dt className="opacity-75">You paid</dt>
            <dd className="m-0 font-semibold font-mono-num text-[var(--text-sm)]">
              {formatInrFromPaise(activeData.selfBalance.paidPaise)}
            </dd>
          </div>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <dt className="opacity-75">Your share</dt>
            <dd className="m-0 font-semibold font-mono-num text-[var(--text-sm)]">
              {formatInrFromPaise(activeData.selfBalance.sharePaise)}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-label="Quick actions" className="grid grid-cols-4 gap-2.5">
        <Link
          to="/expenses"
          className="list-card py-2.5 px-2 flex flex-col items-center justify-center gap-1 no-underline text-[var(--color-ink)] hover:bg-[var(--color-paper-3)]"
        >
          <ArrowDownLeft className="size-[18px]" aria-hidden="true" />
          <span className="text-[11px] font-medium">Settle</span>
        </Link>
        <Link
          to="/duties"
          className="list-card py-2.5 px-2 flex flex-col items-center justify-center gap-1 no-underline text-[var(--color-ink)] hover:bg-[var(--color-paper-3)]"
        >
          <ArrowLeftRight className="size-[18px]" aria-hidden="true" />
          <span className="text-[11px] font-medium">Swap</span>
        </Link>
        <Link
          to="/calendar"
          className="list-card py-2.5 px-2 flex flex-col items-center justify-center gap-1 no-underline text-[var(--color-ink)] hover:bg-[var(--color-paper-3)]"
        >
          <CalendarDays className="size-[18px]" aria-hidden="true" />
          <span className="text-[11px] font-medium">Calendar</span>
        </Link>
        <Link
          to="/expenses/new"
          className="py-2.5 px-2 rounded-[16px] cta-surface flex flex-col items-center justify-center gap-1 text-[11px] font-semibold no-underline shadow-[var(--shadow-card)]"
        >
          <Plus className="size-[18px]" aria-hidden="true" />
          <span>Add</span>
        </Link>
      </section>

      <section aria-labelledby="coming-up-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="coming-up-heading" className="text-[var(--text-section)] font-semibold">
            Coming up today
          </h2>
          <Link to="/duties" className="text-[var(--text-xs)] font-semibold text-[var(--color-muted)] no-underline">
            View all
          </Link>
        </div>

        {!featuredDuty ? (
          <EmptyState
            title="No duties scheduled today"
            description="When recurring chores are assigned, today's schedule appears here."
            action={
              <Link to="/duties" className="btn btn--primary no-underline">
                View duties
              </Link>
            }
          />
        ) : (
          <div className="space-y-2.5">
            <div className="list-card p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="icon-tile size-12 flex-col shrink-0">
                  <span className="text-[10px] font-medium text-[var(--color-muted)]">
                    {featuredDuty.assignedDate.slice(5, 7)}
                  </span>
                  <span className="text-[var(--text-md)] font-bold leading-none font-mono-num">
                    {featuredDuty.assignedDate.slice(8)}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-[var(--text-md)] font-semibold text-[var(--color-ink)] truncate">
                    {featuredDuty.title}
                  </p>
                  <p className="text-[var(--text-xs)] text-[var(--color-muted)] truncate">
                    {featuredDuty.assignedMemberName}, {featuredDuty.difficultyPoints} pts
                  </p>
                </div>
              </div>

              {featuredDuty.status === 'PENDING' ? (
                <button
                  type="button"
                  disabled={completeMutation.isPending}
                  onClick={() => completeMutation.mutate(featuredDuty.id)}
                  aria-label={`Complete ${featuredDuty.title}`}
                  className="size-10 rounded-full cta-surface inline-flex items-center justify-center shrink-0 cursor-pointer border-0"
                >
                  {completeMutation.isPending ? (
                    <ButtonSpinner />
                  ) : (
                    <Check className="size-4" aria-hidden="true" />
                  )}
                </button>
              ) : (
                <Link
                  to="/duties"
                  aria-label="Open duties"
                  className="size-10 rounded-full cta-surface inline-flex items-center justify-center shrink-0 no-underline"
                >
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
              )}
            </div>

            {secondaryDuties.map((duty) => (
              <div key={duty.id} className="list-card p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[var(--text-sm)] font-semibold text-[var(--color-ink)] truncate">
                    {duty.title}
                  </p>
                  <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                    Assigned to {duty.assignedMemberName}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-[var(--color-paper-3)] text-[var(--text-xs)] font-medium text-[var(--color-ink-2)] shrink-0">
                  {duty.status === 'COMPLETED' ? 'Completed' : 'Pending'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="recent-tx-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="recent-tx-heading" className="text-[var(--text-section)] font-semibold">
            Transactions
          </h2>
          <Link to="/expenses" className="text-[var(--text-xs)] font-semibold text-[var(--color-muted)] no-underline">
            View all
          </Link>
        </div>

        {recentExpenses.length === 0 ? (
          <EmptyState
            title="No expenses logged yet"
            description="Record shared groceries, rent, or utility bills to track splits."
            action={
              <Link to="/expenses/new" className="btn btn--primary no-underline">
                Add expense
              </Link>
            }
          />
        ) : (
          <ul className="space-y-2.5 m-0 p-0 list-none">
            {recentExpenses.map((expense, idx) => {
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
                      <p className="text-[var(--text-xs)] text-[var(--color-muted)] truncate">
                        Paid by {expense.paidByNames.join(', ')}, {expense.occurredAt}
                      </p>
                    </div>
                  </div>
                  <span className="text-[var(--text-sm)] font-semibold font-mono-num text-[var(--color-ink)] shrink-0">
                    {formatInrFromPaise(expense.amountPaise)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
