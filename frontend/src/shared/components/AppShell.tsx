import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import {
  CalendarDays,
  CheckSquare,
  Home,
  Moon,
  Plus,
  ReceiptIndianRupee,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { type ReactNode, type TouchEvent, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { fetchCurrentUser } from '@/modules/auth/api';
import { AvatarCircle } from '@/shared/components/AvatarBadge';
import { BrandLogo } from '@/shared/components/BrandLogo';
import { SplashScreen } from '@/shared/components/SplashScreen';
import { OfflineBanner } from '@/shared/components/StateFeedback';
import { useOnlineStatus } from '@/shared/hooks/use-online-status';
import { triggerHaptic } from '@/shared/utils/haptics';
import { useSessionStore } from '@/stores/session-store';

interface NavItem {
  readonly to:
    | '/'
    | '/calendar'
    | '/expenses/new'
    | '/expenses'
    | '/duties'
    | '/room'
    | '/profile';
  readonly label: string;
  readonly icon: typeof Home;
  readonly isPrimaryAction?: boolean;
}

const MOBILE_TAB_ORDER = ['/', '/calendar', '/expenses/new', '/expenses', '/room'] as const;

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
  const isSuperAdminRoute = pathname.startsWith('/super-admin');
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = (e: TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, button, a, [data-no-swipe]')) {
      touchStartRef.current = null;
      return;
    }
    let node: HTMLElement | null = target;
    while (node && node !== e.currentTarget) {
      if (node.scrollWidth > node.clientWidth + 6) {
        touchStartRef.current = null;
        return;
      }
      node = node.parentElement;
    }
    const touch = e.touches[0];
    if (touch) {
      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    }
  };

  const handleTouchEnd = (e: TouchEvent<HTMLElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) {
      return;
    }
    const touch = e.changedTouches[0];
    if (!touch) {
      return;
    }
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.45) {
      return;
    }
    const currentIndex = MOBILE_TAB_ORDER.indexOf(
      pathname as (typeof MOBILE_TAB_ORDER)[number],
    );
    if (currentIndex === -1) {
      return;
    }
    const nextIndex = dx < 0 ? currentIndex + 1 : currentIndex - 1;
    const nextRoute = MOBILE_TAB_ORDER[nextIndex];
    if (nextRoute) {
      triggerHaptic('light');
      void navigate({ to: nextRoute });
    }
  };

  const meQuery = useQuery({
    queryKey: ['auth-me'],
    queryFn: fetchCurrentUser,
    retry: false,
    staleTime: 60_000,
    enabled: !isSuperAdminRoute,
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
    if (isSuperAdminRoute) {
      return;
    }
    if (meQuery.isPending && !sessionUser) {
      return;
    }
    if (!isAuthRoute && !sessionUser && !meQuery.data?.user) {
      void navigate({ to: '/login', replace: true });
    } else if (isAuthRoute && sessionUser) {
      void navigate({ to: '/', replace: true });
    }
  }, [isAuthRoute, isSuperAdminRoute, meQuery.data?.user, meQuery.isPending, navigate, sessionUser]);

  if (isSuperAdminRoute) {
    return <>{children}</>;
  }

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
              onClick={() => {
                triggerHaptic('light');
                toggleTheme();
              }}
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
              to="/profile"
              onClick={() => triggerHaptic('light')}
              aria-label="Profile and account settings"
              className="rounded-full no-underline inline-flex items-center tap-press"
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
              to="/profile"
              className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-[var(--text-sm)] font-medium no-underline transition-colors duration-[var(--dur-micro)] ${
                pathname === '/profile'
                  ? 'cta-surface font-semibold'
                  : 'text-[var(--color-muted)] hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]'
              }`}
            >
              <User className="size-4 shrink-0" aria-hidden="true" />
              <span>Profile</span>
            </Link>
          </div>
        </aside>

        <main
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="flex-1 min-w-0 px-4 py-5 md:px-8 md:py-6 pb-safe-floating-nav md:pb-8"
        >
          <div key={pathname} className="mx-auto max-w-3xl page-enter">
            {children}
          </div>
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
                    onClick={() => triggerHaptic('medium')}
                    aria-label={item.label}
                    className="inline-flex items-center justify-center size-11 rounded-full cta-surface no-underline shadow-[var(--shadow-card)] tap-press"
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
                  onClick={() => triggerHaptic('light')}
                  className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] no-underline whitespace-nowrap tap-press ${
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
