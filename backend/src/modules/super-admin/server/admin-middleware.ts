import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { AppError } from '../../../shared/types/errors.js';
import type { AppVariables } from '../../auth/server/auth-middleware.js';
import { resolveSuperAdminSession } from '../services/admin-auth-service.js';

export const SUPER_ADMIN_COOKIE_NAME = 'cohab_super_admin';

export const requireSuperAdmin: MiddlewareHandler<{ Variables: AppVariables }> = async (c, next) => {
  const rawToken = getCookie(c, SUPER_ADMIN_COOKIE_NAME);
  if (!rawToken) {
    throw new AppError({
      code: 'AUTHENTICATION_ERROR',
      message: 'A Super Admin session is required.',
      httpStatus: 401,
    });
  }

  const admin = await resolveSuperAdminSession(rawToken);
  if (!admin) {
    throw new AppError({
      code: 'AUTHENTICATION_ERROR',
      message: 'Super Admin session expired or invalid.',
      httpStatus: 401,
    });
  }

  c.set('platformAdmin', admin);
  await next();
};
