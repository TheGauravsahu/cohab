import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { ChevronDown, Eye, EyeOff, Home, Lock, Moon, Sun, User } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { loginUser, registerRoomHead } from '@/modules/auth/api';
import { toUserFacingError } from '@/shared/api/error-mapper';
import { BrandLogo } from '@/shared/components/BrandLogo';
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
  const theme = useSessionStore((s) => s.theme);
  const toggleTheme = useSessionStore((s) => s.toggleTheme);
  const setSessionUser = useSessionStore((s) => s.setSessionUser);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [roomName, setRoomName] = useState('');
  const [stateCode, setStateCode] = useState('MH');
  const [displayName, setDisplayName] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const loginMutation = useMutation({
    mutationFn: loginUser,
    onSuccess: (data) => {
      setSessionUser(data.user);
      toast.success(`Welcome back, ${data.user.displayName}`);
      void queryClient.invalidateQueries();
      void navigate({ to: '/', replace: true });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const registerMutation = useMutation({
    mutationFn: registerRoomHead,
    onSuccess: (data) => {
      setSessionUser(data.user);
      toast.success(`${data.user.roomName} created`);
      void queryClient.invalidateQueries();
      void navigate({ to: '/', replace: true });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const activeError = loginMutation.error ?? registerMutation.error;
  const isSubmitting = loginMutation.isPending || registerMutation.isPending;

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

  return (
    <div className="min-h-dvh flex flex-col px-4 py-6 sm:px-6">
      <div className="mx-auto w-full max-w-md flex justify-end">
        <button
          type="button"
          onClick={toggleTheme}
          className="icon-circle-btn"
          aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
        >
          {theme === 'light' ? (
            <Moon className="size-[18px]" aria-hidden="true" />
          ) : (
            <Sun className="size-[18px]" aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center py-6">
        <div className="w-full max-w-md space-y-6">
          <header className="flex flex-col items-center text-center space-y-3">
            <BrandLogo size={56} />
            <div className="space-y-1.5">
              <h1 className="mx-auto text-[var(--text-2xl)] font-bold tracking-[var(--tracking-display)]">
                {mode === 'login' ? 'Sign in to Cohab' : 'Create your room'}
              </h1>
           
            </div>
          </header>

          <div
            className="grid grid-cols-2 p-1 rounded-full bg-[var(--color-paper-3)] border border-[var(--color-rule)]"
            role="tablist"
            aria-label="Authentication mode"
          >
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
              className={`h-10 rounded-full text-[var(--text-sm)] font-semibold border-0 cursor-pointer transition-colors duration-[var(--dur-micro)] ${
                mode === 'login'
                  ? 'cta-surface shadow-[var(--shadow-card)]'
                  : 'bg-transparent text-[var(--color-muted)]'
              }`}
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
              className={`h-10 rounded-full text-[var(--text-sm)] font-semibold border-0 cursor-pointer transition-colors duration-[var(--dur-micro)] ${
                mode === 'register'
                  ? 'cta-surface shadow-[var(--shadow-card)]'
                  : 'bg-transparent text-[var(--color-muted)]'
              }`}
            >
              Create room
            </button>
          </div>

          {activeError ? <ErrorBanner error={activeError} /> : null}

          <form onSubmit={handleSubmit} noValidate className="space-y-2.5 pt-1">
            {mode === 'register' ? (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="roomName" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)] pl-2">
                    Room name
                  </label>
                  <div className="relative">
                    <Home
                      className="size-4 text-[var(--color-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="roomName"
                      type="text"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      placeholder="Room 404"
                      aria-required="true"
                      aria-invalid={Boolean(fieldErrors.roomName)}
                      aria-describedby="roomName-help"
                      className="field-input field-input--pill field-input--with-icon"
                    />
                  </div>
                  <p id="roomName-help" className={`field-helper pl-2 ${fieldErrors.roomName ? 'field-helper--error' : ''}`}>
                    {fieldErrors.roomName ?? ''}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="displayName" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)] pl-2">
                      Your name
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
                      className="field-input field-input--pill"
                    />
                    <p id="displayName-help" className={`field-helper pl-2 ${fieldErrors.displayName ? 'field-helper--error' : ''}`}>
                      {fieldErrors.displayName ?? ''}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="stateCode" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)] pl-2">
                      State
                    </label>
                    <div className="relative">
                      <select
                        id="stateCode"
                        value={stateCode}
                        onChange={(e) => setStateCode(e.target.value)}
                        className="field-input field-input--pill appearance-none"
                      >
                        <option value="MH">Maharashtra</option>
                        <option value="KA">Karnataka</option>
                        <option value="DL">Delhi</option>
                        <option value="TN">Tamil Nadu</option>
                        <option value="UP">Uttar Pradesh</option>
                        <option value="WB">West Bengal</option>
                      </select>
                      <ChevronDown
                        className="size-4 text-[var(--color-muted)] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="field-helper pl-2" aria-hidden="true" />
                  </div>
                </div>
              </>
            ) : null}

            <div className="space-y-1.5">
              <label htmlFor="username" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)] pl-2">
                Username
              </label>
              <div className="relative">
                <User
                  className="size-4 text-[var(--color-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                  aria-required="true"
                  aria-invalid={Boolean(fieldErrors.username)}
                  aria-describedby="username-help"
                  className="field-input field-input--pill field-input--with-icon"
                />
              </div>
              <p id="username-help" className={`field-helper pl-2 ${fieldErrors.username ? 'field-helper--error' : ''}`}>
                {fieldErrors.username ?? ''}
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)] pl-2">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="size-4 text-[var(--color-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'login' ? 'Enter your password' : 'At least 8 characters'}
                  aria-required="true"
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby="password-help"
                  className="field-input field-input--pill field-input--with-icon field-input--with-toggle"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 size-8 rounded-full inline-flex items-center justify-center bg-transparent border-0 text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <p id="password-help" className={`field-helper pl-2 ${fieldErrors.password ? 'field-helper--error' : ''}`}>
                {fieldErrors.password ?? ''}
              </p>
            </div>

            <button type="submit" disabled={isSubmitting} className="btn btn--primary w-full h-[52px]">
              {isSubmitting ? (
                <ButtonSpinner label={mode === 'login' ? 'Signing in...' : 'Creating room...'} />
              ) : mode === 'login' ? (
                'Sign in'
              ) : (
                'Create room'
              )}
            </button>
          </form>

          <p className="text-center text-[var(--text-xs)] text-[var(--color-muted)]">
            {mode === 'login'
              ? 'Roommate accounts are created by your Room Head.'
              : 'You can add roommates once your room is ready.'}
          </p>
        </div>
      </div>
    </div>
  );
}
