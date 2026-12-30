import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Eye, EyeOff, Lock, LogOut } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { changePassword, logoutUser } from '@/modules/auth/api';
import { toUserFacingError } from '@/shared/api/error-mapper';
import { AvatarCircle } from '@/shared/components/AvatarBadge';
import { ButtonSpinner, ErrorBanner } from '@/shared/components/StateFeedback';
import { triggerHaptic } from '@/shared/utils/haptics';
import { useSessionStore } from '@/stores/session-store';

const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(6, 'Enter your current password.'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
    confirmPassword: z.string().min(8, 'Re-enter your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New passwords do not match.',
    path: ['confirmPassword'],
  });

export function ProfilePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const sessionUser = useSessionStore((s) => s.sessionUser);
  const clearSession = useSessionStore((s) => s.clearSession);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const changePasswordMutation = useMutation({
    mutationFn: changePassword,
    onSuccess: () => {
      triggerHaptic('success');
      toast.success('Password updated');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFieldErrors({});
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: logoutUser,
    onSuccess: () => {
      triggerHaptic('light');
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

  if (!sessionUser) {
    return null;
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    changePasswordMutation.reset();

    const parsed = ChangePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    changePasswordMutation.mutate({
      currentPassword: parsed.data.currentPassword,
      newPassword: parsed.data.newPassword,
    });
  };

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <h1>Profile</h1>
        <p className="text-[var(--text-sm)] text-[var(--color-muted)]">
          Your personal details and account security.
        </p>
      </header>

      <section aria-labelledby="profile-identity-heading" className="hero-balance-card p-6">
        <div className="flex items-center gap-4">
          <AvatarCircle name={sessionUser.displayName} size="lg" />
          <div className="min-w-0 space-y-1">
            <h2 id="profile-identity-heading" className="text-[var(--text-xl)] font-bold truncate">
              {sessionUser.displayName}
            </h2>
            <p className="text-[var(--text-sm)] opacity-80 truncate">@{sessionUser.username}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="px-3 py-1 rounded-full bg-[var(--color-paper-2)] text-[var(--color-ink)] text-[11px] font-semibold">
                {sessionUser.role === 'ROOM_HEAD' ? 'Room Head' : 'Member'}
              </span>
              <span className="px-3 py-1 rounded-full bg-[var(--color-paper-2)] text-[var(--color-ink)] text-[11px] font-semibold">
                {sessionUser.roomName}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="personal-details-heading" className="surface-card p-6 space-y-4">
        <h2 id="personal-details-heading" className="text-[var(--text-section)] font-semibold">
          Personal details
        </h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 m-0">
          <div className="space-y-1">
            <dt className="text-[var(--text-xs)] text-[var(--color-muted)] font-medium">Display name</dt>
            <dd className="m-0 text-[var(--text-sm)] font-semibold text-[var(--color-ink)]">
              {sessionUser.displayName}
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="text-[var(--text-xs)] text-[var(--color-muted)] font-medium">Username</dt>
            <dd className="m-0 text-[var(--text-sm)] font-semibold text-[var(--color-ink)]">
              @{sessionUser.username}
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="text-[var(--text-xs)] text-[var(--color-muted)] font-medium">Assigned room</dt>
            <dd className="m-0 text-[var(--text-sm)] font-semibold text-[var(--color-ink)]">
              {sessionUser.roomName}
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="text-[var(--text-xs)] text-[var(--color-muted)] font-medium">Access role</dt>
            <dd className="m-0 text-[var(--text-sm)] font-semibold text-[var(--color-ink)]">
              {sessionUser.role === 'ROOM_HEAD' ? 'Room Head (Admin)' : 'Room Member'}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="change-password-heading" className="surface-card p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="space-y-1">
            <h2 id="change-password-heading" className="text-[var(--text-section)] font-semibold">
              Change password
            </h2>
            <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
              Verify your current password before setting a new one.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPasswords((prev) => !prev)}
            className="btn btn--compact"
            aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
          >
            {showPasswords ? (
              <EyeOff className="size-3.5" aria-hidden="true" />
            ) : (
              <Eye className="size-3.5" aria-hidden="true" />
            )}
            <span>{showPasswords ? 'Hide' : 'Show'}</span>
          </button>
        </div>

        {changePasswordMutation.isError ? <ErrorBanner error={changePasswordMutation.error} /> : null}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="cur-pw" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)] pl-2">
              Current password
            </label>
            <div className="relative">
              <Lock
                className="size-4 text-[var(--color-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="cur-pw"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                aria-invalid={Boolean(fieldErrors.currentPassword)}
                className="field-input field-input--pill field-input--with-icon"
              />
            </div>
            <p className={`field-helper pl-2 ${fieldErrors.currentPassword ? 'field-helper--error' : ''}`}>
              {fieldErrors.currentPassword ?? ''}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="new-pw" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)] pl-2">
                New password
              </label>
              <input
                id="new-pw"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                aria-invalid={Boolean(fieldErrors.newPassword)}
                className="field-input field-input--pill"
              />
              <p className={`field-helper pl-2 ${fieldErrors.newPassword ? 'field-helper--error' : ''}`}>
                {fieldErrors.newPassword ?? ''}
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="confirm-pw" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)] pl-2">
                Confirm new password
              </label>
              <input
                id="confirm-pw"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                className="field-input field-input--pill"
              />
              <p className={`field-helper pl-2 ${fieldErrors.confirmPassword ? 'field-helper--error' : ''}`}>
                {fieldErrors.confirmPassword ?? ''}
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={changePasswordMutation.isPending}
            className="btn btn--primary w-full h-[50px]"
          >
            {changePasswordMutation.isPending ? (
              <ButtonSpinner label="Updating password..." />
            ) : (
              'Update password'
            )}
          </button>
        </form>
      </section>

      <section className="pt-1">
        <button
          type="button"
          disabled={logoutMutation.isPending}
          onClick={() => logoutMutation.mutate()}
          className="btn w-full h-[50px]"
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
