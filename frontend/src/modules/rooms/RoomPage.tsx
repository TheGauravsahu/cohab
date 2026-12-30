import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { UserCog } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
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
import { triggerHaptic } from '@/shared/utils/haptics';
import { formatInrFromPaise } from '@/shared/utils/money';
import { useSessionStore } from '@/stores/session-store';

const AddMemberSchema = z.object({
  displayName: z.string().trim().min(2, 'Enter roommate name.'),
  username: z.string().trim().min(2, 'Enter unique username.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

export function RoomPage() {
  const queryClient = useQueryClient();
  const sessionUser = useSessionStore((s) => s.sessionUser);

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
      triggerHaptic('success');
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
    <div className="space-y-7">
      {query.isLoading ? <RoomSkeleton /> : null}

      {query.isError ? (
        <ErrorBanner error={query.error} onRetry={() => void query.refetch()} />
      ) : null}

      {data ? (
        <>
          <section aria-labelledby="room-hero-heading" className="hero-balance-card p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="size-12 rounded-[16px] bg-[var(--color-paper-2)] text-[var(--color-ink)] inline-flex items-center justify-center font-display font-bold text-[var(--text-md)] shadow-[var(--shadow-card)] shrink-0">
                  {data.room.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 space-y-0.5">
                  <h1 id="room-hero-heading" className="text-[var(--text-xl)] font-bold truncate">
                    {data.room.name}
                  </h1>
                </div>
              </div>

              <Link
                to="/profile"
                className="px-3 py-1.5 rounded-full bg-[var(--color-paper-2)] text-[var(--color-ink)] text-[var(--text-xs)] font-semibold inline-flex items-center gap-1.5 no-underline shrink-0"
              >
                <UserCog className="size-3.5" aria-hidden="true" />
                <span>Profile</span>
              </Link>
            </div>

            <div className="space-y-1">
              <p className="text-[var(--text-xs)] font-medium opacity-75">Monthly room spend</p>
              <p className="font-display text-[2.25rem] leading-none font-bold font-mono-num tracking-[var(--tracking-display)]">
                {formatInrFromPaise(data.room.monthlyExpensesPaise)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-black/10">
              <span className="px-3 py-1 rounded-full bg-[var(--color-paper-2)] text-[var(--color-ink)] text-[11px] font-semibold font-mono-num">
                {data.room.memberCount} members
              </span>
              <span className="px-3 py-1 rounded-full bg-[var(--color-paper-2)] text-[var(--color-ink)] text-[11px] font-semibold font-mono-num">
                {data.room.pendingDutiesCount} pending duties
              </span>
            </div>
          </section>

          {!isHead ? <PermissionDeniedState featureName="Room Head settings and member provisioning" /> : null}

          {isHead ? (
            <section aria-labelledby="add-member-heading" className="surface-card p-6 space-y-5">
              <div className="space-y-1">
                <h2 id="add-member-heading" className="text-[var(--text-section)] font-semibold">
                  Add roommate account
                </h2>
             
              </div>
              <form onSubmit={handleAddMember} noValidate className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <div className="space-y-1.5">
                  <label htmlFor="m-name" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)] pl-2">
                    Name
                  </label>
                  <input
                    id="m-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Rahul"
                    className="field-input field-input--pill"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="m-user" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)] pl-2">
                    Username
                  </label>
                  <input
                    id="m-user"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="rahul"
                    className="field-input field-input--pill"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="m-pass" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)] pl-2">
                    Initial password
                  </label>
                  <input
                    id="m-pass"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 chars"
                    className="field-input field-input--pill"
                  />
                </div>
                <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="field-helper field-helper--error pl-2">
                    {formError ??
                      (addMemberMutation.error ? toUserFacingError(addMemberMutation.error).message : '')}
                  </p>
                  <button
                    type="submit"
                    disabled={addMemberMutation.isPending}
                    className="btn btn--primary w-full lg:w-fit"
                  >
                    {addMemberMutation.isPending ? <ButtonSpinner label="Adding..." /> : 'Add member'}
                  </button>
                </div>
              </form>
            </section>
          ) : null}

          <section aria-labelledby="members-heading" className="space-y-3.5">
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

          <section aria-labelledby="activity-heading" className="space-y-3.5">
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
    </div>
  );
}
