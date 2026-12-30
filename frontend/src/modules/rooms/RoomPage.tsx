import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { logoutUser } from '@/modules/auth/api';
import { addRoomMember, fetchRoomOverview } from '@/modules/rooms/api';
import { toUserFacingError } from '@/shared/api/error-mapper';
import { AvatarCircle } from '@/shared/components/AvatarBadge';
import {
  ButtonSpinner,
  EmptyState,
  ErrorBanner,
  PermissionDeniedState,
  RoomSkeleton,
} from '@/shared/components/StateFeedback';
import { formatInrFromPaise } from '@/shared/utils/money';
import { useSessionStore } from '@/stores/session-store';

const AddMemberSchema = z.object({
  displayName: z.string().trim().min(2, 'Enter roommate name.'),
  username: z.string().trim().min(2, 'Enter unique username.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

export function RoomPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const sessionUser = useSessionStore((s) => s.sessionUser);
  const clearSession = useSessionStore((s) => s.clearSession);

  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['room-overview'],
    queryFn: fetchRoomOverview,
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

  const logoutMutation = useMutation({
    mutationFn: logoutUser,
    onSuccess: () => {
      clearSession(() => {
        queryClient.clear();
      });
      toast.success('Signed out');
      void navigate({ to: '/login', replace: true });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const data = query.data ?? null;
  const isHead = sessionUser?.role === 'ROOM_HEAD';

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
      {query.isLoading ? <RoomSkeleton /> : null}

      {query.isError ? (
        <ErrorBanner error={query.error} onRetry={() => void query.refetch()} />
      ) : null}

      {data ? (
        <>
          <section aria-labelledby="room-hero-heading" className="hero-balance-card p-6 text-center space-y-3">
            <div className="flex justify-center">
              <AvatarCircle name={data.room.name} size="lg" />
            </div>
            <div className="space-y-1">
              <h1 id="room-hero-heading" className="mx-auto text-[var(--text-xl)] font-semibold">
                {data.room.name}
              </h1>
              <p className="font-display text-[2rem] leading-tight font-bold font-mono-num">
                {formatInrFromPaise(data.room.monthlyExpensesPaise)}
              </p>
              <p className="text-[var(--text-xs)] opacity-80">
                Monthly room spend ({data.room.memberCount} members, {data.room.pendingDutiesCount} pending duties)
              </p>
            </div>
          </section>

          {!isHead ? <PermissionDeniedState featureName="Room Head settings and member provisioning" /> : null}

          {isHead ? (
            <section aria-labelledby="add-member-heading" className="surface-card p-5 space-y-4">
              <h2 id="add-member-heading" className="text-[var(--text-section)] font-semibold">
                Add roommate account
              </h2>
              <form onSubmit={handleAddMember} noValidate className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="space-y-1">
                  <label htmlFor="m-name" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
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
                  <label htmlFor="m-user" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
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
                  <label htmlFor="m-pass" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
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
            <h2 id="members-heading" className="text-[var(--text-section)] font-semibold">
              Roommates
            </h2>
            {data.members.length === 0 ? (
              <EmptyState
                title="No roommates added yet"
                description="The Room Head can create accounts with unique usernames and passwords."
              />
            ) : (
              <ul className="space-y-2.5 m-0 p-0 list-none">
                {data.members.map((member, idx) => (
                  <li
                    key={member.id}
                    className="list-card p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarCircle name={member.displayName} index={idx} size="sm" />
                      <div className="min-w-0">
                        <p className="text-[var(--text-sm)] font-semibold text-[var(--color-ink)]">
                          {member.displayName}
                        </p>
                        <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                          @{member.username}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
                        member.role === 'ROOM_HEAD'
                          ? 'cta-surface'
                          : 'bg-[var(--color-paper-3)] text-[var(--color-ink-2)]'
                      }`}
                    >
                      {member.role === 'ROOM_HEAD' ? 'Room Head' : 'Member'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="activity-heading" className="space-y-3">
            <h2 id="activity-heading" className="text-[var(--text-section)] font-semibold">
              Activity history
            </h2>
            {data.activity.length === 0 ? (
              <EmptyState
                title="No room activity recorded yet"
                description="Expenses, duty swaps, completions, and Room Head overrides appear here chronologically."
              />
            ) : (
              <ul className="space-y-2 m-0 p-0 list-none">
                {data.activity.map((item) => (
                  <li key={item.id} className="list-card p-3.5 flex items-baseline justify-between gap-4">
                    <span className="text-[var(--text-sm)] text-[var(--color-ink)]">{item.summary}</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-paper-3)] text-[11px] font-mono-num text-[var(--color-muted)] shrink-0">
                      {item.timestampLabel}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}

      <section className="pt-2">
        <button
          type="button"
          disabled={logoutMutation.isPending}
          onClick={() => logoutMutation.mutate()}
          className="btn w-full h-12"
        >
          {logoutMutation.isPending ? (
            <ButtonSpinner label="Signing out..." />
          ) : (
            <>
              <LogOut className="size-4" aria-hidden="true" />
              <span>Sign out</span>
            </>
          )}
        </button>
      </section>
    </div>
  );
}
