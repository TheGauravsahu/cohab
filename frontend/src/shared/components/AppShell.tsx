import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import {
  CalendarDays,
  CheckSquare,
  Home,
  LogOut,
  Moon,
  Plus,
  ReceiptIndianRupee,
  Sun,
  Users,
} from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { fetchCurrentUser } from '@/modules/auth/api';
import { AvatarCircle } from '@/shared/components/AvatarBadge';
import { BrandLogo } from '@/shared/components/BrandLogo';
import { SplashScreen } from '@/shared/components/SplashScreen';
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
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const prevOnlineRef = useRef<boolean>(isOnline);

  const theme = useSessionStore((s) => s.theme);
  const toggleTheme = useSessionStore((s) => s.toggleTheme);
  const sessionUser = useSessionStore((s) => s.sessionUser);
  const setSessionUser = useSessionStore((s) => s.setSessionUser);

  const isAuthRoute = pathname === '/login';

  const meQuery = useQuery({
    queryKey: ['auth-me'],
    queryFn: fetchCurrentUser,
    retry: false,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (meQuery.data?.user) {
      setSessionUser(meQuery.data.user);
    } else if (meQuery.isError && sessionUser !== null) {
      setSessionUser(null);
    }
  }, [meQuery.data, meQuery.isError, sessionUser, setSessionUser]);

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

  useEffect(() => {
    if (meQuery.isPending && !sessionUser) {
      return;
    }
    if (!isAuthRoute && !sessionUser && !meQuery.data?.user) {
      void navigate({ to: '/login', replace: true });
    } else if (isAuthRoute && sessionUser) {
      void navigate({ to: '/', replace: true });
    }
  }, [isAuthRoute, meQuery.data?.user, meQuery.isPending, navigate, sessionUser]);

  if (meQuery.isPending && !sessionUser) {
    return <SplashScreen />;
  }

  if (isAuthRoute) {
    if (sessionUser) {
      return <SplashScreen label="Opening your room..." />;
    }
    return (
      <div className="min-h-dvh flex flex-col bg-[var(--color-paper)] text-[var(--color-ink)]">
        {!isOnline ? <OfflineBanner /> : null}
        <main className="flex-1 flex flex-col">{children}</main>
      </div>
    );
  }

  if (!sessionUser) {
    return <SplashScreen label="Redirecting to sign in..." />;
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--color-paper)] text-[var(--color-ink)]">
      {!isOnline ? <OfflineBanner /> : null}

      <header className="sticky top-0 z-[var(--z-sticky-nav)] glass-chrome border-b border-[var(--color-rule)]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3 min-w-0 no-underline">
            <BrandLogo size={36} />
            <div className="min-w-0 leading-tight">
              <p className="text-[11px] text-[var(--color-muted)] truncate whitespace-nowrap">
                {!isOnline ? 'Offline' : sessionUser.roomName}
              </p>
              <p className="text-[var(--text-sm)] font-semibold text-[var(--color-ink)] truncate whitespace-nowrap">
                Welcome, {sessionUser.displayName}
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2 shrink-0">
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

            <Link
              to="/room"
              aria-label="Room profile and sign out"
              className="rounded-full no-underline inline-flex items-center"
            >
              <AvatarCircle name={sessionUser.displayName} size="sm" />
            </Link>
          </div>
        </div>
      </header>

      <div className="flex-1 mx-auto w-full max-w-6xl flex">
        <aside
          aria-label="Primary navigation"
          className="hidden md:flex md:w-60 md:shrink-0 md:flex-col md:border-r md:border-[var(--color-rule)] md:p-4 md:gap-1.5"
        >
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-[var(--text-sm)] font-medium no-underline transition-colors duration-[var(--dur-micro)] ${
                  isActive
                    ? 'cta-surface font-semibold'
                    : 'text-[var(--color-muted)] hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]'
                }`}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="mt-auto pt-4 border-t border-[var(--color-rule)]">
            <Link
              to="/room"
              className="flex items-center gap-3 rounded-full px-4 py-2.5 text-[var(--text-sm)] font-medium text-[var(--color-muted)] hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)] no-underline"
            >
              <LogOut className="size-4 shrink-0" aria-hidden="true" />
              <span>Account</span>
            </Link>
          </div>
        </aside>

        <main className="flex-1 min-w-0 px-4 py-5 md:px-8 md:py-6 pb-safe-floating-nav md:pb-8">
          <div className="mx-auto max-w-3xl">{children}</div>
        </main>
      </div>

      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-[var(--z-sticky-nav)] px-4 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pointer-events-none"
      >
        <ul className="pointer-events-auto mx-auto max-w-md h-16 rounded-full glass-chrome border border-[var(--color-rule)] shadow-[var(--shadow-lift)] grid grid-cols-5 items-center px-2 m-0 list-none">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.to;

            if (item.isPrimaryAction) {
              return (
                <li key={item.to} className="flex justify-center">
                  <Link
                    to={item.to}
                    aria-label={item.label}
                    className="inline-flex items-center justify-center size-11 rounded-full cta-surface no-underline shadow-[var(--shadow-card)]"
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
                  className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] no-underline whitespace-nowrap ${
                    isActive
                      ? 'text-[var(--color-ink)] font-semibold'
                      : 'text-[var(--color-muted)]'
                  }`}
                >
                  <Icon className="size-[19px]" aria-hidden="true" />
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
