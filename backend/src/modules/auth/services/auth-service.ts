import { and, eq, gt } from 'drizzle-orm';
import { requireDb } from '../../../infrastructure/database/client.js';
import {
  activityLogs,
  expenseCategories,
  memberCredentials,
  roomMembers,
  rooms,
  roomSettings,
  sessions,
} from '../../../infrastructure/database/schema.js';
import type { RoomRole } from '../../../shared/constants/roles.js';
import { AppError, createConflictError } from '../../../shared/types/errors.js';
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../domain/password.js';

const DEFAULT_CATEGORIES = [
  'Milk and groceries',
  'Rent',
  'Electricity',
  'Wi-Fi',
  'Gas',
  'Water',
  'Food',
  'Cleaning supplies',
  'Entertainment',
  'Transportation',
] as const;

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

export interface AuthenticatedSessionUser {
  readonly memberId: string;
  readonly displayName: string;
  readonly username: string;
  readonly role: RoomRole;
  readonly roomId: string;
  readonly roomName: string;
}

export interface RegisterHeadInput {
  readonly roomName: string;
  readonly stateCode: string;
  readonly displayName: string;
  readonly username: string;
  readonly password: string;
}

export async function registerRoomHead(input: RegisterHeadInput): Promise<{
  readonly user: AuthenticatedSessionUser;
  readonly sessionToken: string;
}> {
  const db = requireDb();
  const normalizedUsername = input.username.trim().toLowerCase();

  const existing = await db
    .select({ id: memberCredentials.id })
    .from(memberCredentials)
    .where(eq(memberCredentials.username, normalizedUsername))
    .limit(1);

  if (existing.length > 0) {
    throw createConflictError('That username is already taken. Choose a different username.');
  }

  const passwordHash = await hashPassword(input.password);
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  const created = await db.transaction(async (tx) => {
    const [room] = await tx
      .insert(rooms)
      .values({
        name: input.roomName.trim(),
        countryCode: 'IN',
        stateCode: input.stateCode.trim().toUpperCase(),
      })
      .returning();

    if (!room) {
      throw new AppError({
        code: 'INTERNAL_ERROR',
        message: 'Failed to create room.',
        httpStatus: 500,
      });
    }

    await tx.insert(roomSettings).values({ roomId: room.id });

    await tx.insert(expenseCategories).values(
      DEFAULT_CATEGORIES.map((name) => ({
        roomId: room.id,
        name,
        isSystem: true,
      })),
    );

    const [headMember] = await tx
      .insert(roomMembers)
      .values({
        roomId: room.id,
        displayName: input.displayName.trim(),
        role: 'ROOM_HEAD',
        isActive: true,
      })
      .returning();

    if (!headMember) {
      throw new AppError({
        code: 'INTERNAL_ERROR',
        message: 'Failed to create Room Head member.',
        httpStatus: 500,
      });
    }

    await tx.insert(memberCredentials).values({
      roomId: room.id,
      roomMemberId: headMember.id,
      username: normalizedUsername,
      passwordHash,
    });

    await tx.insert(sessions).values({
      roomId: room.id,
      roomMemberId: headMember.id,
      tokenHash,
      expiresAt,
    });

    await tx.insert(activityLogs).values({
      roomId: room.id,
      actorMemberId: headMember.id,
      actionType: 'ROOM_CREATED',
      entityType: 'room',
      entityId: room.id,
      summary: `${headMember.displayName} created ${room.name}`,
    });

    return {
      user: {
        memberId: headMember.id,
        displayName: headMember.displayName,
        username: normalizedUsername,
        role: headMember.role,
        roomId: room.id,
        roomName: room.name,
      } satisfies AuthenticatedSessionUser,
    };
  });

  return {
    user: created.user,
    sessionToken: rawToken,
  };
}

export async function loginMember(input: {
  readonly username: string;
  readonly password: string;
}): Promise<{
  readonly user: AuthenticatedSessionUser;
  readonly sessionToken: string;
}> {
  const db = requireDb();
  const normalizedUsername = input.username.trim().toLowerCase();

  const rows = await db
    .select({
      credentialId: memberCredentials.id,
      passwordHash: memberCredentials.passwordHash,
      username: memberCredentials.username,
      memberId: roomMembers.id,
      displayName: roomMembers.displayName,
      role: roomMembers.role,
      isActive: roomMembers.isActive,
      roomId: rooms.id,
      roomName: rooms.name,
    })
    .from(memberCredentials)
    .innerJoin(roomMembers, eq(memberCredentials.roomMemberId, roomMembers.id))
    .innerJoin(rooms, eq(roomMembers.roomId, rooms.id))
    .where(eq(memberCredentials.username, normalizedUsername))
    .limit(1);

  const account = rows[0];
  if (!account) {
    throw new AppError({
      code: 'AUTHENTICATION_ERROR',
      message: 'Invalid username or password.',
      httpStatus: 401,
    });
  }

  const isPasswordValid = await verifyPassword(input.password, account.passwordHash);
  if (!isPasswordValid) {
    throw new AppError({
      code: 'AUTHENTICATION_ERROR',
      message: 'Invalid username or password.',
      httpStatus: 401,
    });
  }

  if (!account.isActive) {
    throw new AppError({
      code: 'AUTHORIZATION_ERROR',
      message: 'Your room membership has been deactivated.',
      httpStatus: 403,
    });
  }

  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    roomId: account.roomId,
    roomMemberId: account.memberId,
    tokenHash,
    expiresAt,
  });

  return {
    user: {
      memberId: account.memberId,
      displayName: account.displayName,
      username: account.username,
      role: account.role,
      roomId: account.roomId,
      roomName: account.roomName,
    },
    sessionToken: rawToken,
  };
}

export async function resolveSessionUser(
  rawToken: string,
): Promise<AuthenticatedSessionUser | null> {
  const db = requireDb();
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();

  const rows = await db
    .select({
      memberId: roomMembers.id,
      displayName: roomMembers.displayName,
      username: memberCredentials.username,
      role: roomMembers.role,
      isActive: roomMembers.isActive,
      roomId: rooms.id,
      roomName: rooms.name,
    })
    .from(sessions)
    .innerJoin(roomMembers, eq(sessions.roomMemberId, roomMembers.id))
    .innerJoin(memberCredentials, eq(roomMembers.id, memberCredentials.roomMemberId))
    .innerJoin(rooms, eq(sessions.roomId, rooms.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .limit(1);

  const match = rows[0];
  if (!match || !match.isActive) {
    return null;
  }

  return {
    memberId: match.memberId,
    displayName: match.displayName,
    username: match.username,
    role: match.role,
    roomId: match.roomId,
    roomName: match.roomName,
  };
}

export async function revokeSession(rawToken: string): Promise<void> {
  const db = requireDb();
  const tokenHash = hashSessionToken(rawToken);
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}

export async function changeMemberPassword(input: {
  readonly roomId: string;
  readonly memberId: string;
  readonly actorDisplayName: string;
  readonly currentPassword: string;
  readonly newPassword: string;
}): Promise<{ ok: true }> {
  const db = requireDb();

  const rows = await db
    .select({
      credentialId: memberCredentials.id,
      passwordHash: memberCredentials.passwordHash,
    })
    .from(memberCredentials)
    .where(
      and(
        eq(memberCredentials.roomId, input.roomId),
        eq(memberCredentials.roomMemberId, input.memberId),
      ),
    )
    .limit(1);

  const credential = rows[0];
  if (!credential) {
    throw new AppError({
      code: 'NOT_FOUND',
      message: 'Account credentials not found.',
      httpStatus: 404,
    });
  }

  const isCurrentValid = await verifyPassword(input.currentPassword, credential.passwordHash);
  if (!isCurrentValid) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Your current password is incorrect.',
      httpStatus: 400,
    });
  }

  if (input.currentPassword === input.newPassword) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Choose a new password that differs from your current password.',
      httpStatus: 400,
    });
  }

  const nextHash = await hashPassword(input.newPassword);

  await db.transaction(async (tx) => {
    await tx
      .update(memberCredentials)
      .set({
        passwordHash: nextHash,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(memberCredentials.roomId, input.roomId),
          eq(memberCredentials.roomMemberId, input.memberId),
        ),
      );

    await tx.insert(activityLogs).values({
      roomId: input.roomId,
      actorMemberId: input.memberId,
      actionType: 'PASSWORD_CHANGED',
      entityType: 'member_credential',
      entityId: credential.credentialId,
      summary: `${input.actorDisplayName} updated their password`,
    });
  });

  return { ok: true };
}
