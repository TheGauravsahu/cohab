import {
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { AuthPage } from '@/modules/auth/AuthPage';
import { CalendarPage } from '@/modules/calendar/CalendarPage';
import { DashboardPage } from '@/modules/dashboard/DashboardPage';
import { DutiesPage } from '@/modules/duties/DutiesPage';
import { AddExpensePage } from '@/modules/expenses/AddExpensePage';
import { ExpensesPage } from '@/modules/expenses/ExpensesPage';
import { ProfilePage } from '@/modules/profile/ProfilePage';
import { RoomPage } from '@/modules/rooms/RoomPage';
import { SuperAdminPage } from '@/modules/super-admin/SuperAdminPage';
import { AppShell } from '@/shared/components/AppShell';

const rootRoute = createRootRoute({
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});

const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: DashboardPage,
});

const authRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: AuthPage,
});

const calendarRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/calendar',
  component: CalendarPage,
});

const expensesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/expenses',
  component: ExpensesPage,
});

const addExpenseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/expenses/new',
  component: AddExpensePage,
});

const dutiesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/duties',
  component: DutiesPage,
});

const roomRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/room',
  component: RoomPage,
});

const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/profile',
  component: ProfilePage,
});

const superAdminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/super-admin',
  component: SuperAdminPage,
});

const routeTree = rootRoute.addChildren([
  dashboardRoute,
  authRoute,
  calendarRoute,
  expensesRoute,
  addExpenseRoute,
  dutiesRoute,
  roomRoute,
  profileRoute,
  superAdminRoute,
]);

export const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
