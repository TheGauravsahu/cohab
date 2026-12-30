import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, Check, ChevronDown } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  completeDutyAssignment,
  createDutyAssignment,
  fetchDuties,
} from '@/modules/duties/api';
import { fetchRoomOverview } from '@/modules/rooms/api';
import { toUserFacingError } from '@/shared/api/error-mapper';
import {
  ButtonSpinner,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
} from '@/shared/components/StateFeedback';
import { useSessionStore } from '@/stores/session-store';

type DutyFilter = 'ALL' | 'PENDING' | 'COMPLETED';

const CreateDutySchema = z.object({
  title: z.string().trim().min(2, 'Enter a duty name such as Fill drinking water.'),
  assignedMemberId: z.string().min(1, 'Select a roommate.'),
  assignedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date.'),
  difficultyPoints: z.coerce.number().int().min(1).max(10),
});

export function DutiesPage() {
  const queryClient = useQueryClient();
  const sessionUser = useSessionStore((s) => s.sessionUser);

  const [filter, setFilter] = useState<DutyFilter>('ALL');
  const [selectedSwapId, setSelectedSwapId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [assignedMemberId, setAssignedMemberId] = useState('');
  const [assignedDate, setAssignedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [difficultyPoints, setDifficultyPoints] = useState('2');
  const [formError, setFormError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['duties'],
    queryFn: fetchDuties,
    retry: false,
  });

  const roomQuery = useQuery({
    queryKey: ['room-overview'],
    queryFn: fetchRoomOverview,
    enabled: sessionUser?.role === 'ROOM_HEAD',
    retry: false,
  });

  const members = useMemo(
    () => roomQuery.data?.members.filter((m) => m.isActive) ?? [],
    [roomQuery.data],
  );

  useEffect(() => {
    if (members.length > 0 && !assignedMemberId) {
      setAssignedMemberId(members[0]!.id);
    }
  }, [members, assignedMemberId]);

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
      setTitle('');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['duties'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const duties = query.data ?? null;
  const isHead = sessionUser?.role === 'ROOM_HEAD';

  const filteredDuties = useMemo(() => {
    if (!duties) {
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
          <h2 id="assign-duty-heading" className="text-[var(--text-section)] font-semibold">
            Assign a duty
          </h2>
          <form onSubmit={handleAssignDuty} noValidate className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="space-y-1">
              <label htmlFor="duty-title" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
                Duty
              </label>
              <input
                id="duty-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Fill drinking water"
                className="field-input field-input--pill"
              />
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
              <button type="submit" disabled={createMutation.isPending} className="btn btn--primary">
                {createMutation.isPending ? <ButtonSpinner label="Assigning..." /> : 'Assign duty'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {duties ? (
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
                      {duty.status === 'PENDING' ? (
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
                      {duty.status === 'PENDING' ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSwapId((prev) => (prev === duty.id ? null : duty.id))
                          }
                          aria-label={`Swap ${duty.title}`}
                          className="icon-circle-btn size-9"
                        >
                          <ArrowLeftRight className="size-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>

            {selectedSwapId ? (
              <div role="status" className="surface-card p-4 space-y-1">
                <p className="font-semibold text-[var(--text-sm)]">
                  Reciprocal duty swap
                </p>
                <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                  Swaps exchange two scheduled duties atomically once your roommate accepts.
                </p>
              </div>
            ) : null}
          </section>
        )
      ) : null}
    </div>
  );
}
