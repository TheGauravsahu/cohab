import { and, asc, eq } from 'drizzle-orm';
import { requireDb } from '../../../infrastructure/database/client.js';
import {
  activityLogs,
  roomMembers,
  taskAssignments,
  tasks,
} from '../../../infrastructure/database/schema.js';
import { AppError, createBusinessRuleError } from '../../../shared/types/errors.js';

export async function listRoomDuties(roomId: string) {
  const db = requireDb();

  const rows = await db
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
    .where(eq(taskAssignments.roomId, roomId))
    .orderBy(asc(taskAssignments.assignedDate));

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    assignedMemberId: row.assignedMemberId,
    assignedMemberName: row.assignedMemberName,
    assignedDate: row.assignedDate,
    difficultyPoints: row.difficultyPoints,
    status: row.status === 'COMPLETED' ? ('COMPLETED' as const) : ('PENDING' as const),
  }));
}

export async function createRoomDutyAssignment(input: {
  readonly roomId: string;
  readonly actorMemberId: string;
  readonly actorDisplayName: string;
  readonly title: string;
  readonly assignedMemberId: string;
  readonly assignedDate: string;
  readonly difficultyPoints: number;
}) {
  const db = requireDb();

  const targetMembers = await db
    .select({ id: roomMembers.id, displayName: roomMembers.displayName, isActive: roomMembers.isActive })
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.id, input.assignedMemberId)))
    .limit(1);

  const assignee = targetMembers[0];
  if (!assignee || !assignee.isActive) {
    throw createBusinessRuleError('Assigned member must be an active member of this room.');
  }

  return db.transaction(async (tx) => {
    const [task] = await tx
      .insert(tasks)
      .values({
        roomId: input.roomId,
        title: input.title.trim(),
        difficultyPoints: input.difficultyPoints,
        isActive: true,
      })
      .returning();

    if (!task) {
      throw new AppError({ code: 'INTERNAL_ERROR', message: 'Failed to create duty.', httpStatus: 500 });
    }

    const [assignment] = await tx
      .insert(taskAssignments)
      .values({
        roomId: input.roomId,
        taskId: task.id,
        assignedMemberId: assignee.id,
        assignedDate: input.assignedDate,
        difficultyPoints: input.difficultyPoints,
        status: 'PENDING',
      })
      .returning();

    if (!assignment) {
      throw new AppError({ code: 'INTERNAL_ERROR', message: 'Failed to assign duty.', httpStatus: 500 });
    }

    await tx.insert(activityLogs).values({
      roomId: input.roomId,
      actorMemberId: input.actorMemberId,
      actionType: 'DUTY_ASSIGNED',
      entityType: 'task_assignment',
      entityId: assignment.id,
      summary: `${input.actorDisplayName} assigned "${task.title}" to ${assignee.displayName} for ${input.assignedDate}`,
    });

    return {
      id: assignment.id,
      title: task.title,
      assignedMemberId: assignee.id,
      assignedMemberName: assignee.displayName,
      assignedDate: assignment.assignedDate,
      difficultyPoints: assignment.difficultyPoints,
      status: 'PENDING' as const,
    };
  });
}

export async function completeDutyAssignment(input: {
  readonly roomId: string;
  readonly assignmentId: string;
  readonly actorMemberId: string;
  readonly actorDisplayName: string;
}) {
  const db = requireDb();

  const existing = await db
    .select({
      id: taskAssignments.id,
      status: taskAssignments.status,
      title: tasks.title,
    })
    .from(taskAssignments)
    .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
    .where(and(eq(taskAssignments.roomId, input.roomId), eq(taskAssignments.id, input.assignmentId)))
    .limit(1);

  const row = existing[0];
  if (!row) {
    throw new AppError({ code: 'NOT_FOUND', message: 'Duty assignment not found.', httpStatus: 404 });
  }

  if (row.status === 'COMPLETED') {
    return { id: row.id, status: 'COMPLETED' as const };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(taskAssignments)
      .set({
        status: 'COMPLETED',
        completedAt: new Date(),
      })
      .where(and(eq(taskAssignments.roomId, input.roomId), eq(taskAssignments.id, input.assignmentId)));

    await tx.insert(activityLogs).values({
      roomId: input.roomId,
      actorMemberId: input.actorMemberId,
      actionType: 'DUTY_COMPLETED',
      entityType: 'task_assignment',
      entityId: row.id,
      summary: `${input.actorDisplayName} completed "${row.title}"`,
    });
  });

  return { id: row.id, status: 'COMPLETED' as const };
}
