import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  addRoomMember,
  fetchRoomOverview,
  type RoomOverviewResponse,
} from '@/modules/rooms/api';
import { toUserFacingError } from '@/shared/api/error-mapper';
import {
  ButtonSpinner,
  EmptyState,
  ErrorBanner,
  PermissionDeniedState,
  RoomSkeleton,
} from '@/shared/components/StateFeedback';
import {
  CONCEPT_ACTIVITY,
  CONCEPT_MEMBERS,
  CONCEPT_ROOM_SUMMARY,
} from '@/shared/data/concept-preview';
import { formatInrFromPaise } from '@/shared/utils/money';
import { useSessionStore } from '@/stores/session-store';

const AddMemberSchema = z.object({
  displayName: z.string().trim().min(2, 'Enter roommate name.'),
  username: z.string().trim().min(2, 'Enter unique username.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

export function RoomPage() {
  const queryClient = useQueryClient();
  const isPreviewConceptEnabled = useSessionStore((s) => s.isPreviewConceptEnabled);
  const setPreviewConceptEnabled = useSessionStore((s) => s.setPreviewConceptEnabled);
  const sessionUser = useSessionStore((s) => s.sessionUser);

  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['room-overview'],
    queryFn: fetchRoomOverview,
    enabled: !isPreviewConceptEnabled,
    retry: false,
  });

  const addMemberMutation = useMutation({
    mutationFn: addRoomMember,
    onSuccess: (res) => {
      toast.success(`${res.member.displayName} added to the room`);
      setDisplayName('');
      setUsername('');
      setPassword('');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const data: RoomOverviewResponse | null = isPreviewConceptEnabled
    ? {
        room: CONCEPT_ROOM_SUMMARY,
        members: CONCEPT_MEMBERS,
        activity: CONCEPT_ACTIVITY,
      }
    : (query.data ?? null);

  const isHead = isPreviewConceptEnabled || sessionUser?.role === 'ROOM_HEAD';

  const handleAddMember = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = AddMemberSchema.safeParse({ displayName, username, password });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Check member details.');
      return;
    }
    setFormError(null);
    addMemberMutation.mutate(parsed.data);
  };

  return (
    <div className="space-y-6">
      <header className="space-y-1 border-b border-[var(--color-rule)] pb-4">
        <h1>Room management</h1>
        <p className="text-[var(--text-sm)] text-[var(--color-muted)]">
          Roommates, Room Head controls, and transparent activity history.
        </p>
      </header>

      {!isPreviewConceptEnabled && query.isLoading ? <RoomSkeleton /> : null}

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
          <section aria-labelledby="kpis-heading" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <h2 id="kpis-heading" className="sr-only">Room summary figures</h2>
            <div className="surface-panel p-4">
              <p className="text-[var(--text-xs)] text-[var(--color-muted)]">Total members</p>
              <p className="mt-1 text-[var(--text-xl)] font-semibold font-mono-num">
                {data.room.memberCount}
              </p>
            </div>
            <div className="surface-panel p-4">
              <p className="text-[var(--text-xs)] text-[var(--color-muted)]">Monthly expenses</p>
              <p className="mt-1 text-[var(--text-xl)] font-semibold font-mono-num">
                {formatInrFromPaise(data.room.monthlyExpensesPaise)}
              </p>
            </div>
            <div className="surface-panel p-4">
              <p className="text-[var(--text-xs)] text-[var(--color-muted)]">Pending duties</p>
              <p className="mt-1 text-[var(--text-xl)] font-semibold font-mono-num">
                {data.room.pendingDutiesCount}
              </p>
            </div>
            <div className="surface-panel p-4">
              <p className="text-[var(--text-xs)] text-[var(--color-muted)]">Pending requests</p>
              <p className="mt-1 text-[var(--text-xl)] font-semibold font-mono-num">
                {data.room.pendingRequestsCount}
              </p>
            </div>
          </section>

          {!isHead ? <PermissionDeniedState featureName="Room Head settings and member provisioning" /> : null}

          {isHead && !isPreviewConceptEnabled ? (
            <section aria-labelledby="add-member-heading" className="surface-panel p-5 space-y-4">
              <h2 id="add-member-heading">Add roommate account</h2>
              <form onSubmit={handleAddMember} noValidate className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="space-y-1">
                  <label htmlFor="m-name" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
                    Name
                  </label>
                  <input
                    id="m-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Rahul"
                    className="field-input"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="m-user" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
                    Username
                  </label>
                  <input
                    id="m-user"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="rahul"
                    className="field-input"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="m-pass" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
                    Initial password
                  </label>
                  <input
                    id="m-pass"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 chars"
                    className="field-input"
                  />
                </div>
                <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3">
                  <p className="field-helper field-helper--error">
                    {formError ??
                      (addMemberMutation.error ? toUserFacingError(addMemberMutation.error).message : '')}
                  </p>
                  <button
                    type="submit"
                    disabled={addMemberMutation.isPending}
                    className="btn btn--primary"
                  >
                    {addMemberMutation.isPending ? <ButtonSpinner label="Adding..." /> : 'Add member'}
                  </button>
                </div>
              </form>
            </section>
          ) : null}

          <section aria-labelledby="members-heading" className="space-y-3">
            <h2 id="members-heading">Roommates</h2>
            {data.members.length === 0 ? (
              <EmptyState
                title="No roommates added yet"
                description="The Room Head can create accounts with unique usernames and passwords."
              />
            ) : (
              <ul className="ruled-list m-0 p-0 list-none">
                {data.members.map((member) => (
                  <li key={member.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-medium text-[var(--color-ink)]">{member.displayName}</p>
                      <p className="text-[var(--text-xs)] text-[var(--color-muted)]">@{member.username}</p>
                    </div>
                    <span className="text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
                      {member.role === 'ROOM_HEAD' ? 'Room Head' : 'Member'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="activity-heading" className="space-y-3">
            <h2 id="activity-heading">Activity history</h2>
            {data.activity.length === 0 ? (
              <EmptyState
                title="No room activity recorded yet"
                description="Expenses, duty swaps, completions, and Room Head overrides appear here chronologically."
              />
            ) : (
              <ul className="ruled-list m-0 p-0 list-none">
                {data.activity.map((item) => (
                  <li key={item.id} className="py-3 flex items-baseline gap-4">
                    <span className="text-[var(--text-xs)] font-mono-num text-[var(--color-muted)] shrink-0">
                      {item.timestampLabel}
                    </span>
                    <span className="text-[var(--text-sm)] text-[var(--color-ink)]">{item.summary}</span>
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
