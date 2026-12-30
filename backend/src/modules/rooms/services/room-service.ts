import { and, desc, eq, gte, ne } from 'drizzle-orm';
import { requireDb } from '../../../infrastructure/database/client.js';
import {
  activityLogs,
  expenses,
  memberCredentials,
  roomMembers,
  rooms,
  taskAssignments,
  tasks,
  taskSwapRequests,
} from '../../../infrastructure/database/schema.js';
import { AppError, createConflictError } from '../../../shared/types/errors.js';
import { hashPassword } from '../../auth/domain/password.js';
import { getRoomExpensesOverview } from '../../expenses/services/expense-service.js';

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function getDashboardSummary(roomId: string, selfMemberId: string) {
  const db = requireDb();
  const today = getTodayIsoDate();

  const [roomRows, overview, todayDutyRows, memberRows, pendingSwapRows] = await Promise.all([
    db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1),
    getRoomExpensesOverview(roomId),
    db
      .select({
        id: taskAssignments.id,
        title: tasks.title,
        assignedMemberId: taskAssignments.assignedMemberId,
        assignedMemberName: roomMembers.displayName,
        assignedDate: taskAssignments.assignedDate,
        difficultyPoints: taskAssignments.difficultyPoints,
        status: taskAssignments.status,
      })
      .from(taskAssignments)
      .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
      .innerJoin(roomMembers, eq(taskAssignments.assignedMemberId, roomMembers.id))
      .where(
        and(
          eq(taskAssignments.roomId, roomId),
          eq(taskAssignments.assignedDate, today),
          ne(taskAssignments.status, 'CANCELLED'),
        ),
      ),
    db
      .select({ id: roomMembers.id })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.isActive, true))),
    db
      .select({ id: taskSwapRequests.id })
      .from(taskSwapRequests)
      .where(and(eq(taskSwapRequests.roomId, roomId), eq(taskSwapRequests.status, 'PENDING'))),
  ]);

  const room = roomRows[0];
  if (!room) {
    throw new AppError({ code: 'NOT_FOUND', message: 'Room not found.', httpStatus: 404 });
  }

  const currentMonth = today.slice(0, 7);
  const monthlyExpensesPaise = overview.expenses
    .filter((e) => e.occurredAt.startsWith(currentMonth))
    .reduce((sum, e) => sum + e.amountPaise, 0);

  const selfBalance = overview.balances.find((b) => b.memberId === selfMemberId) ?? {
    memberId: selfMemberId,
    displayName: 'You',
    paidPaise: 0,
    sharePaise: 0,
    netBalancePaise: 0,
  };

  return {
    room: {
      id: room.id,
      name: room.name,
      stateCode: room.stateCode,
      memberCount: memberRows.length,
      monthlyExpensesPaise,
      pendingDutiesCount: todayDutyRows.filter((d) => d.status === 'PENDING').length,
      pendingRequestsCount: pendingSwapRows.length,
    },
    selfBalance,
    todayDuties: todayDutyRows.map((d) => ({
      id: d.id,
      title: d.title,
      assignedMemberId: d.assignedMemberId,
      assignedMemberName: d.assignedMemberName,
      assignedDate: d.assignedDate,
      difficultyPoints: d.difficultyPoints,
      status: d.status === 'COMPLETED' ? ('COMPLETED' as const) : ('PENDING' as const),
    })),
  };
}

export async function getRoomOverview(roomId: string) {
  const db = requireDb();
  const today = getTodayIsoDate();
  const currentMonth = today.slice(0, 7);

  const [roomRows, memberRows, monthlyExpenseRows, pendingDutyRows, pendingSwapRows, logRows] =
    await Promise.all([
      db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1),
      db
        .select({
          id: roomMembers.id,
          displayName: roomMembers.displayName,
          username: memberCredentials.username,
          role: roomMembers.role,
          isActive: roomMembers.isActive,
        })
        .from(roomMembers)
        .innerJoin(memberCredentials, eq(roomMembers.id, memberCredentials.roomMemberId))
        .where(eq(roomMembers.roomId, roomId)),
      db
        .select({ amountPaise: expenses.amountPaise })
        .from(expenses)
        .where(and(eq(expenses.roomId, roomId), eq(expenses.billingMonth, currentMonth))),
      db
        .select({ id: taskAssignments.id })
        .from(taskAssignments)
        .where(
          and(
            eq(taskAssignments.roomId, roomId),
            eq(taskAssignments.status, 'PENDING'),
            gte(taskAssignments.assignedDate, today),
          ),
        ),
      db
        .select({ id: taskSwapRequests.id })
        .from(taskSwapRequests)
        .where(and(eq(taskSwapRequests.roomId, roomId), eq(taskSwapRequests.status, 'PENDING'))),
      db
        .select({
          id: activityLogs.id,
          summary: activityLogs.summary,
          createdAt: activityLogs.createdAt,
        })
        .from(activityLogs)
        .where(eq(activityLogs.roomId, roomId))
        .orderBy(desc(activityLogs.createdAt))
        .limit(25),
    ]);

  const room = roomRows[0];
  if (!room) {
    throw new AppError({ code: 'NOT_FOUND', message: 'Room not found.', httpStatus: 404 });
  }

  return {
    room: {
      id: room.id,
      name: room.name,
      stateCode: room.stateCode,
      memberCount: memberRows.filter((m) => m.isActive).length,
      monthlyExpensesPaise: monthlyExpenseRows.reduce((acc, row) => acc + row.amountPaise, 0),
      pendingDutiesCount: pendingDutyRows.length,
      pendingRequestsCount: pendingSwapRows.length,
    },
    members: memberRows,
    activity: logRows.map((row) => ({
      id: row.id,
      timestampLabel: row.createdAt.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      summary: row.summary,
    })),
  };
}

export async function addRoomMember(input: {
  readonly roomId: string;
  readonly actorMemberId: string;
  readonly actorDisplayName: string;
  readonly displayName: string;
  readonly username: string;
  readonly password: string;
}) {
  const db = requireDb();
  const normalizedUsername = input.username.trim().toLowerCase();

  const existing = await db
    .select({ id: memberCredentials.id })
    .from(memberCredentials)
    .where(eq(memberCredentials.username, normalizedUsername))
    .limit(1);

  if (existing.length > 0) {
    throw createConflictError('That username is already in use.');
  }

  const passwordHash = await hashPassword(input.password);

  return db.transaction(async (tx) => {
    const [member] = await tx
      .insert(roomMembers)
      .values({
        roomId: input.roomId,
        displayName: input.displayName.trim(),
        role: 'MEMBER',
        isActive: true,
      })
      .returning();

    if (!member) {
      throw new AppError({
        code: 'INTERNAL_ERROR',
        message: 'Unable to create member.',
        httpStatus: 500,
      });
    }

    await tx.insert(memberCredentials).values({
      roomId: input.roomId,
      roomMemberId: member.id,
      username: normalizedUsername,
      passwordHash,
    });

    await tx.insert(activityLogs).values({
      roomId: input.roomId,
      actorMemberId: input.actorMemberId,
      actionType: 'MEMBER_ADDED',
      entityType: 'room_member',
      entityId: member.id,
      summary: `${input.actorDisplayName} added ${member.displayName} (@${normalizedUsername}) to the room`,
    });

    return {
      id: member.id,
      displayName: member.displayName,
      username: normalizedUsername,
      role: member.role,
      isActive: member.isActive,
    };
  });
}
