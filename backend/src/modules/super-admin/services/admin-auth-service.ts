import { and, eq, gt, sql } from 'drizzle-orm';
import { requireDb } from '../../../infrastructure/database/client.js';
import {
  platformAdmins,
  platformAdminSessions,
} from '../../../infrastructure/database/schema.js';
import { AppError } from '../../../shared/types/errors.js';
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../../auth/domain/password.js';

const ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 4;

export interface SuperAdminIdentity {
  readonly id: string;
  readonly username: string;
}

export async function loginSuperAdmin(input: {
  readonly username: string;
  readonly password: string;
}): Promise<{ readonly admin: SuperAdminIdentity; readonly sessionToken: string }> {
  const db = requireDb();
  const normalizedUsername = input.username.trim().toLowerCase();
  const [admin] = await db
    .select({
      id: platformAdmins.id,
      username: platformAdmins.username,
      passwordHash: platformAdmins.passwordHash,
      isActive: platformAdmins.isActive,
    })
    .from(platformAdmins)
    .where(eq(platformAdmins.username, normalizedUsername))
    .limit(1);

  if (!admin || !(await verifyPassword(input.password, admin.passwordHash)) || !admin.isActive) {
    throw new AppError({
      code: 'AUTHENTICATION_ERROR',
      message: 'Invalid Super Admin credentials.',
      httpStatus: 401,
    });
  }

  const sessionToken = generateSessionToken();
  await db.insert(platformAdminSessions).values({
    adminId: admin.id,
    tokenHash: hashSessionToken(sessionToken),
    expiresAt: new Date(Date.now() + ADMIN_SESSION_TTL_MS),
  });

  return {
    admin: { id: admin.id, username: admin.username },
    sessionToken,
  };
}

export async function resolveSuperAdminSession(
  rawToken: string,
): Promise<SuperAdminIdentity | null> {
  const db = requireDb();
  const [match] = await db
    .select({
      id: platformAdmins.id,
      username: platformAdmins.username,
      isActive: platformAdmins.isActive,
    })
    .from(platformAdminSessions)
    .innerJoin(platformAdmins, eq(platformAdminSessions.adminId, platformAdmins.id))
    .where(
      and(
        eq(platformAdminSessions.tokenHash, hashSessionToken(rawToken)),
        gt(platformAdminSessions.expiresAt, new Date()),
        eq(platformAdmins.isActive, true),
      ),
    )
    .limit(1);

  return match ? { id: match.id, username: match.username } : null;
}

export async function revokeSuperAdminSession(rawToken: string): Promise<void> {
  const db = requireDb();
  await db
    .delete(platformAdminSessions)
    .where(eq(platformAdminSessions.tokenHash, hashSessionToken(rawToken)));
}

export async function bootstrapFirstSuperAdmin(input: {
  readonly username: string;
  readonly password: string;
}): Promise<void> {
  const db = requireDb();
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('superadmin-bootstrap'))`);
    const [existing] = await tx.select({ id: platformAdmins.id }).from(platformAdmins).limit(1);
    if (existing) {
      throw new AppError({
        code: 'CONFLICT',
        message: 'A Super Admin already exists; bootstrap only creates the first account.',
        httpStatus: 409,
      });
    }

    await tx.insert(platformAdmins).values({
      username: input.username.trim().toLowerCase(),
      passwordHash: await hashPassword(input.password),
      isActive: true,
    });
  });
}
