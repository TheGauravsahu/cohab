import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { cors } from 'hono/cors';
import { z } from 'zod';
import { backendEnv } from '../config/env.js';
import { checkDatabaseHealth } from '../infrastructure/database/client.js';
import {
  type AppVariables,
  requireAuth,
  requireRoomHead,
  SESSION_COOKIE_NAME,
} from '../modules/auth/server/auth-middleware.js';
import {
  loginMember,
  registerRoomHead,
  revokeSession,
} from '../modules/auth/services/auth-service.js';
import {
  createRoomCalendarEvent,
  getRoomCalendarFeed,
} from '../modules/calendar/services/calendar-service.js';
import {
  completeDutyAssignment,
  createRoomDutyAssignment,
  listRoomDuties,
} from '../modules/duties/services/duty-service.js';
import {
  createRoomExpense,
  getRoomExpensesOverview,
} from '../modules/expenses/services/expense-service.js';
import {
  addRoomMember,
  getDashboardSummary,
  getRoomOverview,
} from '../modules/rooms/services/room-service.js';
import { recordSettlement } from '../modules/settlements/services/settlement-service.js';
import { AppError } from '../shared/types/errors.js';

const RegisterHeadBodySchema = z.object({
  roomName: z.string().trim().min(2).max(80),
  stateCode: z.string().trim().min(2).max(8),
  displayName: z.string().trim().min(2).max(60),
  username: z.string().trim().min(2).max(40),
  password: z.string().min(8).max(128),
});

const LoginBodySchema = z.object({
  username: z.string().trim().min(2).max(40),
  password: z.string().min(6).max(128),
});

const AddMemberBodySchema = z.object({
  displayName: z.string().trim().min(2).max(60),
  username: z.string().trim().min(2).max(40),
  password: z.string().min(6).max(128),
});

const CreateExpenseBodySchema = z.object({
  title: z.string().trim().min(2).max(120),
  amountPaise: z.number().int().positive(),
  categoryName: z.string().trim().min(1).max(60),
  paidByMemberId: z.string().uuid(),
  participantIds: z.array(z.string().uuid()).min(1),
  participantSplits: z
    .array(
      z.object({
        memberId: z.string().uuid(),
        value: z.number().nonnegative().optional(),
      }),
    )
    .optional(),
  splitMethod: z.enum(['EQUAL', 'UNEQUAL', 'PERCENTAGE', 'EXACT']).default('EQUAL'),
  occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().max(500).optional(),
  idempotencyKey: z.string().min(8).max(120),
});

const CreateDutyBodySchema = z.object({
  title: z.string().trim().min(2).max(80),
  assignedMemberId: z.string().uuid(),
  assignedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  difficultyPoints: z.number().int().min(1).max(10).default(1),
});

const CreateCalendarEventBodySchema = z.object({
  title: z.string().trim().min(2).max(100),
  eventType: z.enum(['BILL_DEADLINE', 'ROOM_EVENT']),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  subtitle: z.string().max(200).optional(),
});

const RecordSettlementBodySchema = z.object({
  fromMemberId: z.string().uuid(),
  toMemberId: z.string().uuid(),
  amountPaise: z.number().int().positive(),
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/),
  idempotencyKey: z.string().min(8).max(120),
});

function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: result.error.issues[0]?.message ?? 'Invalid request payload.',
      httpStatus: 400,
    });
  }
  return result.data;
}

function getSessionCookieOptions() {
  return {
    httpOnly: true,
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
    sameSite: backendEnv.isProduction ? ('None' as const) : ('Lax' as const),
    secure: backendEnv.isProduction,
  };
}

export function createApiApp() {
  const app = new Hono<{ Variables: AppVariables }>();

  app.use(
    '*',
    cors({
      origin: backendEnv.frontendOrigin,
      credentials: true,
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type'],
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

  app.get('/health', async (c) => {
    const database = await checkDatabaseHealth();
    return c.json({
      status: 'ok',
      service: 'cohab-backend',
      database,
      timestamp: new Date().toISOString(),
    });
  });

  const v1 = new Hono<{ Variables: AppVariables }>();

  v1.post('/auth/register-head', async (c) => {
    const body = parseOrThrow(RegisterHeadBodySchema, await c.req.json());
    const result = await registerRoomHead(body);
    setCookie(c, SESSION_COOKIE_NAME, result.sessionToken, getSessionCookieOptions());
    return c.json({ user: result.user }, 201);
  });

  v1.post('/auth/login', async (c) => {
    const body = parseOrThrow(LoginBodySchema, await c.req.json());
    const result = await loginMember(body);
    setCookie(c, SESSION_COOKIE_NAME, result.sessionToken, getSessionCookieOptions());
    return c.json({ user: result.user });
  });

  v1.post('/auth/logout', async (c) => {
    const rawToken = getCookie(c, SESSION_COOKIE_NAME);
    if (rawToken) {
      await revokeSession(rawToken);
    }
    deleteCookie(c, SESSION_COOKIE_NAME, { path: '/' });
    return c.json({ ok: true });
  });

  v1.use('/auth/me', requireAuth);
  v1.get('/auth/me', (c) => {
    return c.json({ user: c.get('authUser') });
  });

  v1.use('/rooms/current/*', requireAuth);

  v1.get('/rooms/current/dashboard', async (c) => {
    const user = c.get('authUser');
    const summary = await getDashboardSummary(user.roomId, user.memberId);
    return c.json(summary);
  });

  v1.get('/rooms/current/overview', async (c) => {
    const user = c.get('authUser');
    const overview = await getRoomOverview(user.roomId);
    return c.json(overview);
  });

  v1.post('/rooms/current/members', requireRoomHead, async (c) => {
    const user = c.get('authUser');
    const body = parseOrThrow(AddMemberBodySchema, await c.req.json());
    const member = await addRoomMember({
      roomId: user.roomId,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
      ...body,
    });
    return c.json({ member }, 201);
  });

  v1.get('/rooms/current/expenses', async (c) => {
    const user = c.get('authUser');
    const overview = await getRoomExpensesOverview(user.roomId);
    return c.json(overview);
  });

  v1.post('/rooms/current/expenses', async (c) => {
    const user = c.get('authUser');
    const body = parseOrThrow(CreateExpenseBodySchema, await c.req.json());
    const result = await createRoomExpense({
      roomId: user.roomId,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
      ...body,
    });
    return c.json(result, result.deduplicated ? 200 : 201);
  });

  v1.post('/rooms/current/settlements', async (c) => {
    const user = c.get('authUser');
    const body = parseOrThrow(RecordSettlementBodySchema, await c.req.json());
    const result = await recordSettlement({
      roomId: user.roomId,
      actorMemberId: user.memberId,
      ...body,
    });
    return c.json(result, result.deduplicated ? 200 : 201);
  });

  v1.get('/rooms/current/duties', async (c) => {
    const user = c.get('authUser');
    const duties = await listRoomDuties(user.roomId);
    return c.json(duties);
  });

  v1.post('/rooms/current/duties/assignments', requireRoomHead, async (c) => {
    const user = c.get('authUser');
    const body = parseOrThrow(CreateDutyBodySchema, await c.req.json());
    const assignment = await createRoomDutyAssignment({
      roomId: user.roomId,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
      ...body,
    });
    return c.json({ assignment }, 201);
  });

  v1.post('/rooms/current/duties/assignments/:id/complete', async (c) => {
    const user = c.get('authUser');
    const assignmentId = c.req.param('id');
    const result = await completeDutyAssignment({
      roomId: user.roomId,
      assignmentId,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
    });
    return c.json(result);
  });

  v1.get('/rooms/current/calendar', async (c) => {
    const user = c.get('authUser');
    const events = await getRoomCalendarFeed(user.roomId);
    return c.json(events);
  });

  v1.post('/rooms/current/calendar/events', async (c) => {
    const user = c.get('authUser');
    const body = parseOrThrow(CreateCalendarEventBodySchema, await c.req.json());
    const eventItem = await createRoomCalendarEvent({
      roomId: user.roomId,
      actorMemberId: user.memberId,
      actorDisplayName: user.displayName,
      ...body,
    });
    return c.json({ event: eventItem }, 201);
  });

  app.route('/api/v1', v1);

  return app;
}
