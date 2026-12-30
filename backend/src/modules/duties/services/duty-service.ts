import { and, asc, desc, eq, gte, lte, ne, sql } from 'drizzle-orm';
import { requireDb } from '../../../infrastructure/database/client.js';
import {
  activityLogs,
  dutySwaps,
  memberAvailability,
  roomMembers,
  taskAssignments,
  tasks,
} from '../../../infrastructure/database/schema.js';
import type { RoomRole } from '../../../shared/constants/roles.js';
import {
  AppError,
  createAuthorizationError,
  createBusinessRuleError,
  createConflictError,
} from '../../../shared/types/errors.js';
import { mergeDutyTemplates } from '../domain/duty-templates.js';
import {
  buildMonthlySchedule,
  redistributeAssignments,
} from '../domain/rotation-engine.js';
import { normalizeDutyTitle, resolveSwapDueAction } from '../domain/swap-engine.js';

export async function listRoomDuties(roomId: string) {
  const db = requireDb();

  const [rows, members] = await Promise.all([
    db
      .select({
        id: taskAssignments.id,
        title: tasks.title,
        assignedMemberId: taskAssignments.assignedMemberId,
        assignedMemberName: roomMembers.displayName,
        assignedDate: taskAssignments.assignedDate,
        difficultyPoints: taskAssignments.difficultyPoints,
        status: taskAssignments.status,
        swappedFromMemberId: taskAssignments.swappedFromMemberId,
      })
      .from(taskAssignments)
      .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
      .innerJoin(roomMembers, eq(taskAssignments.assignedMemberId, roomMembers.id))
      .where(
        and(
          eq(taskAssignments.roomId, roomId),
          ne(taskAssignments.status, 'CANCELLED'),
        ),
      )
      .orderBy(asc(taskAssignments.assignedDate)),
    db
      .select({ id: roomMembers.id, displayName: roomMembers.displayName })
      .from(roomMembers)
      .where(eq(roomMembers.roomId, roomId)),
  ]);

  const memberNameById = new Map(members.map((m) => [m.id, m.displayName]));

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    assignedMemberId: row.assignedMemberId,
    assignedMemberName: row.assignedMemberName,
    assignedDate: row.assignedDate,
    difficultyPoints: row.difficultyPoints,
    status: row.status === 'COMPLETED' ? ('COMPLETED' as const) : ('PENDING' as const),
    ...(row.swappedFromMemberId
      ? {
          swappedFromMemberId: row.swappedFromMemberId,
          swappedFromMemberName: memberNameById.get(row.swappedFromMemberId) ?? 'Roommate',
        }
      : {}),
  }));
}

export async function listRoomDutyTemplates(roomId: string) {
  const db = requireDb();
  const roomTasks = await db
    .select({
      title: tasks.title,
      difficultyPoints: tasks.difficultyPoints,
    })
    .from(tasks)
    .where(and(eq(tasks.roomId, roomId), eq(tasks.isActive, true)));

  return mergeDutyTemplates(roomTasks);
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
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${input.roomId}), hashtext('duty-schedule'))`,
    );
    const unavailableRows = await tx
      .select({ id: memberAvailability.id })
      .from(memberAvailability)
      .where(
        and(
          eq(memberAvailability.roomId, input.roomId),
          eq(memberAvailability.roomMemberId, assignee.id),
          lte(memberAvailability.startDate, input.assignedDate),
          gte(memberAvailability.endDate, input.assignedDate),
        ),
      )
      .limit(1);
    if (unavailableRows.length > 0) {
      throw createBusinessRuleError('This roommate is exempt from duties on the selected date.');
    }

    const roomTasks = await tx
      .select({
        id: tasks.id,
        title: tasks.title,
        difficultyPoints: tasks.difficultyPoints,
      })
      .from(tasks)
      .where(and(eq(tasks.roomId, input.roomId), eq(tasks.isActive, true)));
    let task = roomTasks.find(
      (roomTask) => normalizeDutyTitle(roomTask.title) === normalizeDutyTitle(input.title),
    );

    if (!task) {
      const [createdTask] = await tx
        .insert(tasks)
        .values({
          roomId: input.roomId,
          title: input.title.trim(),
          difficultyPoints: input.difficultyPoints,
          isActive: true,
        })
        .returning({
          id: tasks.id,
          title: tasks.title,
          difficultyPoints: tasks.difficultyPoints,
        });
      task = createdTask;
    }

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

export async function autoAssignRoomDuties(input: {
  readonly roomId: string;
  readonly actorMemberId: string;
  readonly actorDisplayName: string;
  readonly templateKey: string;
  readonly month: string;
}) {
  const db = requireDb();
  const todayIsoDate = new Date().toISOString().slice(0, 10);
  const monthNumber = Number(input.month.slice(5, 7));
  if (!/^\d{4}-\d{2}$/.test(input.month) || monthNumber < 1 || monthNumber > 12) {
    throw createBusinessRuleError('Choose a valid month.');
  }
  if (input.month < todayIsoDate.slice(0, 7)) {
    throw createBusinessRuleError('Cannot auto-assign duties for a past month.');
  }

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${input.roomId}), hashtext('duty-schedule'))`,
    );

    const roomTasks = await tx
      .select({
        id: tasks.id,
        title: tasks.title,
        difficultyPoints: tasks.difficultyPoints,
      })
      .from(tasks)
      .where(and(eq(tasks.roomId, input.roomId), eq(tasks.isActive, true)));
    const templates = mergeDutyTemplates(roomTasks);
    const template = templates.find((item) => item.key === input.templateKey);
    if (!template) {
      throw createBusinessRuleError('Choose an available duty task.');
    }

    let task = roomTasks.find(
      (roomTask) => normalizeDutyTitle(roomTask.title) === normalizeDutyTitle(template.title),
    );
    if (!task) {
      const [createdTask] = await tx
        .insert(tasks)
        .values({
          roomId: input.roomId,
          title: template.title,
          difficultyPoints: template.defaultDifficultyPoints,
          isActive: true,
        })
        .returning({
          id: tasks.id,
          title: tasks.title,
          difficultyPoints: tasks.difficultyPoints,
        });
      task = createdTask;
    }
    if (!task) {
      throw new AppError({ code: 'INTERNAL_ERROR', message: 'Failed to resolve duty task.', httpStatus: 500 });
    }

    const activeMembers = await tx
      .select({ id: roomMembers.id, displayName: roomMembers.displayName })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.isActive, true)))
      .orderBy(asc(roomMembers.displayName), asc(roomMembers.id));
    if (activeMembers.length === 0) {
      throw createBusinessRuleError('At least one active roommate is required.');
    }

    const monthStartDate = `${input.month}-01`;
    const [yearText, monthText] = input.month.split('-');
    const monthEndDay = new Date(Date.UTC(Number(yearText), Number(monthText), 0))
      .getUTCDate();
    const monthEndDate = `${input.month}-${String(monthEndDay).padStart(2, '0')}`;
    const unavailableRows = await tx
      .select({
        memberId: memberAvailability.roomMemberId,
        startDate: memberAvailability.startDate,
        endDate: memberAvailability.endDate,
      })
      .from(memberAvailability)
      .where(
        and(
          eq(memberAvailability.roomId, input.roomId),
          lte(memberAvailability.startDate, monthEndDate),
          gte(memberAvailability.endDate, monthStartDate),
        ),
      );

    const existingAssignments = await tx
      .select({ assignedDate: taskAssignments.assignedDate })
      .from(taskAssignments)
      .where(
        and(
          eq(taskAssignments.roomId, input.roomId),
          eq(taskAssignments.taskId, task.id),
          ne(taskAssignments.status, 'CANCELLED'),
        ),
      );
    const plannedAssignments = buildMonthlySchedule({
      month: input.month,
      todayIsoDate,
      members: activeMembers,
      existingDatesForTask: existingAssignments.map((assignment) => assignment.assignedDate),
      unavailableRanges: unavailableRows,
    });

    if (plannedAssignments.length === 0) {
      return { assignments: [] };
    }

    const createdAssignments = await tx
      .insert(taskAssignments)
      .values(
        plannedAssignments.map((assignment) => ({
          roomId: input.roomId,
          taskId: task.id,
          assignedMemberId: assignment.assignedMemberId,
          assignedDate: assignment.assignedDate,
          difficultyPoints: template.defaultDifficultyPoints,
          status: 'PENDING' as const,
        })),
      )
      .returning();

    await tx.insert(activityLogs).values({
      roomId: input.roomId,
      actorMemberId: input.actorMemberId,
      actionType: 'DUTIES_AUTO_ASSIGNED',
      entityType: 'task',
      entityId: task.id,
      summary: `${input.actorDisplayName} auto-assigned "${template.title}" for ${input.month} across ${activeMembers.length} roommates (${createdAssignments.length} duties)`,
    });

    const memberNameById = new Map(activeMembers.map((member) => [member.id, member.displayName]));
    return {
      assignments: createdAssignments.map((assignment) => ({
        id: assignment.id,
        title: template.title,
        assignedMemberId: assignment.assignedMemberId,
        assignedMemberName: memberNameById.get(assignment.assignedMemberId) ?? 'Roommate',
        assignedDate: assignment.assignedDate,
        difficultyPoints: assignment.difficultyPoints,
        status: 'PENDING' as const,
      })),
    };
  });
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export async function reassignDutyAssignment(input: {
  readonly roomId: string;
  readonly assignmentId: string;
  readonly targetMemberId: string;
  readonly actorMemberId: string;
  readonly actorDisplayName: string;
}) {
  const db = requireDb();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${input.roomId}), hashtext('duty-schedule'))`,
    );
    const [existing] = await tx
      .select({
        id: taskAssignments.id,
        assignedMemberId: taskAssignments.assignedMemberId,
        assignedDate: taskAssignments.assignedDate,
        difficultyPoints: taskAssignments.difficultyPoints,
        status: taskAssignments.status,
        version: taskAssignments.version,
        title: tasks.title,
        assignedMemberName: roomMembers.displayName,
      })
      .from(taskAssignments)
      .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
      .innerJoin(roomMembers, eq(taskAssignments.assignedMemberId, roomMembers.id))
      .where(
        and(
          eq(taskAssignments.roomId, input.roomId),
          eq(taskAssignments.id, input.assignmentId),
        ),
      )
      .limit(1);
    if (!existing) {
      throw new AppError({ code: 'NOT_FOUND', message: 'Duty assignment not found.', httpStatus: 404 });
    }
    if (existing.status !== 'PENDING') {
      throw createBusinessRuleError('Only pending duties can be reassigned.');
    }
    if (existing.assignedMemberId === input.targetMemberId) {
      throw createBusinessRuleError('Choose a different roommate for this duty.');
    }

    const [target] = await tx
      .select({
        id: roomMembers.id,
        displayName: roomMembers.displayName,
        isActive: roomMembers.isActive,
      })
      .from(roomMembers)
      .where(
        and(
          eq(roomMembers.roomId, input.roomId),
          eq(roomMembers.id, input.targetMemberId),
        ),
      )
      .limit(1);
    if (!target || !target.isActive) {
      throw createBusinessRuleError('The new assignee must be an active roommate.');
    }

    const unavailable = await tx
      .select({ id: memberAvailability.id })
      .from(memberAvailability)
      .where(
        and(
          eq(memberAvailability.roomId, input.roomId),
          eq(memberAvailability.roomMemberId, target.id),
          lte(memberAvailability.startDate, existing.assignedDate),
          gte(memberAvailability.endDate, existing.assignedDate),
        ),
      )
      .limit(1);
    if (unavailable.length > 0) {
      throw createBusinessRuleError('This roommate is exempt from duties on the selected date.');
    }

    const updated = await tx
      .update(taskAssignments)
      .set({
        assignedMemberId: target.id,
        version: existing.version + 1,
      })
      .where(
        and(
          eq(taskAssignments.roomId, input.roomId),
          eq(taskAssignments.id, existing.id),
          eq(taskAssignments.status, 'PENDING'),
          eq(taskAssignments.version, existing.version),
        ),
      )
      .returning({ id: taskAssignments.id });
    if (updated.length === 0) {
      throw createConflictError('This duty was just updated. Refresh and try again.');
    }

    await tx.insert(activityLogs).values({
      roomId: input.roomId,
      actorMemberId: input.actorMemberId,
      actionType: 'DUTY_REASSIGNED',
      entityType: 'task_assignment',
      entityId: existing.id,
      summary: `${input.actorDisplayName} reassigned "${existing.title}" from ${existing.assignedMemberName} to ${target.displayName} for ${existing.assignedDate}`,
    });

    return {
      assignment: {
        id: existing.id,
        title: existing.title,
        assignedMemberId: target.id,
        assignedMemberName: target.displayName,
        assignedDate: existing.assignedDate,
        difficultyPoints: existing.difficultyPoints,
        status: 'PENDING' as const,
      },
    };
  });
}

export async function removeDutyAssignment(input: {
  readonly roomId: string;
  readonly assignmentId: string;
  readonly actorMemberId: string;
  readonly actorDisplayName: string;
}) {
  const db = requireDb();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${input.roomId}), hashtext('duty-schedule'))`,
    );
    const [assignment] = await tx
      .select({
        id: taskAssignments.id,
        assignedMemberId: taskAssignments.assignedMemberId,
        status: taskAssignments.status,
        version: taskAssignments.version,
        title: tasks.title,
        assignedMemberName: roomMembers.displayName,
        assignedDate: taskAssignments.assignedDate,
      })
      .from(taskAssignments)
      .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
      .innerJoin(roomMembers, eq(taskAssignments.assignedMemberId, roomMembers.id))
      .where(
        and(
          eq(taskAssignments.roomId, input.roomId),
          eq(taskAssignments.id, input.assignmentId),
        ),
      )
      .limit(1);
    if (!assignment || assignment.status === 'CANCELLED') {
      throw new AppError({ code: 'NOT_FOUND', message: 'Duty assignment not found.', httpStatus: 404 });
    }
    if (assignment.status !== 'PENDING') {
      throw createBusinessRuleError('Only pending duties can be removed.');
    }

    const updated = await tx
      .update(taskAssignments)
      .set({
        status: 'CANCELLED',
        version: assignment.version + 1,
      })
      .where(
        and(
          eq(taskAssignments.roomId, input.roomId),
          eq(taskAssignments.id, assignment.id),
          eq(taskAssignments.status, 'PENDING'),
          eq(taskAssignments.version, assignment.version),
        ),
      )
      .returning({ id: taskAssignments.id });
    if (updated.length === 0) {
      throw createConflictError('This duty was just updated. Refresh and try again.');
    }

    await tx.insert(activityLogs).values({
      roomId: input.roomId,
      actorMemberId: input.actorMemberId,
      actionType: 'DUTY_REMOVED',
      entityType: 'task_assignment',
      entityId: assignment.id,
      summary: `${input.actorDisplayName} removed "${assignment.title}" assigned to ${assignment.assignedMemberName} for ${assignment.assignedDate}`,
    });

    return { id: assignment.id, removed: true as const };
  });
}

export async function exemptMemberFromDuties(input: {
  readonly roomId: string;
  readonly memberId: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly actorMemberId: string;
  readonly actorDisplayName: string;
}) {
  const db = requireDb();
  if (
    !isValidIsoDate(input.startDate) ||
    !isValidIsoDate(input.endDate) ||
    input.startDate > input.endDate
  ) {
    throw createBusinessRuleError('Choose a valid inclusive date range.');
  }

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${input.roomId}), hashtext('duty-schedule'))`,
    );
    const [absentMember] = await tx
      .select({ id: roomMembers.id, displayName: roomMembers.displayName })
      .from(roomMembers)
      .where(
        and(
          eq(roomMembers.roomId, input.roomId),
          eq(roomMembers.id, input.memberId),
          eq(roomMembers.isActive, true),
        ),
      )
      .limit(1);
    if (!absentMember) {
      throw createBusinessRuleError('Choose an active roommate.');
    }

    const activeMembers = await tx
      .select({ id: roomMembers.id, displayName: roomMembers.displayName })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.isActive, true)))
      .orderBy(asc(roomMembers.displayName), asc(roomMembers.id));
    const overlappingAvailability = await tx
      .select({
        memberId: memberAvailability.roomMemberId,
        startDate: memberAvailability.startDate,
        endDate: memberAvailability.endDate,
      })
      .from(memberAvailability)
      .where(
        and(
          eq(memberAvailability.roomId, input.roomId),
          lte(memberAvailability.startDate, input.endDate),
          gte(memberAvailability.endDate, input.startDate),
        ),
      );
    const unavailableRanges = [
      ...overlappingAvailability,
      {
        memberId: absentMember.id,
        startDate: input.startDate,
        endDate: input.endDate,
      },
    ];
    const pendingAssignments = await tx
      .select({
        id: taskAssignments.id,
        assignedDate: taskAssignments.assignedDate,
        version: taskAssignments.version,
        title: tasks.title,
      })
      .from(taskAssignments)
      .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
      .where(
        and(
          eq(taskAssignments.roomId, input.roomId),
          eq(taskAssignments.assignedMemberId, absentMember.id),
          eq(taskAssignments.status, 'PENDING'),
          gte(taskAssignments.assignedDate, input.startDate),
          lte(taskAssignments.assignedDate, input.endDate),
        ),
      )
      .orderBy(asc(taskAssignments.assignedDate), asc(taskAssignments.id));

    const redistribution = redistributeAssignments({
      assignments: pendingAssignments,
      members: activeMembers,
      unavailableRanges,
      excludedMemberId: absentMember.id,
    });
    if (redistribution.kind === 'NO_ELIGIBLE_MEMBER') {
      throw createBusinessRuleError(
        `No other active roommate is available to take duties on ${redistribution.assignedDate}.`,
      );
    }

    const [availability] = await tx
      .insert(memberAvailability)
      .values({
        roomId: input.roomId,
        roomMemberId: absentMember.id,
        startDate: input.startDate,
        endDate: input.endDate,
        privateNote: null,
      })
      .returning({ id: memberAvailability.id });
    if (!availability) {
      throw new AppError({ code: 'INTERNAL_ERROR', message: 'Failed to save duty exemption.', httpStatus: 500 });
    }

    const assignmentById = new Map(pendingAssignments.map((assignment) => [assignment.id, assignment]));
    const memberNameById = new Map(activeMembers.map((member) => [member.id, member.displayName]));
    for (const reassignment of redistribution.assignments) {
      const priorAssignment = assignmentById.get(reassignment.assignmentId);
      if (!priorAssignment) {
        throw new AppError({ code: 'INTERNAL_ERROR', message: 'Duty assignment changed unexpectedly.', httpStatus: 500 });
      }
      const updated = await tx
        .update(taskAssignments)
        .set({
          assignedMemberId: reassignment.assignedMemberId,
          version: priorAssignment.version + 1,
        })
        .where(
          and(
            eq(taskAssignments.roomId, input.roomId),
            eq(taskAssignments.id, priorAssignment.id),
            eq(taskAssignments.status, 'PENDING'),
            eq(taskAssignments.version, priorAssignment.version),
          ),
        )
        .returning({ id: taskAssignments.id });
      if (updated.length === 0) {
        throw createConflictError('A duty changed while the absence was being applied. Refresh and retry.');
      }

      await tx.insert(activityLogs).values({
        roomId: input.roomId,
        actorMemberId: input.actorMemberId,
        actionType: 'DUTY_REASSIGNED',
        entityType: 'task_assignment',
        entityId: priorAssignment.id,
        summary: `${input.actorDisplayName} reassigned "${priorAssignment.title}" from ${absentMember.displayName} to ${memberNameById.get(reassignment.assignedMemberId) ?? 'Roommate'} for ${priorAssignment.assignedDate} during an absence`,
      });
    }

    await tx.insert(activityLogs).values({
      roomId: input.roomId,
      actorMemberId: input.actorMemberId,
      actionType: 'DUTY_MEMBER_EXEMPTED',
      entityType: 'member_availability',
      entityId: availability.id,
      summary: `${input.actorDisplayName} exempted ${absentMember.displayName} from duties from ${input.startDate} through ${input.endDate}`,
    });

    return {
      availabilityId: availability.id,
      reassignedCount: redistribution.assignments.length,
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
      assignedMemberId: taskAssignments.assignedMemberId,
      status: taskAssignments.status,
      version: taskAssignments.version,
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

  if (row.assignedMemberId !== input.actorMemberId) {
    throw createAuthorizationError('Only the assigned roommate can complete this duty.');
  }

  if (row.status === 'COMPLETED') {
    return { id: row.id, status: 'COMPLETED' as const };
  }
  if (row.status !== 'PENDING') {
    throw createBusinessRuleError('Only pending duties can be completed.');
  }

  await db.transaction(async (tx) => {
    const updated = await tx
      .update(taskAssignments)
      .set({
        status: 'COMPLETED',
        completedAt: new Date(),
        version: row.version + 1,
      })
      .where(
        and(
          eq(taskAssignments.roomId, input.roomId),
          eq(taskAssignments.id, input.assignmentId),
          eq(taskAssignments.status, 'PENDING'),
          eq(taskAssignments.version, row.version),
        ),
      )
      .returning({ id: taskAssignments.id });
    if (updated.length === 0) {
      throw createConflictError('This duty was just updated. Refresh and try again.');
    }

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

export async function swapDutyAssignment(input: {
  readonly roomId: string;
  readonly assignmentId: string;
  readonly targetMemberId: string;
  readonly actorMemberId: string;
  readonly actorDisplayName: string;
  readonly actorRole: RoomRole;
}) {
  const db = requireDb();

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${input.roomId}), hashtext('duty-schedule'))`,
    );
    const existingRows = await tx
      .select({
        id: taskAssignments.id,
        assignedMemberId: taskAssignments.assignedMemberId,
        assignedDate: taskAssignments.assignedDate,
        difficultyPoints: taskAssignments.difficultyPoints,
        status: taskAssignments.status,
        version: taskAssignments.version,
        title: tasks.title,
        previousAssigneeName: roomMembers.displayName,
      })
      .from(taskAssignments)
      .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
      .innerJoin(roomMembers, eq(taskAssignments.assignedMemberId, roomMembers.id))
      .where(and(eq(taskAssignments.roomId, input.roomId), eq(taskAssignments.id, input.assignmentId)))
      .limit(1);

    const assignment = existingRows[0];
    if (!assignment) {
      throw new AppError({ code: 'NOT_FOUND', message: 'Duty assignment not found.', httpStatus: 404 });
    }

    if (assignment.assignedMemberId !== input.actorMemberId && input.actorRole !== 'ROOM_HEAD') {
      throw createAuthorizationError('Only the assigned roommate or Room Head can swap this duty.');
    }

    if (assignment.status !== 'PENDING') {
      throw createBusinessRuleError('Only pending duties can be swapped.');
    }

    if (assignment.assignedMemberId === input.targetMemberId) {
      throw createBusinessRuleError('Choose a different roommate to swap this duty with.');
    }

    const targetRows = await tx
      .select({
        id: roomMembers.id,
        displayName: roomMembers.displayName,
        isActive: roomMembers.isActive,
      })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.id, input.targetMemberId)))
      .limit(1);

    const targetMember = targetRows[0];
    if (!targetMember || !targetMember.isActive) {
      throw createBusinessRuleError('Target roommate must be an active member of this room.');
    }
    const targetAvailability = await tx
      .select({ id: memberAvailability.id })
      .from(memberAvailability)
      .where(
        and(
          eq(memberAvailability.roomId, input.roomId),
          eq(memberAvailability.roomMemberId, targetMember.id),
          lte(memberAvailability.startDate, assignment.assignedDate),
          gte(memberAvailability.endDate, assignment.assignedDate),
        ),
      )
      .limit(1);
    if (targetAvailability.length > 0) {
      throw createBusinessRuleError('This roommate is exempt from duties on the selected date.');
    }

    const openDues = await tx
      .select({
        id: dutySwaps.id,
        debtorMemberId: dutySwaps.debtorMemberId,
        creditorMemberId: dutySwaps.creditorMemberId,
        dutyTitleKey: dutySwaps.dutyTitleKey,
      })
      .from(dutySwaps)
      .where(and(eq(dutySwaps.roomId, input.roomId), eq(dutySwaps.status, 'OPEN')))
      .orderBy(asc(dutySwaps.createdAt));

    const resolution = resolveSwapDueAction({
      currentAssigneeId: assignment.assignedMemberId,
      targetMemberId: targetMember.id,
      dutyTitle: assignment.title,
      openDues,
    });

    const swappedAt = new Date();
    const updatedAssignments = await tx
      .update(taskAssignments)
      .set({
        assignedMemberId: targetMember.id,
        swappedFromMemberId: assignment.assignedMemberId,
        swappedAt,
        version: assignment.version + 1,
      })
      .where(
        and(
          eq(taskAssignments.roomId, input.roomId),
          eq(taskAssignments.id, assignment.id),
          eq(taskAssignments.version, assignment.version),
        ),
      )
      .returning({ id: taskAssignments.id });

    if (updatedAssignments.length === 0) {
      throw createConflictError('This duty was just updated by someone else. Please refresh and try again.');
    }

    if (resolution.kind === 'SETTLE_EXISTING_DUE') {
      await tx
        .update(dutySwaps)
        .set({
          status: 'SETTLED',
          settledAssignmentId: assignment.id,
          settledAt: swappedAt,
        })
        .where(and(eq(dutySwaps.roomId, input.roomId), eq(dutySwaps.id, resolution.settledDueId)));

      await tx.insert(activityLogs).values({
        roomId: input.roomId,
        actorMemberId: input.actorMemberId,
        actionType: 'DUTY_SWAP_SETTLED',
        entityType: 'task_assignment',
        entityId: assignment.id,
        summary: `${input.actorDisplayName} swapped "${assignment.title}" to ${targetMember.displayName} (settled due swap from ${targetMember.displayName})`,
      });
    } else {
      await tx.insert(dutySwaps).values({
        roomId: input.roomId,
        assignmentId: assignment.id,
        dutyTitle: assignment.title,
        dutyTitleKey: resolution.dutyTitleKey,
        difficultyPoints: assignment.difficultyPoints,
        debtorMemberId: resolution.debtorMemberId,
        creditorMemberId: resolution.creditorMemberId,
        status: 'OPEN',
      });

      await tx.insert(activityLogs).values({
        roomId: input.roomId,
        actorMemberId: input.actorMemberId,
        actionType: 'DUTY_SWAPPED',
        entityType: 'task_assignment',
        entityId: assignment.id,
        summary: `${input.actorDisplayName} swapped "${assignment.title}" from ${assignment.previousAssigneeName} to ${targetMember.displayName} (${assignment.previousAssigneeName} owes ${targetMember.displayName} 1× ${assignment.title})`,
      });
    }

    return {
      assignment: {
        id: assignment.id,
        title: assignment.title,
        assignedMemberId: targetMember.id,
        assignedMemberName: targetMember.displayName,
        assignedDate: assignment.assignedDate,
        difficultyPoints: assignment.difficultyPoints,
        status: 'PENDING' as const,
        swappedFromMemberId: assignment.assignedMemberId,
        swappedFromMemberName: assignment.previousAssigneeName,
      },
      resolution: resolution.kind === 'SETTLE_EXISTING_DUE' ? ('SETTLED_DUE' as const) : ('CREATED_DUE' as const),
    };
  });
}

export async function listRoomDutySwaps(roomId: string) {
  const db = requireDb();

  const [swapRows, members] = await Promise.all([
    db
      .select()
      .from(dutySwaps)
      .where(eq(dutySwaps.roomId, roomId))
      .orderBy(desc(dutySwaps.createdAt)),
    db
      .select({ id: roomMembers.id, displayName: roomMembers.displayName })
      .from(roomMembers)
      .where(eq(roomMembers.roomId, roomId)),
  ]);

  const memberNameById = new Map(members.map((m) => [m.id, m.displayName]));

  const mapped = swapRows.map((row) => ({
    id: row.id,
    assignmentId: row.assignmentId,
    dutyTitle: row.dutyTitle,
    difficultyPoints: row.difficultyPoints,
    debtorMemberId: row.debtorMemberId,
    debtorMemberName: memberNameById.get(row.debtorMemberId) ?? 'Roommate',
    creditorMemberId: row.creditorMemberId,
    creditorMemberName: memberNameById.get(row.creditorMemberId) ?? 'Roommate',
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    ...(row.settledAt ? { settledAt: row.settledAt.toISOString() } : {}),
  }));

  return {
    openDues: mapped.filter((s) => s.status === 'OPEN'),
    history: mapped.slice(0, 20),
  };
}
