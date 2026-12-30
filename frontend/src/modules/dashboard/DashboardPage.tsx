import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeftRight, CalendarDays, CheckCircle2, HandCoins, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { completeDutyAssignment } from '@/modules/duties/api';
import { type DashboardResponse, fetchDashboard } from '@/modules/rooms/api';
import { toUserFacingError } from '@/shared/api/error-mapper';
import {
  ButtonSpinner,
  DashboardSkeleton,
  EmptyState,
  ErrorBanner,
} from '@/shared/components/StateFeedback';
import {
  CONCEPT_BALANCES,
  CONCEPT_DUTIES,
  CONCEPT_ROOM_SUMMARY,
} from '@/shared/data/concept-preview';
import { formatInrFromPaise, formatSignedInrFromPaise } from '@/shared/utils/money';
import { useSessionStore } from '@/stores/session-store';

export function DashboardPage() {
  const queryClient = useQueryClient();
  const isPreviewConceptEnabled = useSessionStore((s) => s.isPreviewConceptEnabled);
  const setPreviewConceptEnabled = useSessionStore((s) => s.setPreviewConceptEnabled);

  const dashboardQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: fetchDashboard,
    enabled: !isPreviewConceptEnabled,
    retry: false,
  });

  const completeMutation = useMutation({
    mutationFn: completeDutyAssignment,
    onSuccess: () => {
      toast.success('Duty marked as completed');
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['duties'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const activeData: DashboardResponse | null = isPreviewConceptEnabled
    ? {
        room: CONCEPT_ROOM_SUMMARY,
        selfBalance: CONCEPT_BALANCES[0]!,
        todayDuties: CONCEPT_DUTIES.filter((d) => d.assignedDate === '2026-09-14'),
      }
    : (dashboardQuery.data ?? null);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-rule)] pb-4">
        <div className="space-y-1">
          <p className="text-[var(--text-sm)] text-[var(--color-muted)]">
            {isPreviewConceptEnabled ? 'Monday, 14 September (Sample Room 404 concept)' : 'Member dashboard'}
          </p>
          <h1>{activeData ? activeData.room.name : 'Your shared room'}</h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/expenses/new" className="btn btn--primary no-underline">
            <Plus className="size-4" aria-hidden="true" />
            <span>Add expense</span>
          </Link>
          <Link to="/calendar" className="btn no-underline">
            <CalendarDays className="size-4" aria-hidden="true" />
            <span>Calendar</span>
          </Link>
        </div>
      </header>

      {!isPreviewConceptEnabled && dashboardQuery.isLoading ? <DashboardSkeleton /> : null}

      {!isPreviewConceptEnabled && dashboardQuery.isError ? (
        <ErrorBanner
          error={dashboardQuery.error}
          onRetry={() => void dashboardQuery.refetch()}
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

      {activeData ? (
        <>
          <section aria-labelledby="balance-heading" className="surface-panel p-5 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <h2 id="balance-heading" className="text-[var(--text-sm)] font-medium text-[var(--color-muted)]">
                  Your net balance
                </h2>
                <p
                  className={`font-display text-[var(--text-3xl)] font-semibold font-mono-num mt-1 ${
                    activeData.selfBalance.netBalancePaise >= 0
                      ? 'text-[var(--color-green)]'
                      : 'text-[var(--color-error)]'
                  }`}
                >
                  {formatSignedInrFromPaise(activeData.selfBalance.netBalancePaise)}
                </p>
                <p className="text-[var(--text-sm)] text-[var(--color-muted)] mt-1">
                  {activeData.selfBalance.netBalancePaise > 0
                    ? 'You are owed money'
                    : activeData.selfBalance.netBalancePaise < 0
                      ? 'You owe the room'
                      : 'All settled up'}
                </p>
              </div>

              <dl className="flex gap-8 m-0">
                <div>
                  <dt className="text-[var(--text-xs)] text-[var(--color-muted)] font-medium">You paid</dt>
                  <dd className="m-0 mt-0.5 text-[var(--text-lg)] font-semibold font-mono-num">
                    {formatInrFromPaise(activeData.selfBalance.paidPaise)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-xs)] text-[var(--color-muted)] font-medium">Your share</dt>
                  <dd className="m-0 mt-0.5 text-[var(--text-lg)] font-semibold font-mono-num">
                    {formatInrFromPaise(activeData.selfBalance.sharePaise)}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          <section aria-labelledby="duties-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 id="duties-heading" className="text-[var(--text-section)] font-semibold">
                Today&apos;s duties
              </h2>
              <Link to="/duties" className="text-[var(--text-sm)] font-medium text-[var(--color-ink-2)]">
                All duties
              </Link>
            </div>

            {activeData.todayDuties.length === 0 ? (
              <EmptyState
                title="No duties scheduled today"
                description="Once the Room Head configures recurring chores, today's assignments appear here."
                action={
                  <Link to="/duties" className="btn no-underline">
                    View duty schedule
                  </Link>
                }
              />
            ) : (
              <ul className="ruled-list m-0 p-0 list-none">
                {activeData.todayDuties.map((duty) => {
                  const isCompleting =
                    completeMutation.isPending && completeMutation.variables === duty.id;
                  return (
                    <li
                      key={duty.id}
                      className="py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--color-ink)]">{duty.title}</p>
                        <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                          Assigned to {duty.assignedMemberName}, {duty.difficultyPoints} pts
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[var(--text-xs)] font-medium text-[var(--color-ink-2)] whitespace-nowrap">
                          {duty.status === 'COMPLETED' ? 'Completed' : 'Pending'}
                        </span>
                        {!isPreviewConceptEnabled && duty.status === 'PENDING' ? (
                          <button
                            type="button"
                            disabled={isCompleting}
                            onClick={() => completeMutation.mutate(duty.id)}
                            className="btn min-h-9 px-3 text-[var(--text-xs)]"
                          >
                            {isCompleting ? <ButtonSpinner label="Saving..." /> : 'Mark done'}
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="actions-heading" className="space-y-3">
            <h2 id="actions-heading" className="text-[var(--text-section)] font-semibold">
              Quick actions
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Link to="/expenses/new" className="btn no-underline justify-start">
                <Plus className="size-4" aria-hidden="true" />
                <span>Add expense</span>
              </Link>
              <Link to="/calendar" className="btn no-underline justify-start">
                <CalendarDays className="size-4" aria-hidden="true" />
                <span>Calendar</span>
              </Link>
              <Link to="/duties" className="btn no-underline justify-start">
                <ArrowLeftRight className="size-4" aria-hidden="true" />
                <span>Swap duty</span>
              </Link>
              <Link to="/expenses" className="btn no-underline justify-start">
                <HandCoins className="size-4" aria-hidden="true" />
                <span>Settle up</span>
              </Link>
            </div>
          </section>

          {isPreviewConceptEnabled ? (
            <p className="text-[var(--text-xs)] text-[var(--color-muted)] flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
              <span>Showing illustrative Room 404 concept data from the product spec.</span>
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
