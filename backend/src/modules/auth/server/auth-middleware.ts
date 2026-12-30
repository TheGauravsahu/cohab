import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { isRoomHead } from '../../../shared/constants/roles.js';
import { AppError, createAuthorizationError } from '../../../shared/types/errors.js';
import {
  type AuthenticatedSessionUser,
  resolveSessionUser,
} from '../services/auth-service.js';
import type { SuperAdminIdentity } from '../../super-admin/services/admin-auth-service.js';

export const SESSION_COOKIE_NAME = 'cohab_session';

export interface AppVariables {
  authUser: AuthenticatedSessionUser;
  platformAdmin: SuperAdminIdentity;
}

export const requireAuth: MiddlewareHandler<{ Variables: AppVariables }> = async (c, next) => {
  const rawToken = getCookie(c, SESSION_COOKIE_NAME);
  if (!rawToken) {
    throw new AppError({
      code: 'AUTHENTICATION_ERROR',
      message: 'Please sign in to access your room.',
      httpStatus: 401,
    });
  }

  const user = await resolveSessionUser(rawToken);
  if (!user) {
    throw new AppError({
      code: 'AUTHENTICATION_ERROR',
      message: 'Session expired or invalid. Please sign in again.',
      httpStatus: 401,
    });
  }

  c.set('authUser', user);
  await next();
};

export const requireRoomHead: MiddlewareHandler<{ Variables: AppVariables }> = async (c, next) => {
  const user = c.get('authUser');
  if (!user || !isRoomHead(user.role)) {
    throw createAuthorizationError('Only the Room Head can perform this action.');
  }
  await next();
};
