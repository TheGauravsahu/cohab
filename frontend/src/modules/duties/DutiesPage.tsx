import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, Check, ChevronDown, Settings2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  autoAssignDuties,
  completeDutyAssignment,
  createDutyAssignment,
  exemptMemberFromDuties,
  fetchDuties,
  fetchDutySwapRequests,
  fetchDutyTemplates,
  fetchDutySwaps,
  reassignDutyAssignment,
  removeDutyAssignment,
  requestDutySwap,
  respondToDutySwap,
} from '@/modules/duties/api';
import { AutoAssignDrawer } from '@/modules/duties/components/AutoAssignDrawer';
import { ManageDutyDrawer } from '@/modules/duties/components/ManageDutyDrawer';
import { MemberAbsenceDrawer } from '@/modules/duties/components/MemberAbsenceDrawer';
import { SwapDutyDialog } from '@/modules/duties/components/SwapDutyDialog';
import { fetchRoomOverview } from '@/modules/rooms/api';
import { toUserFacingError } from '@/shared/api/error-mapper';
import {
  ButtonSpinner,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
} from '@/shared/components/StateFeedback';
import { useSessionStore } from '@/stores/session-store';

type DutyFilter = 'ALL' | 'PENDING' | 'COMPLETED' | 'SWAPS_DUE';

const CreateDutySchema = z.object({
  title: z.string().trim().min(2, 'Enter a duty name such as Fill drinking water.'),
  assignedMemberId: z.string().min(1, 'Select a roommate.'),
  assignedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date.'),
  difficultyPoints: z.coerce.number().int().min(1).max(10),
});

const swapRequestsQuery = useQuery({
  queryKey: ['duty-swap-requests'],
  queryFn: fetchDutySwapRequests,
  retry: false,
});

export function DutiesPage() {
  const queryClient = useQueryClient();
  const sessionUser = useSessionStore((s) => s.sessionUser);
  const isHead = sessionUser?.role === 'ROOM_HEAD';

  const [filter, setFilter] = useState<DutyFilter>('ALL');
  const [autoAssignOpen, setAutoAssignOpen] = useState(false);
  const [absenceDrawerOpen, setAbsenceDrawerOpen] = useState(false);
  const [manageDutyId, setManageDutyId] = useState<string | null>(null);
  const [swapDialogState, setSwapDialogState] = useState<{
    readonly dutyId: string;
    readonly initialTargetMemberId?: string;
  } | null>(null);
  const [title, setTitle] = useState('');
  const [selectedTemplateKey, setSelectedTemplateKey] = useState('');
  const [assignedMemberId, setAssignedMemberId] = useState('');
  const [assignedDate, setAssignedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [difficultyPoints, setDifficultyPoints] = useState('2');
  const [formError, setFormError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['duties'],
    queryFn: fetchDuties,
    retry: false,
  });

  const swapsQuery = useQuery({
    queryKey: ['duty-swaps'],
    queryFn: fetchDutySwaps,
    retry: false,
  });

  const templatesQuery = useQuery({
    queryKey: ['duty-templates'],
    queryFn: fetchDutyTemplates,
    enabled: isHead,
    retry: false,
  });

  const roomQuery = useQuery({
    queryKey: ['room-overview'],
    queryFn: fetchRoomOverview,
    enabled: Boolean(sessionUser),
    retry: false,
  });

  const members = useMemo(
    () => roomQuery.data?.members.filter((m) => m.isActive) ?? [],
    [roomQuery.data],
  );

  useEffect(() => {
    const firstMember = members[0];
    if (firstMember && !assignedMemberId) {
      setAssignedMemberId(firstMember.id);
    }
  }, [members, assignedMemberId]);

  useEffect(() => {
    const templates = templatesQuery.data ?? [];
    if (!templates.some((template) => template.key === selectedTemplateKey)) {
      const firstTemplate = templates[0];
      if (firstTemplate) {
        setSelectedTemplateKey(firstTemplate.key);
        setTitle(firstTemplate.title);
        setDifficultyPoints(String(firstTemplate.defaultDifficultyPoints));
      }
    }
  }, [selectedTemplateKey, templatesQuery.data]);

  const completeMutation = useMutation({
    mutationFn: completeDutyAssignment,
    onSuccess: () => {
      toast.success('Duty completed');
      void queryClient.invalidateQueries({ queryKey: ['duties'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const createMutation = useMutation({
    mutationFn: createDutyAssignment,
    onSuccess: () => {
      toast.success('Duty assigned');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['duties'] });
      void queryClient.invalidateQueries({ queryKey: ['duty-templates'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const autoAssignMutation = useMutation({
    mutationFn: autoAssignDuties,
    onSuccess: (result) => {
      if (result.assignments.length === 0) {
        toast.info('This task already has an assignment on every remaining date for that month.');
      } else {
        toast.success(`Assigned ${result.assignments.length} duties for the month`);
      }
      setAutoAssignOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['duties'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const reassignMutation = useMutation({
    mutationFn: reassignDutyAssignment,
    onSuccess: (result) => {
      toast.success(`Duty reassigned to ${result.assignment.assignedMemberName}`);
      setManageDutyId(null);
      void queryClient.invalidateQueries({ queryKey: ['duties'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const removeMutation = useMutation({
    mutationFn: removeDutyAssignment,
    onSuccess: () => {
      toast.success('Duty removed from the schedule');
      setManageDutyId(null);
      void queryClient.invalidateQueries({ queryKey: ['duties'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const exemptionMutation = useMutation({
    mutationFn: exemptMemberFromDuties,
    onSuccess: (result) => {
      toast.success(
        `Exemption applied. ${result.reassignedCount} pending ${result.reassignedCount === 1 ? 'duty was' : 'duties were'} redistributed.`,
      );
      setAbsenceDrawerOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['duties'] });
      void queryClient.invalidateQueries({ queryKey: ['duty-templates'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const requestSwapMutation = useMutation({
    mutationFn: requestDutySwap,
    onSuccess: () => {
      toast.success('Swap request sent. The selected roommate must accept it.');
      setSwapDialogState(null);
      void queryClient.invalidateQueries({ queryKey: ['duty-swap-requests'] });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const respondSwapMutation = useMutation({
    mutationFn: respondToDutySwap,
    onSuccess: (result) => {
      toast.success(
        result.status === 'ACCEPTED'
          ? result.resolution === 'SETTLED_DUE'
            ? 'Swap accepted and the matching due was settled.'
            : 'Swap accepted.'
          : 'Swap request declined.',
      );
      void queryClient.invalidateQueries({ queryKey: ['duty-swap-requests'] });
      void queryClient.invalidateQueries({ queryKey: ['duties'] });
      void queryClient.invalidateQueries({ queryKey: ['duty-swaps'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const duties = query.data ?? null;
  const openDues = swapsQuery.data?.openDues ?? [];
  const activeSwapDuty = useMemo(
    () => (swapDialogState && duties ? duties.find((d) => d.id === swapDialogState.dutyId) ?? null : null),
    [swapDialogState, duties],
  );
  const activeManageDuty = useMemo(
    () => (manageDutyId && duties ? duties.find((duty) => duty.id === manageDutyId) ?? null : null),
    [manageDutyId, duties],
  );

  const filteredDuties = useMemo(() => {
    if (!duties || filter === 'SWAPS_DUE') {
      return [];
    }
    if (filter === 'ALL') {
      return duties;
    }
    return duties.filter((d) => d.status === filter);
  }, [duties, filter]);

  const handleAssignDuty = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = CreateDutySchema.safeParse({
      title,
      assignedMemberId,
      assignedDate,
      difficultyPoints,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Check duty details.');
      return;
    }
    setFormError(null);
    createMutation.mutate(parsed.data);
  };

  const handleAutoAssign = (templateKey: string, month: string) => {
    autoAssignMutation.mutate({ templateKey, month });
  };

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <div className="space-y-1.5">
          <h1>Duties</h1>
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label="Filter duties">
          {(
            [
              { id: 'ALL', label: 'All' },
              { id: 'PENDING', label: 'Pending' },
              { id: 'COMPLETED', label: 'Completed' },
              { id: 'SWAPS_DUE', label: `Swaps due${openDues.length ? ` (${openDues.length})` : ''}` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`btn btn--compact ${filter === tab.id ? 'btn--primary' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {query.isLoading ? <LoadingSkeleton rows={4} /> : null}

      {query.isError ? (
        <ErrorBanner error={query.error} onRetry={() => void query.refetch()} />
      ) : null}

      {isHead && members.length > 0 ? (
        <section aria-labelledby="assign-duty-heading" className="surface-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="assign-duty-heading" className="text-[var(--text-section)] font-semibold">
              Assign a duty
            </h2>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setAutoAssignOpen(true)} className="btn btn--compact">
                <span>Auto-assign month</span>
              </button>
              <button
                type="button"
                onClick={() => setAbsenceDrawerOpen(true)}
                className="btn btn--compact"
              >
                <span>Set absence</span>
              </button>
            </div>
          </div>
          {templatesQuery.isError ? (
            <ErrorBanner error={templatesQuery.error} onRetry={() => void templatesQuery.refetch()} />
          ) : null}
          <form onSubmit={handleAssignDuty} noValidate className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="space-y-1">
              <label htmlFor="duty-title" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
                Duty
              </label>
              <div className="relative">
                <select
                  id="duty-title"
                  value={selectedTemplateKey}
                  onChange={(event) => {
                    const template = templatesQuery.data?.find((item) => item.key === event.target.value);
                    setSelectedTemplateKey(event.target.value);
                    if (template) {
                      setTitle(template.title);
                      setDifficultyPoints(String(template.defaultDifficultyPoints));
                    }
                  }}
                  disabled={templatesQuery.isLoading || templatesQuery.isError}
                  className="field-input field-input--pill appearance-none"
                  required
                >
                  {(templatesQuery.data ?? []).map((template) => (
                    <option key={template.key} value={template.key}>
                      {template.title}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="size-4 text-[var(--color-muted)] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="duty-member" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
                Assignee
              </label>
              <div className="relative">
                <select
                  id="duty-member"
                  value={assignedMemberId}
                  onChange={(e) => setAssignedMemberId(e.target.value)}
                  className="field-input field-input--pill appearance-none"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="size-4 text-[var(--color-muted)] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="duty-date" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
                Date
              </label>
              <input
                id="duty-date"
                type="date"
                value={assignedDate}
                onChange={(e) => setAssignedDate(e.target.value)}
                className="field-input field-input--pill font-mono-num"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="duty-points" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
                Difficulty (1-10)
              </label>
              <input
                id="duty-points"
                type="number"
                min={1}
                max={10}
                value={difficultyPoints}
                onChange={(e) => setDifficultyPoints(e.target.value)}
                className="field-input field-input--pill font-mono-num"
              />
            </div>

            <div className="sm:col-span-4 flex flex-wrap items-center justify-between gap-3">
              <p className="field-helper field-helper--error">{formError ?? ''}</p>
              <button
                type="submit"
                disabled={
                  createMutation.isPending ||
                  templatesQuery.isLoading ||
                  templatesQuery.isError ||
                  !selectedTemplateKey
                }
                className="btn btn--primary"
              >
                {createMutation.isPending ? <ButtonSpinner label="Assigning..." /> : 'Assign duty'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {swapRequestsQuery.isError ? (
        <ErrorBanner
          error={swapRequestsQuery.error}
          onRetry={() => void swapRequestsQuery.refetch()}
        />
      ) : null}
      {(swapRequestsQuery.data?.length ?? 0) > 0 ? (
        <section aria-labelledby="swap-requests-heading" className="surface-card p-4 space-y-3">
          <div className="space-y-0.5">
            <h2 id="swap-requests-heading" className="text-[var(--text-sm)] font-semibold">
              Swap requests
            </h2>
            <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
              Only the selected target can accept or decline an incoming request.
            </p>
          </div>
          <ul className="m-0 list-none space-y-2 p-0">
            {swapRequestsQuery.data?.map((request) => (
              <li key={request.id} className="list-card flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="truncate text-[var(--text-sm)] font-semibold">
                    {request.direction === 'INCOMING'
                      ? `${request.requesterName} requested ${request.dutyTitle}`
                      : `You requested ${request.targetName} take ${request.dutyTitle}`}
                  </p>
                  <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                    {request.direction === 'INCOMING' ? 'Your response is required' : 'Waiting for the selected roommate'}
                  </p>
                </div>
                {request.direction === 'INCOMING' ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn btn--primary btn--compact"
                      disabled={respondSwapMutation.isPending}
                      onClick={() => respondSwapMutation.mutate({ requestId: request.id, decision: 'ACCEPT' })}
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      className="btn btn--compact"
                      disabled={respondSwapMutation.isPending}
                      onClick={() => respondSwapMutation.mutate({ requestId: request.id, decision: 'DECLINE' })}
                    >
                      Decline
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {filter === 'SWAPS_DUE' ? (
        swapsQuery.isLoading ? (
          <LoadingSkeleton rows={2} />
        ) : swapsQuery.isError ? (
          <ErrorBanner error={swapsQuery.error} onRetry={() => void swapsQuery.refetch()} />
        ) : openDues.length === 0 ? (
          <EmptyState
            title="No swaps due"
            description="Any duties owed from previous swaps will appear here."
          />
        ) : (
          <section aria-labelledby="swaps-due-heading" className="surface-card p-4 space-y-3">
            <div className="space-y-0.5">
              <h2 id="swaps-due-heading" className="text-[var(--text-sm)] font-semibold">
                Swaps due
              </h2>
              <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                Duties owed from previous swaps. Swap the same duty back anytime to settle.
              </p>
            </div>
            <ul className="space-y-2 m-0 p-0 list-none">
              {openDues.map((due) => {
                const matchingPendingDuty =
                  duties?.find(
                    (d) =>
                      d.status === 'PENDING' &&
                      d.assignedMemberId === due.creditorMemberId &&
                      d.title.trim().toLowerCase().replace(/\s+/g, ' ') ===
                        due.dutyTitle.trim().toLowerCase().replace(/\s+/g, ' ') &&
                      d.assignedMemberId === sessionUser?.memberId,
                  ) ?? null;

                return (
                  <li
                    key={due.id}
                    className="list-card p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[var(--text-sm)] font-semibold text-[var(--color-ink)] truncate">
                        {due.debtorMemberName} owes {due.creditorMemberName}
                      </p>
                      <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                        {due.dutyTitle}, {due.difficultyPoints} pts
                      </p>
                    </div>
                    {matchingPendingDuty ? (
                      <button
                        type="button"
                        onClick={() =>
                          setSwapDialogState({
                            dutyId: matchingPendingDuty.id,
                            initialTargetMemberId: due.debtorMemberId,
                          })
                        }
                        className="btn btn--compact"
                      >
                        <ArrowLeftRight className="size-3.5" aria-hidden="true" />
                        <span>Swap back</span>
                      </button>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-[var(--color-paper-3)] text-[11px] font-semibold text-[var(--color-ink-2)]">
                        Due
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )
      ) : duties ? (
        filteredDuties.length === 0 ? (
          <EmptyState
            title="No duties in this view"
            description="Your Room Head can assign duties with difficulty points to build the room schedule."
          />
        ) : (
          <section className="space-y-3">
            <ul className="space-y-2.5 m-0 p-0 list-none">
              {filteredDuties.map((duty) => {
                const isCompleting =
                  completeMutation.isPending && completeMutation.variables === duty.id;
                return (
                  <li
                    key={duty.id}
                    className="list-card p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="icon-tile size-11 flex-col shrink-0">
                        <span className="text-[10px] font-medium text-[var(--color-muted)]">
                          {duty.assignedDate.slice(5, 7)}
                        </span>
                        <span className="text-[var(--text-sm)] font-bold leading-none font-mono-num">
                          {duty.assignedDate.slice(8)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[var(--text-sm)] font-semibold text-[var(--color-ink)] truncate">
                          {duty.title}
                        </p>
                        <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                          {duty.assignedMemberName}, {duty.difficultyPoints} pts
                          {duty.swappedFromMemberName
                            ? ` · Swapped from ${duty.swappedFromMemberName}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
                          duty.status === 'COMPLETED'
                            ? 'bg-[var(--color-green-soft)] text-[var(--color-green)]'
                            : 'bg-[var(--color-paper-3)] text-[var(--color-ink-2)]'
                        }`}
                      >
                        {duty.status === 'COMPLETED' ? 'Completed' : 'Pending'}
                      </span>
                      {duty.status === 'PENDING' &&
                      duty.assignedMemberId === sessionUser?.memberId ? (
                        <button
                          type="button"
                          disabled={isCompleting}
                          onClick={() => completeMutation.mutate(duty.id)}
                          aria-label={`Complete ${duty.title}`}
                          className="size-9 rounded-full cta-surface inline-flex items-center justify-center border-0 cursor-pointer"
                        >
                          {isCompleting ? <ButtonSpinner /> : <Check className="size-4" aria-hidden="true" />}
                        </button>
                      ) : null}
                      {duty.status === 'PENDING' &&
                      duty.assignedMemberId === sessionUser?.memberId ? (
                        <button
                          type="button"
                          onClick={() => setSwapDialogState({ dutyId: duty.id })}
                          aria-label={`Swap ${duty.title}`}
                          className="icon-circle-btn size-9"
                        >
                          <ArrowLeftRight className="size-4" aria-hidden="true" />
                        </button>
                      ) : null}
                      {duty.status === 'PENDING' && isHead ? (
                        <button
                          type="button"
                          onClick={() => setManageDutyId(duty.id)}
                          aria-label={`Manage ${duty.title}`}
                          className="icon-circle-btn size-9"
                        >
                          <Settings2 className="size-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )
      ) : null}

      {autoAssignOpen ? (
        <AutoAssignDrawer
          templates={templatesQuery.data ?? []}
          isLoading={templatesQuery.isLoading}
          error={templatesQuery.isError ? templatesQuery.error : undefined}
          isPending={autoAssignMutation.isPending}
          onRetry={() => void templatesQuery.refetch()}
          onClose={() => setAutoAssignOpen(false)}
          onConfirm={handleAutoAssign}
        />
      ) : null}

      {absenceDrawerOpen ? (
        <MemberAbsenceDrawer
          members={members}
          isPending={exemptionMutation.isPending}
          onClose={() => setAbsenceDrawerOpen(false)}
          onConfirm={(memberId, startDate, endDate) =>
            exemptionMutation.mutate({ memberId, startDate, endDate })
          }
        />
      ) : null}

      {activeManageDuty ? (
        <ManageDutyDrawer
          duty={activeManageDuty}
          members={members}
          isSaving={reassignMutation.isPending}
          isRemoving={removeMutation.isPending}
          onClose={() => setManageDutyId(null)}
          onReassign={(targetMemberId) =>
            reassignMutation.mutate({
              assignmentId: activeManageDuty.id,
              targetMemberId,
            })
          }
          onRemove={() => removeMutation.mutate(activeManageDuty.id)}
        />
      ) : null}

      {activeSwapDuty ? (
        <SwapDutyDialog
          duty={activeSwapDuty}
          members={members}
          openDues={openDues}
          initialTargetMemberId={swapDialogState?.initialTargetMemberId}
          isPending={requestSwapMutation.isPending}
          onClose={() => setSwapDialogState(null)}
          onConfirm={(targetMemberId) => requestSwapMutation.mutate({
            assignmentId: activeSwapDuty.id,
            targetMemberId,
            idempotencyKey: crypto.randomUUID(),
          })}
        />
      ) : null}
    </div>
  );
}
