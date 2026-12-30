import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { cors } from 'hono/cors';
import type { MiddlewareHandler } from 'hono';
import { backendEnv } from '../config/env.js';
import { checkDatabaseHealth } from '../infrastructure/database/client.js';
import {
  type AppVariables,
  requireAuth,
  requireRoomHead,
  SESSION_COOKIE_NAME,
} from '../modules/auth/server/auth-middleware.js';
import {
  changeMemberPassword,
  loginMember,
  registerRoomHead,
  revokeSession,
} from '../modules/auth/services/auth-service.js';
import {
  createRoomCalendarEvent,
  getRoomCalendarFeed,
} from '../modules/calendar/services/calendar-service.js';
import {
  autoAssignRoomDuties,
  completeDutyAssignment,
  createRoomDutyAssignment,
  exemptMemberFromDuties,
  listRoomDuties,
  listRoomDutyTemplates,
  listRoomDutySwaps,
  reassignDutyAssignment,
  removeDutyAssignment,
} from '../modules/duties/services/duty-service.js';
import {
  listMyPendingDutySwapRequests,
  requestRoomDutySwap,
  respondToRoomDutySwap,
} from '../modules/duties/services/swap-request-service.js';
import {
  createRoomExpense,
  getRoomExpensesOverview,
} from '../modules/expenses/services/expense-service.js';
import {
  addRoomMember,
  getDashboardSummary,
  getRoomOverview,
} from '../modules/rooms/services/room-service.js';
import {
  loginSuperAdmin,
  revokeSuperAdminSession,
} from '../modules/super-admin/services/admin-auth-service.js';
import {
  cancelDutyAsSuperAdmin,
  reassignDutyAsSuperAdmin,
} from '../modules/super-admin/services/admin-duty-service.js';
import {
  createAdminRow,
  deleteAdminRow,
  listAdminRows,
  listAdminTables,
  listSuperAdminAudit,
  previewAdminTableReset,
  resetAdminTable,
  updateAdminRow,
} from '../modules/super-admin/services/admin-table-service.js';
import {
  requireSuperAdmin,
  SUPER_ADMIN_COOKIE_NAME,
} from '../modules/super-admin/server/admin-middleware.js';
import { recordSettlement } from '../modules/settlements/services/settlement-service.js';
import { AppError } from '../shared/types/errors.js';
import {
  AddMemberBodySchema,
  AutoAssignDutiesBodySchema,
  CalendarEventSchema,
  ChangePasswordBodySchema,
  CreateCalendarEventBodySchema,
  CreateDutyBodySchema,
  ExemptMemberFromDutiesBodySchema,
  CreateExpenseBodySchema,
  DashboardResponseSchema,
  DutyAssignmentSchema,
  DutySwapRequestSchema,
  DutyTemplateSchema,
  DutySwapsResponseSchema,
  ErrorResponseSchema,
  ExpensesOverviewResponseSchema,
  HealthResponseSchema,
  LoginBodySchema,
  RecordSettlementBodySchema,
  RequestDutySwapBodySchema,
  RespondDutySwapBodySchema,
  ReassignDutyBodySchema,
  RegisterHeadBodySchema,
  RoomMemberSchema,
  RoomOverviewResponseSchema,
  SessionUserSchema,
  SuperAdminLoginBodySchema,
  SuperAdminRecordSchema,
  SuperAdminResetPreviewSchema,
  SuperAdminRowsPageSchema,
  SuperAdminTableSchema,
} from './schemas.js';

function getSessionCookieOptions() {
  return {
    httpOnly: true,
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
    sameSite: backendEnv.isProduction ? ('None' as const) : ('Lax' as const),
    secure: backendEnv.isProduction,
  };
}

function getSuperAdminCookieOptions() {
  return {
    httpOnly: true,
    path: '/',
    maxAge: 60 * 60 * 4,
    sameSite: backendEnv.isProduction ? ('None' as const) : ('Lax' as const),
    secure: backendEnv.isProduction,
  };
}

function buildAllowedOrigins(): Set<string> {
  const configured = backendEnv.frontendOrigin
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter((origin) => origin.length > 0);

  if (!backendEnv.isProduction) {
    configured.push('http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173');
  }

  return new Set(configured);
}

const healthRoute = createRoute({
  method: 'get',
  path: '/health',
  tags: ['System'],
  summary: 'Check API and Neon PostgreSQL health',
  responses: {
    200: {
      description: 'Service health status',
      content: { 'application/json': { schema: HealthResponseSchema } },
    },
  },
});

const registerHeadRoute = createRoute({
  method: 'post',
  path: '/auth/register-head',
  tags: ['Auth'],
  summary: 'Register a Room Head and create a private room',
  request: {
    body: { content: { 'application/json': { schema: RegisterHeadBodySchema } } },
  },
  responses: {
    201: {
      description: 'Room and Room Head account created',
      content: { 'application/json': { schema: z.object({ user: SessionUserSchema }) } },
    },
    400: { description: 'Validation error', content: { 'application/json': { schema: ErrorResponseSchema } } },
    409: { description: 'Username conflict', content: { 'application/json': { schema: ErrorResponseSchema } } },
  },
});

const loginRoute = createRoute({
  method: 'post',
  path: '/auth/login',
  tags: ['Auth'],
  summary: 'Sign in as a Member or Room Head',
  request: {
    body: { content: { 'application/json': { schema: LoginBodySchema } } },
  },
  responses: {
    200: {
      description: 'Authenticated session created',
      content: { 'application/json': { schema: z.object({ user: SessionUserSchema }) } },
    },
    401: { description: 'Invalid credentials', content: { 'application/json': { schema: ErrorResponseSchema } } },
  },
});

const logoutRoute = createRoute({
  method: 'post',
  path: '/auth/logout',
  tags: ['Auth'],
  summary: 'Sign out and revoke active session',
  responses: {
    200: {
      description: 'Session revoked',
      content: { 'application/json': { schema: z.object({ ok: z.boolean() }) } },
    },
  },
});

const meRoute = createRoute({
  method: 'get',
  path: '/auth/me',
  tags: ['Auth'],
  summary: 'Get current authenticated room member',
  security: [{ cookieAuth: [] }],
  middleware: [requireAuth] as const,
  responses: {
    200: {
      description: 'Authenticated user context',
      content: { 'application/json': { schema: z.object({ user: SessionUserSchema }) } },
    },
    401: { description: 'Not authenticated', content: { 'application/json': { schema: ErrorResponseSchema } } },
  },
});

const changePasswordRoute = createRoute({
  method: 'post',
  path: '/auth/change-password',
  tags: ['Auth'],
  summary: 'Change current member password (requires current password)',
  security: [{ cookieAuth: [] }],
  middleware: [requireAuth] as const,
  request: {
    body: { content: { 'application/json': { schema: ChangePasswordBodySchema } } },
  },
  responses: {
    200: {
      description: 'Password updated',
      content: { 'application/json': { schema: z.object({ ok: z.boolean() }) } },
    },
    400: { description: 'Invalid current password or validation error', content: { 'application/json': { schema: ErrorResponseSchema } } },
    401: { description: 'Not authenticated', content: { 'application/json': { schema: ErrorResponseSchema } } },
  },
});

const dashboardRoute = createRoute({
  method: 'get',
  path: '/rooms/current/dashboard',
  tags: ['Rooms'],
  summary: 'Get member net balance and today duties',
  security: [{ cookieAuth: [] }],
  responses: {
    200: {
      description: 'Room dashboard summary',
      content: { 'application/json': { schema: DashboardResponseSchema } },
    },
    401: { description: 'Not authenticated', content: { 'application/json': { schema: ErrorResponseSchema } } },
  },
});

const roomOverviewRoute = createRoute({
  method: 'get',
  path: '/rooms/current/overview',
  tags: ['Rooms'],
  summary: 'Get room KPIs, members directory, and activity log',
  security: [{ cookieAuth: [] }],
  responses: {
    200: {
      description: 'Room overview',
      content: { 'application/json': { schema: RoomOverviewResponseSchema } },
    },
    401: { description: 'Not authenticated', content: { 'application/json': { schema: ErrorResponseSchema } } },
  },
});

const addMemberRoute = createRoute({
  method: 'post',
  path: '/rooms/current/members',
  tags: ['Members'],
  summary: 'Add a roommate account (Room Head only)',
  security: [{ cookieAuth: [] }],
  middleware: [requireRoomHead] as const,
  request: {
    body: { content: { 'application/json': { schema: AddMemberBodySchema } } },
  },
  responses: {
    201: {
      description: 'Member added',
      content: { 'application/json': { schema: z.object({ member: RoomMemberSchema }) } },
    },
    403: { description: 'Room Head required', content: { 'application/json': { schema: ErrorResponseSchema } } },
    409: { description: 'Username taken', content: { 'application/json': { schema: ErrorResponseSchema } } },
  },
});

const listExpensesRoute = createRoute({
  method: 'get',
  path: '/rooms/current/expenses',
  tags: ['Expenses'],
  summary: 'List room expenses, member balances, and simplified settlements',
  security: [{ cookieAuth: [] }],
  responses: {
    200: {
      description: 'Expenses overview',
      content: { 'application/json': { schema: ExpensesOverviewResponseSchema } },
    },
  },
});

const createExpenseRoute = createRoute({
  method: 'post',
  path: '/rooms/current/expenses',
  tags: ['Expenses'],
  summary: 'Create a shared expense with integer-paise split calculation',
  security: [{ cookieAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: CreateExpenseBodySchema } } },
  },
  responses: {
    200: {
      description: 'Deduplicated idempotent expense',
      content: {
        'application/json': {
          schema: z.object({ expenseId: z.string().uuid(), deduplicated: z.boolean() }),
        },
      },
    },
    201: {
      description: 'Expense created',
      content: {
        'application/json': {
          schema: z.object({ expenseId: z.string().uuid(), deduplicated: z.boolean() }),
        },
      },
    },
  },
});

const recordSettlementRoute = createRoute({
  method: 'post',
  path: '/rooms/current/settlements',
  tags: ['Settlements'],
  summary: 'Record a verified partial or full settlement payment',
  security: [{ cookieAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: RecordSettlementBodySchema } } },
  },
  responses: {
    200: {
      description: 'Deduplicated settlement',
      content: {
        'application/json': {
          schema: z.object({ settlementId: z.string().uuid(), deduplicated: z.boolean() }),
        },
      },
    },
    201: {
      description: 'Settlement recorded',
      content: {
        'application/json': {
          schema: z.object({ settlementId: z.string().uuid(), deduplicated: z.boolean() }),
        },
      },
    },
  },
});

const listDutiesRoute = createRoute({
  method: 'get',
  path: '/rooms/current/duties',
  tags: ['Duties'],
  summary: 'List scheduled room duty assignments',
  security: [{ cookieAuth: [] }],
  responses: {
    200: {
      description: 'Duty assignments list',
      content: { 'application/json': { schema: z.array(DutyAssignmentSchema) } },
    },
  },
});

const listDutyTemplatesRoute = createRoute({
  method: 'get',
  path: '/rooms/current/duties/templates',
  tags: ['Duties'],
  summary: 'List built-in and room-specific duty task templates',
  security: [{ cookieAuth: [] }],
  responses: {
    200: {
      description: 'Available duty task templates',
      content: { 'application/json': { schema: z.array(DutyTemplateSchema) } },
    },
  },
});

const createDutyRoute = createRoute({
  method: 'post',
  path: '/rooms/current/duties/assignments',
  tags: ['Duties'],
  summary: 'Assign a duty to a roommate (Room Head only)',
  security: [{ cookieAuth: [] }],
  middleware: [requireRoomHead] as const,
  request: {
    body: { content: { 'application/json': { schema: CreateDutyBodySchema } } },
  },
  responses: {
    201: {
      description: 'Duty assignment created',
      content: { 'application/json': { schema: z.object({ assignment: DutyAssignmentSchema }) } },
    },
  },
});

const autoAssignDutiesRoute = createRoute({
  method: 'post',
  path: '/rooms/current/duties/auto-assign',
  tags: ['Duties'],
  summary: 'Distribute a selected task across active roommates for a month (Room Head only)',
  security: [{ cookieAuth: [] }],
  middleware: [requireRoomHead] as const,
  request: {
    body: { content: { 'application/json': { schema: AutoAssignDutiesBodySchema } } },
  },
  responses: {
    201: {
      description: 'Monthly duties assigned',
      content: {
        'application/json': {
          schema: z.object({ assignments: z.array(DutyAssignmentSchema) }),
        },
      },
    },
  },
});

const completeDutyRoute = createRoute({
  method: 'post',
  path: '/rooms/current/duties/assignments/{id}/complete',
  tags: ['Duties'],
  summary: 'Mark a duty assignment completed',
  security: [{ cookieAuth: [] }],
  request: {
    params: z.object({ id: z.string().uuid() }),
  },
  responses: {
    200: {
      description: 'Duty marked completed',
      content: {
        'application/json': {
          schema: z.object({ id: z.string().uuid(), status: z.literal('COMPLETED') }),
        },
      },
    },
  },
});

const reassignDutyRoute = createRoute({
  method: 'post',
  path: '/rooms/current/duties/assignments/{id}/reassign',
  tags: ['Duties'],
  summary: 'Change a pending duty assignee (Room Head only)',
  security: [{ cookieAuth: [] }],
  middleware: [requireRoomHead] as const,
  request: {
    params: z.object({ id: z.string().uuid() }),
    body: { content: { 'application/json': { schema: ReassignDutyBodySchema } } },
  },
  responses: {
    200: {
      description: 'Duty assignee changed',
      content: { 'application/json': { schema: z.object({ assignment: DutyAssignmentSchema }) } },
    },
  },
});

const removeDutyRoute = createRoute({
  method: 'delete',
  path: '/rooms/current/duties/assignments/{id}',
  tags: ['Duties'],
  summary: 'Remove a pending duty assignment without deleting its history (Room Head only)',
  security: [{ cookieAuth: [] }],
  middleware: [requireRoomHead] as const,
  request: {
    params: z.object({ id: z.string().uuid() }),
  },
  responses: {
    200: {
      description: 'Duty assignment removed',
      content: {
        'application/json': {
          schema: z.object({ id: z.string().uuid(), removed: z.literal(true) }),
        },
      },
    },
  },
});

const exemptMemberFromDutiesRoute = createRoute({
  method: 'post',
  path: '/rooms/current/duties/exemptions',
  tags: ['Duties'],
  summary: 'Exempt a roommate over a date range and redistribute pending duties (Room Head only)',
  security: [{ cookieAuth: [] }],
  middleware: [requireRoomHead] as const,
  request: {
    body: {
      content: { 'application/json': { schema: ExemptMemberFromDutiesBodySchema } },
    },
  },
  responses: {
    201: {
      description: 'Duty exemption applied and pending duties redistributed',
      content: {
        'application/json': {
          schema: z.object({
            availabilityId: z.string().uuid(),
            reassignedCount: z.number().int().nonnegative(),
          }),
        },
      },
    },
  },
});

const requestDutySwapRoute = createRoute({
  method: 'post',
  path: '/rooms/current/duties/assignments/{id}/swap-requests',
  tags: ['Duties'],
  summary: 'Request a duty swap from the assigned member to a chosen roommate',
  security: [{ cookieAuth: [] }],
  request: {
    params: z.object({ id: z.string().uuid() }),
    body: { content: { 'application/json': { schema: RequestDutySwapBodySchema } } },
  },
  responses: {
    200: {
      description: 'Existing pending request returned for an idempotent retry',
      content: {
        'application/json': {
          schema: z.object({ id: z.string().uuid(), status: z.literal('PENDING') }),
        },
      },
    },
    201: {
      description: 'Swap request created for the selected target',
      content: {
        'application/json': {
          schema: z.object({ id: z.string().uuid(), status: z.literal('PENDING') }),
        },
      },
    },
  },
});

const listDutySwapRequestsRoute = createRoute({
  method: 'get',
  path: '/rooms/current/duties/swap-requests',
  tags: ['Duties'],
  summary: 'List current member incoming and outgoing pending swap requests',
  security: [{ cookieAuth: [] }],
  responses: {
    200: {
      description: 'Swap requests involving current member',
      content: { 'application/json': { schema: z.array(DutySwapRequestSchema) } },
    },
  },
});

const respondDutySwapRoute = createRoute({
  method: 'post',
  path: '/rooms/current/duties/swap-requests/{id}/respond',
  tags: ['Duties'],
  summary: 'Accept or decline a swap request as its selected target',
  security: [{ cookieAuth: [] }],
  request: {
    params: z.object({ id: z.string().uuid() }),
    body: { content: { 'application/json': { schema: RespondDutySwapBodySchema } } },
  },
  responses: {
    200: {
      description: 'Swap request response recorded',
      content: {
        'application/json': {
          schema: z.object({
            id: z.string().uuid(),
            status: z.enum(['ACCEPTED', 'REJECTED']),
            resolution: z.enum(['CREATED_DUE', 'SETTLED_DUE']).optional(),
          }),
        },
      },
    },
  },
});

const listDutySwapsRoute = createRoute({
  method: 'get',
  path: '/rooms/current/duties/swaps',
  tags: ['Duties'],
  summary: 'List open duty swap dues and recent swap history for the room',
  security: [{ cookieAuth: [] }],
  responses: {
    200: {
      description: 'Duty swap dues and history',
      content: { 'application/json': { schema: DutySwapsResponseSchema } },
    },
  },
});

const listCalendarRoute = createRoute({
  method: 'get',
  path: '/rooms/current/calendar',
  tags: ['Calendar'],
  summary: 'Get unified room calendar (duties, bill deadlines, events, dynamic holidays)',
  security: [{ cookieAuth: [] }],
  request: {
    query: z.object({
      view: z.string().optional(),
      year: z.coerce.number().int().min(2000).max(2100).optional(),
    }),
  },
  responses: {
    200: {
      description: 'Calendar events feed',
      content: { 'application/json': { schema: z.array(CalendarEventSchema) } },
    },
  },
});

const createCalendarEventRoute = createRoute({
  method: 'post',
  path: '/rooms/current/calendar/events',
  tags: ['Calendar'],
  summary: 'Add a bill deadline or custom room event',
  security: [{ cookieAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: CreateCalendarEventBodySchema } } },
  },
  responses: {
    201: {
      description: 'Calendar event added',
      content: { 'application/json': { schema: z.object({ event: CalendarEventSchema }) } },
    },
  },
});

const superAdminLoginRoute = createRoute({
  method: 'post',
  path: '/super-admin/auth/login',
  tags: ['Super Admin'],
  summary: 'Create a separate Super Admin session',
  request: {
    body: { content: { 'application/json': { schema: SuperAdminLoginBodySchema } } },
  },
  responses: {
    200: {
      description: 'Super Admin session created',
      content: { 'application/json': { schema: z.object({ admin: z.object({ id: z.string().uuid(), username: z.string() }) }) } },
    },
  },
});

const superAdminMeRoute = createRoute({
  method: 'get',
  path: '/super-admin/auth/me',
  tags: ['Super Admin'],
  summary: 'Get the current Super Admin identity',
  security: [{ superAdminCookieAuth: [] }],
  middleware: [requireSuperAdmin] as const,
  responses: {
    200: {
      description: 'Authenticated Super Admin identity',
      content: { 'application/json': { schema: z.object({ admin: z.object({ id: z.string().uuid(), username: z.string() }) }) } },
    },
  },
});

const superAdminLogoutRoute = createRoute({
  method: 'post',
  path: '/super-admin/auth/logout',
  tags: ['Super Admin'],
  summary: 'Revoke the current Super Admin session',
  responses: {
    200: {
      description: 'Session revoked',
      content: { 'application/json': { schema: z.object({ ok: z.literal(true) }) } },
    },
  },
});

const superAdminTablesRoute = createRoute({
  method: 'get',
  path: '/super-admin/tables',
  tags: ['Super Admin'],
  summary: 'List allowlisted database tables and permitted operations',
  security: [{ superAdminCookieAuth: [] }],
  middleware: [requireSuperAdmin] as const,
  responses: {
    200: {
      description: 'Allowlisted tables',
      content: { 'application/json': { schema: z.object({ tables: z.array(SuperAdminTableSchema) }) } },
    },
  },
});

const superAdminRowsRoute = createRoute({
  method: 'get',
  path: '/super-admin/tables/{table}/rows',
  tags: ['Super Admin'],
  summary: 'List table rows with keyset pagination',
  security: [{ superAdminCookieAuth: [] }],
  middleware: [requireSuperAdmin] as const,
  request: {
    params: z.object({ table: z.string().regex(/^[a-z_]+$/) }),
    query: z.object({
      limit: z.coerce.number().int().min(1).max(100).default(20),
      cursor: z.string().optional(),
    }),
  },
  responses: {
    200: {
      description: 'Page of allowlisted records',
      content: { 'application/json': { schema: SuperAdminRowsPageSchema } },
    },
  },
});

const superAdminCreateRowRoute = createRoute({
  method: 'post',
  path: '/super-admin/tables/{table}/rows',
  tags: ['Super Admin'],
  summary: 'Create an allowlisted record',
  security: [{ superAdminCookieAuth: [] }],
  middleware: [requireSuperAdmin] as const,
  request: {
    params: z.object({ table: z.string().regex(/^[a-z_]+$/) }),
    body: { content: { 'application/json': { schema: SuperAdminRecordSchema } } },
  },
  responses: {
    201: {
      description: 'Record created and audited',
      content: { 'application/json': { schema: z.object({ record: SuperAdminRecordSchema }) } },
    },
  },
});

const superAdminUpdateRowRoute = createRoute({
  method: 'patch',
  path: '/super-admin/tables/{table}/rows/{id}',
  tags: ['Super Admin'],
  summary: 'Update an allowlisted record',
  security: [{ superAdminCookieAuth: [] }],
  middleware: [requireSuperAdmin] as const,
  request: {
    params: z.object({ table: z.string().regex(/^[a-z_]+$/), id: z.string().uuid() }),
    body: { content: { 'application/json': { schema: SuperAdminRecordSchema } } },
  },
  responses: {
    200: {
      description: 'Record updated and audited',
      content: { 'application/json': { schema: z.object({ record: SuperAdminRecordSchema }) } },
    },
  },
});

const superAdminDeleteRowRoute = createRoute({
  method: 'delete',
  path: '/super-admin/tables/{table}/rows/{id}',
  tags: ['Super Admin'],
  summary: 'Delete an individually deletable allowlisted record',
  security: [{ superAdminCookieAuth: [] }],
  middleware: [requireSuperAdmin] as const,
  request: {
    params: z.object({ table: z.string().regex(/^[a-z_]+$/), id: z.string().uuid() }),
  },
  responses: {
    200: {
      description: 'Record deleted and audited',
      content: { 'application/json': { schema: z.object({ ok: z.literal(true) }) } },
    },
  },
});

const superAdminResetPreviewRoute = createRoute({
  method: 'get',
  path: '/super-admin/tables/{table}/reset-preview',
  tags: ['Super Admin'],
  summary: 'Preview an allowlisted table reset',
  security: [{ superAdminCookieAuth: [] }],
  middleware: [requireSuperAdmin] as const,
  request: {
    params: z.object({ table: z.string().regex(/^[a-z_]+$/) }),
  },
  responses: {
    200: {
      description: 'Reset preview requiring typed confirmation and password',
      content: { 'application/json': { schema: SuperAdminResetPreviewSchema } },
    },
  },
});

const superAdminResetRoute = createRoute({
  method: 'post',
  path: '/super-admin/tables/{table}/reset',
  tags: ['Super Admin'],
  summary: 'Reset an allowlisted table with fresh password confirmation',
  security: [{ superAdminCookieAuth: [] }],
  middleware: [requireSuperAdmin] as const,
  request: {
    params: z.object({ table: z.string().regex(/^[a-z_]+$/) }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            confirmationPhrase: z.string().min(1).max(100),
            expectedRowCount: z.number().int().nonnegative(),
            expectedFingerprint: z.string().length(32),
            currentPassword: z.string().min(12).max(128),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Table reset and audit record created',
      content: {
        'application/json': {
          schema: z.object({ deletedCount: z.number().int(), auditId: z.string().uuid() }),
        },
      },
    },
  },
});

const superAdminAuditRoute = createRoute({
  method: 'get',
  path: '/super-admin/audit',
  tags: ['Super Admin'],
  summary: 'List append-only Super Admin audit entries',
  security: [{ superAdminCookieAuth: [] }],
  middleware: [requireSuperAdmin] as const,
  request: {
    query: z.object({
      limit: z.coerce.number().int().min(1).max(100).default(20),
      cursor: z.string().optional(),
    }),
  },
  responses: {
    200: {
      description: 'Page of Super Admin audit entries',
      content: { 'application/json': { schema: SuperAdminRowsPageSchema } },
    },
  },
});

const superAdminReassignDutyRoute = createRoute({
  method: 'post',
  path: '/super-admin/duties/assignments/{id}/reassign',
  tags: ['Super Admin'],
  summary: 'Reassign a pending duty across active members within its room',
  security: [{ superAdminCookieAuth: [] }],
  middleware: [requireSuperAdmin] as const,
  request: {
    params: z.object({ id: z.string().uuid() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({ targetMemberId: z.string().uuid() }),
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Duty reassigned and audited',
      content: {
        'application/json': {
          schema: z.object({
            id: z.string().uuid(),
            status: z.literal('PENDING'),
            assignedMemberId: z.string().uuid(),
          }),
        },
      },
    },
  },
});

const superAdminCancelDutyRoute = createRoute({
  method: 'delete',
  path: '/super-admin/duties/assignments/{id}',
  tags: ['Super Admin'],
  summary: 'Cancel a pending duty without deleting its history',
  security: [{ superAdminCookieAuth: [] }],
  middleware: [requireSuperAdmin] as const,
  request: { params: z.object({ id: z.string().uuid() }) },
  responses: {
    200: {
      description: 'Duty cancelled and audited',
      content: {
        'application/json': {
          schema: z.object({ id: z.string().uuid(), status: z.literal('CANCELLED') }),
        },
      },
    },
  },
});

export function createApiApp() {
  const app = new OpenAPIHono<{ Variables: AppVariables }>({
    defaultHook: (result, c) => {
      if (!result.success) {
        return c.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: result.error.issues[0]?.message ?? 'Invalid request payload.',
            },
          },
          400,
        );
      }
      return undefined;
    },
  });

  const allowedOrigins = buildAllowedOrigins();

  app.use(
    '*',
    cors({
      origin: (origin) => {
        if (!origin) {
          return backendEnv.frontendOrigin.replace(/\/$/, '');
        }
        const normalized = origin.replace(/\/$/, '');
        if (
          !backendEnv.isProduction &&
          /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized)
        ) {
          return normalized;
        }
        return allowedOrigins.has(normalized) ? normalized : null;
      },
      credentials: true,
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  app.onError((err, c) => {
    if (err instanceof AppError) {
      return c.json(
        { error: { code: err.code, message: err.message } },
        err.httpStatus as 400 | 401 | 403 | 404 | 409 | 422 | 500 | 502 | 503,
      );
    }

    console.error('[cohab-backend] Unhandled error:', err);
    return c.json(
      { error: { code: 'INTERNAL_ERROR', message: 'Internal server error.' } },
      500,
    );
  });

  app.openAPIRegistry.registerComponent('securitySchemes', 'cookieAuth', {
    type: 'apiKey',
    in: 'cookie',
    name: SESSION_COOKIE_NAME,
    description: 'HTTP-only room session cookie issued on /api/v1/auth/login or /api/v1/auth/register-head',
  });
  app.openAPIRegistry.registerComponent('securitySchemes', 'superAdminCookieAuth', {
    type: 'apiKey',
    in: 'cookie',
    name: SUPER_ADMIN_COOKIE_NAME,
    description: 'Separate HTTP-only Super Admin session cookie.',
  });

  app.openapi(healthRoute, async (c) => {
    const database = await checkDatabaseHealth();
    return c.json(
      {
        status: 'ok',
        service: 'cohab-backend',
        database,
        timestamp: new Date().toISOString(),
      },
      200,
    );
  });

  const v1 = new OpenAPIHono<{ Variables: AppVariables }>({
    defaultHook: (result, c) => {
      if (!result.success) {
        return c.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: result.error.issues[0]?.message ?? 'Invalid request payload.',
            },
          },
          400,
        );
      }
      return undefined;
    },
  });

  v1.openapi(registerHeadRoute, async (c) => {
    const body = c.req.valid('json');
    const result = await registerRoomHead(body);
    setCookie(c, SESSION_COOKIE_NAME, result.sessionToken, getSessionCookieOptions());
    return c.json({ user: result.user }, 201);
  });

  v1.openapi(loginRoute, async (c) => {
    const body = c.req.valid('json');
    const result = await loginMember(body);
    setCookie(c, SESSION_COOKIE_NAME, result.sessionToken, getSessionCookieOptions());
    return c.json({ user: result.user }, 200);
  });

  v1.openapi(logoutRoute, async (c) => {
    const rawToken = getCookie(c, SESSION_COOKIE_NAME);
    if (rawToken) {
      await revokeSession(rawToken);
    }
    deleteCookie(c, SESSION_COOKIE_NAME, { path: '/' });
    return c.json({ ok: true }, 200);
  });

  v1.openapi(meRoute, (c) => {
    return c.json({ user: c.get('authUser') }, 200);
  });

  v1.openapi(changePasswordRoute, async (c) => {
    const user = c.get('authUser');
    const body = c.req.valid('json');
    const result = await changeMemberPassword({
      roomId: user.roomId,
      memberId: user.memberId,
      actorDisplayName: user.displayName,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
    });
    return c.json(result, 200);
  });

  v1.use('/rooms/current/*', requireAuth);

  v1.openapi(dashboardRoute, async (c) => {
    const user = c.get('authUser');
    const summary = await getDashboardSummary(user.roomId, user.memberId);
    return c.json(summary, 200);
  });

  v1.openapi(roomOverviewRoute, async (c) => {
    const user = c.get('authUser');
    const overview = await getRoomOverview(user.roomId);
    return c.json(overview, 200);
  });

  v1.openapi(addMemberRoute, async (c) => {
    const user = c.get('authUser');
    const body = c.req.valid('json');
    const member = await addRoomMember({
      roomId: user.roomId,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
      ...body,
    });
    return c.json({ member }, 201);
  });

  v1.openapi(listExpensesRoute, async (c) => {
    const user = c.get('authUser');
    const overview = await getRoomExpensesOverview(user.roomId);
    return c.json(overview, 200);
  });

  v1.openapi(createExpenseRoute, async (c) => {
    const user = c.get('authUser');
    const body = c.req.valid('json');
    const result = await createRoomExpense({
      roomId: user.roomId,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
      ...body,
    });
    return c.json(result, result.deduplicated ? 200 : 201);
  });

  v1.openapi(recordSettlementRoute, async (c) => {
    const user = c.get('authUser');
    const body = c.req.valid('json');
    const result = await recordSettlement({
      roomId: user.roomId,
      actorMemberId: user.memberId,
      ...body,
    });
    return c.json(result, result.deduplicated ? 200 : 201);
  });

  v1.openapi(listDutiesRoute, async (c) => {
    const user = c.get('authUser');
    const duties = await listRoomDuties(user.roomId);
    return c.json(duties, 200);
  });

  v1.openapi(listDutyTemplatesRoute, async (c) => {
    const user = c.get('authUser');
    const templates = await listRoomDutyTemplates(user.roomId);
    return c.json([...templates], 200);
  });

  v1.openapi(createDutyRoute, async (c) => {
    const user = c.get('authUser');
    const body = c.req.valid('json');
    const assignment = await createRoomDutyAssignment({
      roomId: user.roomId,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
      ...body,
    });
    return c.json({ assignment }, 201);
  });

  v1.openapi(autoAssignDutiesRoute, async (c) => {
    const user = c.get('authUser');
    const body = c.req.valid('json');
    const result = await autoAssignRoomDuties({
      roomId: user.roomId,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
      ...body,
    });
    return c.json(result, 201);
  });

  v1.openapi(completeDutyRoute, async (c) => {
    const user = c.get('authUser');
    const { id } = c.req.valid('param');
    const result = await completeDutyAssignment({
      roomId: user.roomId,
      assignmentId: id,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
    });
    return c.json(result, 200);
  });

  v1.openapi(reassignDutyRoute, async (c) => {
    const user = c.get('authUser');
    const { id } = c.req.valid('param');
    const { targetMemberId } = c.req.valid('json');
    const result = await reassignDutyAssignment({
      roomId: user.roomId,
      assignmentId: id,
      targetMemberId,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
    });
    return c.json(result, 200);
  });

  v1.openapi(removeDutyRoute, async (c) => {
    const user = c.get('authUser');
    const { id } = c.req.valid('param');
    const result = await removeDutyAssignment({
      roomId: user.roomId,
      assignmentId: id,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
    });
    return c.json(result, 200);
  });

  v1.openapi(exemptMemberFromDutiesRoute, async (c) => {
    const user = c.get('authUser');
    const body = c.req.valid('json');
    const result = await exemptMemberFromDuties({
      roomId: user.roomId,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
      ...body,
    });
    return c.json(result, 201);
  });

  v1.openapi(requestDutySwapRoute, async (c) => {
    const user = c.get('authUser');
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const result = await requestRoomDutySwap({
      roomId: user.roomId,
      assignmentId: id,
      ...body,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
    });
    return c.json({ id: result.id, status: result.status }, result.deduplicated ? 200 : 201);
  });

  v1.openapi(listDutySwapRequestsRoute, async (c) => {
    const user = c.get('authUser');
    const result = await listMyPendingDutySwapRequests({
      roomId: user.roomId,
      memberId: user.memberId,
    });
    return c.json(result, 200);
  });

  v1.openapi(respondDutySwapRoute, async (c) => {
    const user = c.get('authUser');
    const { id } = c.req.valid('param');
    const { decision } = c.req.valid('json');
    const result = await respondToRoomDutySwap({
      roomId: user.roomId,
      requestId: id,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
      decision,
    });
    return c.json(result, 200);
  });

  v1.openapi(listDutySwapsRoute, async (c) => {
    const user = c.get('authUser');
    const result = await listRoomDutySwaps(user.roomId);
    return c.json(result, 200);
  });

  v1.openapi(listCalendarRoute, async (c) => {
    const user = c.get('authUser');
    const { year } = c.req.valid('query');
    const events = await getRoomCalendarFeed(user.roomId, year);
    return c.json(events, 200);
  });

  v1.openapi(createCalendarEventRoute, async (c) => {
    const user = c.get('authUser');
    const body = c.req.valid('json');
    const eventItem = await createRoomCalendarEvent({
      roomId: user.roomId,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
      ...body,
    });
    return c.json({ event: eventItem }, 201);
  });

  const superAdminV1 = new OpenAPIHono<{ Variables: AppVariables }>({
    defaultHook: (result, c) => {
      if (!result.success) {
        return c.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: result.error.issues[0]?.message ?? 'Invalid request payload.',
            },
          },
          400,
        );
      }
      return undefined;
    },
  });

  const requireSuperAdminMutationOrigin: MiddlewareHandler<{ Variables: AppVariables }> = async (
    c,
    next,
  ) => {
    if (['POST', 'PATCH', 'DELETE'].includes(c.req.method)) {
      const origin = c.req.header('origin')?.replace(/\/$/, '');
      if (!origin || !allowedOrigins.has(origin)) {
        throw new AppError({
          code: 'AUTHORIZATION_ERROR',
          message: 'A trusted browser origin is required for Super Admin changes.',
          httpStatus: 403,
        });
      }
    }
    await next();
  };
  superAdminV1.use('/super-admin/*', requireSuperAdminMutationOrigin);

  superAdminV1.openapi(superAdminLoginRoute, async (c) => {
    const body = c.req.valid('json');
    const result = await loginSuperAdmin(body);
    setCookie(c, SUPER_ADMIN_COOKIE_NAME, result.sessionToken, getSuperAdminCookieOptions());
    return c.json({ admin: result.admin }, 200);
  });

  superAdminV1.openapi(superAdminMeRoute, (c) => {
    return c.json({ admin: c.get('platformAdmin') }, 200);
  });

  superAdminV1.openapi(superAdminLogoutRoute, async (c) => {
    const rawToken = getCookie(c, SUPER_ADMIN_COOKIE_NAME);
    if (rawToken) {
      await revokeSuperAdminSession(rawToken);
    }
    deleteCookie(c, SUPER_ADMIN_COOKIE_NAME, { path: '/' });
    return c.json({ ok: true }, 200);
  });

  superAdminV1.openapi(superAdminTablesRoute, (c) => {
    const tables = listAdminTables().map((table) => ({
      ...table,
      fields: [...table.fields],
      editableFields: [...table.editableFields],
      requiredOnCreate: [...table.requiredOnCreate],
    }));
    return c.json({ tables }, 200);
  });

  superAdminV1.openapi(superAdminRowsRoute, async (c) => {
    const { table } = c.req.valid('param');
    const query = c.req.valid('query');
    const result = await listAdminRows({ table, ...query });
    return c.json({ ...result, rows: [...result.rows] }, 200);
  });

  superAdminV1.openapi(superAdminCreateRowRoute, async (c) => {
    const { table } = c.req.valid('param');
    const record = await createAdminRow({
      admin: c.get('platformAdmin'),
      table,
      data: c.req.valid('json'),
    });
    return c.json({ record }, 201);
  });

  superAdminV1.openapi(superAdminUpdateRowRoute, async (c) => {
    const { table, id } = c.req.valid('param');
    const record = await updateAdminRow({
      admin: c.get('platformAdmin'),
      table,
      id,
      data: c.req.valid('json'),
    });
    return c.json({ record }, 200);
  });

  superAdminV1.openapi(superAdminDeleteRowRoute, async (c) => {
    const { table, id } = c.req.valid('param');
    await deleteAdminRow({
      admin: c.get('platformAdmin'),
      table,
      id,
    });
    return c.json({ ok: true }, 200);
  });

  superAdminV1.openapi(superAdminResetPreviewRoute, async (c) => {
    const { table } = c.req.valid('param');
    const preview = await previewAdminTableReset({
      table,
      admin: c.get('platformAdmin'),
    });
    return c.json(preview, 200);
  });

  superAdminV1.openapi(superAdminResetRoute, async (c) => {
    const { table } = c.req.valid('param');
    const body = c.req.valid('json');
    const result = await resetAdminTable({
      admin: c.get('platformAdmin'),
      table,
      ...body,
    });
    return c.json(result, 200);
  });

  superAdminV1.openapi(superAdminAuditRoute, async (c) => {
    const query = c.req.valid('query');
    const result = await listSuperAdminAudit(query);
    return c.json({ ...result, rows: [...result.rows] }, 200);
  });

  superAdminV1.openapi(superAdminReassignDutyRoute, async (c) => {
    const { id } = c.req.valid('param');
    const { targetMemberId } = c.req.valid('json');
    const result = await reassignDutyAsSuperAdmin({
      admin: c.get('platformAdmin'),
      assignmentId: id,
      targetMemberId,
    });
    return c.json(result, 200);
  });

  superAdminV1.openapi(superAdminCancelDutyRoute, async (c) => {
    const { id } = c.req.valid('param');
    const result = await cancelDutyAsSuperAdmin({
      admin: c.get('platformAdmin'),
      assignmentId: id,
    });
    return c.json(result, 200);
  });

  app.route('/api/v1', v1);
  app.route('/api/v1', superAdminV1);

  app.doc31('/openapi.json', {
    openapi: '3.1.0',
    info: {
      title: 'Cohab API',
      version: '1.0.0',
      description:
        'Shared room, expense splitting, settlement simplification, duty rotation, and calendar API.',
    },
    servers: [
      {
        url: `http://localhost:${backendEnv.port}`,
        description: 'Local development server',
      },
    ],
  });

  app.get(
    '/docs',
    Scalar({
      url: '/openapi.json',
      theme: 'saturn',
      pageTitle: 'Cohab API Reference',
    }),
  );

  return app;
}
