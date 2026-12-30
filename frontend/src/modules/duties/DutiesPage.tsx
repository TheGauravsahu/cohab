import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight } from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { CONCEPT_DUTIES } from '@/shared/data/concept-preview';
import { useSessionStore } from '@/stores/session-store';

const CreateDutySchema = z.object({
  title: z.string().trim().min(2, 'Enter a duty name such as Fill drinking water.'),
  assignedMemberId: z.string().min(1, 'Select a roommate.'),
  assignedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date.'),
  difficultyPoints: z.coerce.number().int().min(1).max(10),
});

export function DutiesPage() {
  const queryClient = useQueryClient();
  const isPreviewConceptEnabled = useSessionStore((s) => s.isPreviewConceptEnabled);
  const setPreviewConceptEnabled = useSessionStore((s) => s.setPreviewConceptEnabled);
  const sessionUser = useSessionStore((s) => s.sessionUser);

  const [selectedSwapId, setSelectedSwapId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [assignedMemberId, setAssignedMemberId] = useState('');
  const [assignedDate, setAssignedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [difficultyPoints, setDifficultyPoints] = useState('2');
  const [formError, setFormError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['duties'],
    queryFn: fetchDuties,
    enabled: !isPreviewConceptEnabled,
    retry: false,
  });

  const roomQuery = useQuery({
    queryKey: ['room-overview'],
    queryFn: fetchRoomOverview,
    enabled: !isPreviewConceptEnabled && sessionUser?.role === 'ROOM_HEAD',
    retry: false,
  });

  const members = roomQuery.data?.members.filter((m) => m.isActive) ?? [];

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

  const duties = isPreviewConceptEnabled ? CONCEPT_DUTIES : (query.data ?? null);
  const isHead = sessionUser?.role === 'ROOM_HEAD';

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
      <header className="space-y-1 border-b border-[var(--color-rule)] pb-4">
        <h1>Duties &amp; swaps</h1>
        <p className="text-[var(--text-sm)] text-[var(--color-muted)]">
          Fair workload-weighted rotation and reciprocal duty swaps across roommates.
        </p>
      </header>

      {!isPreviewConceptEnabled && query.isLoading ? <LoadingSkeleton rows={4} /> : null}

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

      {!isPreviewConceptEnabled && isHead && members.length > 0 ? (
        <section aria-labelledby="assign-duty-heading" className="surface-panel p-5 space-y-4">
          <h2 id="assign-duty-heading">Assign a duty</h2>
          <form onSubmit={handleAssignDuty} noValidate className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="space-y-1">
              <label htmlFor="duty-title" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
                Duty
              </label>
              <input
                id="duty-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Fill drinking water"
                className="field-input"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="duty-member" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
                Assignee
              </label>
              <select
                id="duty-member"
                value={assignedMemberId}
                onChange={(e) => setAssignedMemberId(e.target.value)}
                className="field-input"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="duty-date" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
                Date
              </label>
              <input
                id="duty-date"
                type="date"
                value={assignedDate}
                onChange={(e) => setAssignedDate(e.target.value)}
                className="field-input font-mono-num"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="duty-points" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
                Difficulty (1-10)
              </label>
              <input
                id="duty-points"
                type="number"
                min={1}
                max={10}
                value={difficultyPoints}
                onChange={(e) => setDifficultyPoints(e.target.value)}
                className="field-input font-mono-num"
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
        duties.length === 0 ? (
          <EmptyState
            title="No duties configured yet"
            description="Your Room Head can assign duties with difficulty points to build the room schedule."
          />
        ) : (
          <section className="space-y-4">
            <ul className="ruled-list m-0 p-0 list-none">
              {duties.map((duty) => {
                const isCompleting =
                  completeMutation.isPending && completeMutation.variables === duty.id;
                return (
                  <li
                    key={duty.id}
                    className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-medium text-[var(--color-ink)]">{duty.title}</p>
                      <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                        {duty.assignedDate}, {duty.assignedMemberName} ({duty.difficultyPoints} pts)
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[var(--text-xs)] text-[var(--color-muted)]">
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
                      {duty.status === 'PENDING' ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSwapId((prev) => (prev === duty.id ? null : duty.id))
                          }
                          className="btn min-h-9 px-3 text-[var(--text-xs)]"
                        >
                          <ArrowLeftRight className="size-3.5" aria-hidden="true" />
                          <span>Swap</span>
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>

            {selectedSwapId ? (
              <div role="status" className="surface-panel p-4 space-y-2">
                <p className="font-medium text-[var(--text-sm)]">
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
