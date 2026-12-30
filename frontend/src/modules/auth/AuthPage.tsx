import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { loginUser, logoutUser, registerRoomHead } from '@/modules/auth/api';
import { toUserFacingError } from '@/shared/api/error-mapper';
import { ButtonSpinner, ErrorBanner } from '@/shared/components/StateFeedback';
import { useSessionStore } from '@/stores/session-store';

const LoginSchema = z.object({
  username: z.string().trim().min(2, 'Enter your room username (at least 2 characters).'),
  password: z.string().min(6, 'Enter your password (at least 6 characters).'),
});

const RegisterHeadSchema = z.object({
  roomName: z.string().trim().min(2, 'Enter a room name such as Room 404.'),
  stateCode: z.string().trim().min(2, 'Select your state for holiday resolution.'),
  displayName: z.string().trim().min(2, 'Enter your name.'),
  username: z.string().trim().min(2, 'Choose a username (at least 2 characters).'),
  password: z.string().min(8, 'Use at least 8 characters for the Room Head password.'),
});

export function AuthPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const sessionUser = useSessionStore((s) => s.sessionUser);
  const setSessionUser = useSessionStore((s) => s.setSessionUser);
  const setPreviewConceptEnabled = useSessionStore((s) => s.setPreviewConceptEnabled);
  const clearSession = useSessionStore((s) => s.clearSession);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [roomName, setRoomName] = useState('');
  const [stateCode, setStateCode] = useState('MH');
  const [displayName, setDisplayName] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const loginMutation = useMutation({
    mutationFn: loginUser,
    onSuccess: (data) => {
      setPreviewConceptEnabled(false);
      setSessionUser(data.user);
      toast.success(`Welcome back, ${data.user.displayName}`);
      void queryClient.invalidateQueries();
      void navigate({ to: '/' });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const registerMutation = useMutation({
    mutationFn: registerRoomHead,
    onSuccess: (data) => {
      setPreviewConceptEnabled(false);
      setSessionUser(data.user);
      toast.success(`${data.user.roomName} created`);
      void queryClient.invalidateQueries();
      void navigate({ to: '/' });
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
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const activeError = loginMutation.error ?? registerMutation.error ?? logoutMutation.error;
  const isSubmitting =
    loginMutation.isPending || registerMutation.isPending || logoutMutation.isPending;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    loginMutation.reset();
    registerMutation.reset();

    if (mode === 'login') {
      const result = LoginSchema.safeParse({ username, password });
      if (!result.success) {
        const nextErrors: Record<string, string> = {};
        for (const issue of result.error.issues) {
          const key = String(issue.path[0] ?? 'form');
          if (!nextErrors[key]) {
            nextErrors[key] = issue.message;
          }
        }
        setFieldErrors(nextErrors);
        return;
      }
      setFieldErrors({});
      loginMutation.mutate(result.data);
      return;
    }

    const result = RegisterHeadSchema.safeParse({
      roomName,
      stateCode,
      displayName,
      username,
      password,
    });
    if (!result.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});
    registerMutation.mutate(result.data);
  };

  if (sessionUser) {
    return (
      <div className="mx-auto max-w-md space-y-6 py-4">
        <header className="space-y-1">
          <h1>Active room session</h1>
          <p className="text-[var(--text-sm)] text-[var(--color-muted)]">
            Signed in as {sessionUser.displayName} (@{sessionUser.username}) in {sessionUser.roomName}.
          </p>
        </header>

        <div className="surface-panel p-5 space-y-4">
          <p className="text-[var(--text-sm)] text-[var(--color-ink-2)]">
            Role: {sessionUser.role === 'ROOM_HEAD' ? 'Room Head (Admin)' : 'Member'}
          </p>
          <button
            type="button"
            disabled={logoutMutation.isPending}
            onClick={() => logoutMutation.mutate()}
            className="btn btn--primary w-full"
          >
            {logoutMutation.isPending ? (
              <ButtonSpinner label="Signing out..." />
            ) : (
              'Sign out and clear local cache'
            )}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-6 py-4">
      <header className="space-y-2">
        <h1>{mode === 'login' ? 'Sign in to your room' : 'Create a shared room'}</h1>
        <p className="text-[var(--text-sm)] text-[var(--color-muted)]">
          {mode === 'login'
            ? 'Members log in directly with the username and password created by their Room Head.'
            : 'Register as the Room Head to initialize a private room workspace and add roommates.'}
        </p>
      </header>

      <div className="flex gap-2 border-b border-[var(--color-rule)] pb-3" role="tablist" aria-label="Authentication mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          onClick={() => {
            setMode('login');
            setFieldErrors({});
            loginMutation.reset();
            registerMutation.reset();
          }}
          className={`btn ${mode === 'login' ? 'btn--primary' : ''}`}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          onClick={() => {
            setMode('register');
            setFieldErrors({});
            loginMutation.reset();
            registerMutation.reset();
          }}
          className={`btn ${mode === 'register' ? 'btn--primary' : ''}`}
        >
          Create room
        </button>
      </div>

      {activeError ? <ErrorBanner error={activeError} /> : null}

      <form onSubmit={handleSubmit} noValidate className="surface-panel p-5 space-y-4">
        {mode === 'register' ? (
          <>
            <div className="space-y-1">
              <label htmlFor="roomName" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
                Room name (required)
              </label>
              <input
                id="roomName"
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="Room 404"
                aria-required="true"
                aria-invalid={Boolean(fieldErrors.roomName)}
                aria-describedby="roomName-help"
                className="field-input"
              />
              <p id="roomName-help" className={`field-helper ${fieldErrors.roomName ? 'field-helper--error' : ''}`}>
                {fieldErrors.roomName ?? 'Used across dashboards and monthly reports.'}
              </p>
            </div>

            <div className="space-y-1">
              <label htmlFor="stateCode" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
                State for holidays (required)
              </label>
              <select
                id="stateCode"
                value={stateCode}
                onChange={(e) => setStateCode(e.target.value)}
                className="field-input"
              >
                <option value="MH">Maharashtra</option>
                <option value="KA">Karnataka</option>
                <option value="DL">Delhi</option>
                <option value="TN">Tamil Nadu</option>
                <option value="UP">Uttar Pradesh</option>
                <option value="WB">West Bengal</option>
              </select>
              <p className="field-helper">Determines state-specific festivals on the room calendar.</p>
            </div>

            <div className="space-y-1">
              <label htmlFor="displayName" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
                Your name (required)
              </label>
              <input
                id="displayName"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Alex"
                aria-required="true"
                aria-invalid={Boolean(fieldErrors.displayName)}
                aria-describedby="displayName-help"
                className="field-input"
              />
              <p id="displayName-help" className={`field-helper ${fieldErrors.displayName ? 'field-helper--error' : ''}`}>
                {fieldErrors.displayName ?? ''}
              </p>
            </div>
          </>
        ) : null}

        <div className="space-y-1">
          <label htmlFor="username" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
            Username (required)
          </label>
          <input
            id="username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="alex"
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.username)}
            aria-describedby="username-help"
            className="field-input"
          />
          <p id="username-help" className={`field-helper ${fieldErrors.username ? 'field-helper--error' : ''}`}>
            {fieldErrors.username ?? ''}
          </p>
        </div>

        <div className="space-y-1">
          <label htmlFor="password" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
            Password (required)
          </label>
          <input
            id="password"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby="password-help"
            className="field-input"
          />
          <p id="password-help" className={`field-helper ${fieldErrors.password ? 'field-helper--error' : ''}`}>
            {fieldErrors.password ?? ''}
          </p>
        </div>

        <button type="submit" disabled={isSubmitting} className="btn btn--primary w-full">
          {isSubmitting ? (
            <ButtonSpinner label={mode === 'login' ? 'Signing in...' : 'Creating room...'} />
          ) : mode === 'login' ? (
            'Sign in'
          ) : (
            'Create room as Room Head'
          )}
        </button>
      </form>
    </div>
  );
}
