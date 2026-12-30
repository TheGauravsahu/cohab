import { useQuery } from '@tanstack/react-query';
import { Link, useRouterState } from '@tanstack/react-router';
import {
  CalendarDays,
  CheckSquare,
  Home,
  LogIn,
  Moon,
  Plus,
  ReceiptIndianRupee,
  Sun,
  Users,
} from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { fetchCurrentUser } from '@/modules/auth/api';
import { OfflineBanner } from '@/shared/components/StateFeedback';
import { useOnlineStatus } from '@/shared/hooks/use-online-status';
import { useSessionStore } from '@/stores/session-store';

interface NavItem {
  readonly to: '/' | '/calendar' | '/expenses/new' | '/expenses' | '/duties' | '/room';
  readonly label: string;
  readonly icon: typeof Home;
  readonly isPrimaryAction?: boolean;
}

const MOBILE_NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/expenses/new', label: 'Add', icon: Plus, isPrimaryAction: true },
  { to: '/expenses', label: 'Expenses', icon: ReceiptIndianRupee },
  { to: '/room', label: 'Room', icon: Users },
];

const DESKTOP_NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/expenses', label: 'Expenses', icon: ReceiptIndianRupee },
  { to: '/expenses/new', label: 'Add expense', icon: Plus },
  { to: '/duties', label: 'Duties', icon: CheckSquare },
  { to: '/room', label: 'Room', icon: Users },
];

export function AppShell({ children }: { readonly children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isOnline = useOnlineStatus();
  const prevOnlineRef = useRef<boolean>(isOnline);

  const theme = useSessionStore((s) => s.theme);
  const toggleTheme = useSessionStore((s) => s.toggleTheme);
  const sessionUser = useSessionStore((s) => s.sessionUser);
  const setSessionUser = useSessionStore((s) => s.setSessionUser);
  const isPreviewConceptEnabled = useSessionStore((s) => s.isPreviewConceptEnabled);
  const setPreviewConceptEnabled = useSessionStore((s) => s.setPreviewConceptEnabled);

  const meQuery = useQuery({
    queryKey: ['auth-me'],
    queryFn: fetchCurrentUser,
    retry: false,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (meQuery.data?.user) {
      setSessionUser(meQuery.data.user);
    }
  }, [meQuery.data, setSessionUser]);

  useEffect(() => {
    if (prevOnlineRef.current !== isOnline) {
      if (isOnline) {
        toast.success('Back online');
      } else {
        toast.info('You are offline');
      }
      prevOnlineRef.current = isOnline;
    }
  }, [isOnline]);

  const workspaceLabel = !isOnline
    ? 'Offline'
    : sessionUser
      ? sessionUser.roomName
      : isPreviewConceptEnabled
        ? 'Room 404 (Preview)'
        : 'Shared room manager';

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--color-paper)] text-[var(--color-ink)]">
      {!isOnline ? <OfflineBanner /> : null}

      <header className="sticky top-0 z-[var(--z-sticky-nav)] border-b border-[var(--color-rule)] bg-[var(--color-paper)]">
        <div className="mx-auto max-w-6xl px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              className="font-display font-semibold text-[var(--text-lg)] tracking-[var(--tracking-display)] no-underline whitespace-nowrap"
            >
              Cohab
            </Link>
            <span className="text-[var(--text-xs)] text-[var(--color-muted)] truncate">
              {workspaceLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewConceptEnabled(!isPreviewConceptEnabled)}
              className="btn text-[var(--text-xs)] min-h-9 px-3"
              aria-pressed={isPreviewConceptEnabled}
            >
              {isPreviewConceptEnabled ? 'Hide concept data' : 'Preview Room 404'}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="btn min-h-9 w-9 p-0"
              aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
            >
              {theme === 'light' ? (
                <Moon className="size-4" aria-hidden="true" />
              ) : (
                <Sun className="size-4" aria-hidden="true" />
              )}
            </button>

            <Link to="/login" className="btn min-h-9 px-3 no-underline">
              <LogIn className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">{sessionUser ? sessionUser.displayName : 'Sign in'}</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="flex-1 mx-auto w-full max-w-6xl flex">
        <aside
          aria-label="Primary navigation"
          className="hidden md:flex md:w-56 md:shrink-0 md:flex-col md:border-r md:border-[var(--color-rule)] md:p-4 md:gap-1"
        >
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 rounded-[var(--radius-pill)] px-3 py-2.5 text-[var(--text-sm)] font-medium no-underline transition-colors duration-[var(--dur-micro)] ${
                  isActive
                    ? 'bg-[var(--color-accent-soft)] text-[var(--color-ink)] font-semibold'
                    : 'text-[var(--color-muted)] hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]'
                }`}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </aside>

        <main className="flex-1 min-w-0 px-4 py-5 md:px-8 md:py-6 pb-safe-nav md:pb-8">
          {children}
        </main>
      </div>

      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-[var(--z-sticky-nav)] border-t border-[var(--color-rule)] bg-[var(--color-paper-2)] pb-[env(safe-area-inset-bottom,0px)]"
      >
        <ul className="grid grid-cols-5 items-center h-16 m-0 p-0 list-none">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.to;

            if (item.isPrimaryAction) {
              return (
                <li key={item.to} className="flex justify-center">
                  <Link
                    to={item.to}
                    aria-label={item.label}
                    className="inline-flex items-center justify-center size-11 rounded-[var(--radius-pill)] bg-[var(--color-accent)] text-[var(--color-accent-ink)] border border-[color-mix(in_oklab,var(--color-accent)_76%,var(--color-ink))] no-underline"
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </Link>
                </li>
              );
            }

            return (
              <li key={item.to} className="h-full">
                <Link
                  to={item.to}
                  className={`h-full flex flex-col items-center justify-center gap-0.5 text-[var(--text-xs)] no-underline whitespace-nowrap ${
                    isActive
                      ? 'text-[var(--color-ink)] font-semibold'
                      : 'text-[var(--color-muted)]'
                  }`}
                >
                  <Icon
                    className={`size-5 ${isActive ? 'text-[var(--color-accent)]' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
