import { and, asc, desc, eq, gte, lte, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { requireDb } from '../../../infrastructure/database/client.js';
import {
  activityLogs,
  dutySwaps,
  memberAvailability,
  roomMembers,
  taskAssignments,
  taskSwapRequests,
  tasks,
} from '../../../infrastructure/database/schema.js';
import {
  AppError,
  createAuthorizationError,
  createBusinessRuleError,
  createConflictError,
} from '../../../shared/types/errors.js';
import { resolveSwapDueAction } from '../domain/swap-engine.js';

type SwapResolution = 'CREATED_DUE' | 'SETTLED_DUE';

export async function requestRoomDutySwap(input: {
  readonly roomId: string;
  readonly assignmentId: string;
  readonly targetMemberId: string;
  readonly actorMemberId: string;
  readonly actorDisplayName: string;
  readonly idempotencyKey: string;
}): Promise<{ readonly id: string; readonly status: 'PENDING'; readonly deduplicated: boolean }> {
  const db = requireDb();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${input.roomId}), hashtext('duty-schedule'))`,
    );
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${input.roomId}), hashtext(${input.idempotencyKey}))`,
    );
    const [existingRequest] = await tx
      .select({
        id: taskSwapRequests.id,
        requesterMemberId: taskSwapRequests.requesterMemberId,
        requesterAssignmentId: taskSwapRequests.requesterAssignmentId,
        targetMemberId: taskSwapRequests.targetMemberId,
        status: taskSwapRequests.status,
      })
      .from(taskSwapRequests)
      .where(
        and(
          eq(taskSwapRequests.roomId, input.roomId),
          eq(taskSwapRequests.idempotencyKey, input.idempotencyKey),
        ),
      )
      .limit(1);
    if (existingRequest) {
      if (
        existingRequest.requesterMemberId !== input.actorMemberId ||
        existingRequest.requesterAssignmentId !== input.assignmentId ||
        existingRequest.targetMemberId !== input.targetMemberId
      ) {
        throw createConflictError('This idempotency key was already used for a different swap request.');
      }
      if (existingRequest.status !== 'PENDING') {
        throw createConflictError('This swap request has already been answered.');
      }
      return { id: existingRequest.id, status: 'PENDING', deduplicated: true };
    }

    const [assignment] = await tx
      .select({
        id: taskAssignments.id,
        assignedMemberId: taskAssignments.assignedMemberId,
        assignedDate: taskAssignments.assignedDate,
        status: taskAssignments.status,
        title: tasks.title,
      })
      .from(taskAssignments)
      .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
      .where(
        and(
          eq(taskAssignments.roomId, input.roomId),
          eq(taskAssignments.id, input.assignmentId),
        ),
      )
      .for('update');
    if (!assignment) {
      throw new AppError({ code: 'NOT_FOUND', message: 'Duty assignment not found.', httpStatus: 404 });
    }
    if (assignment.assignedMemberId !== input.actorMemberId) {
      throw createAuthorizationError('Only the assigned roommate can request a swap for this duty.');
    }
    if (assignment.status !== 'PENDING') {
      throw createBusinessRuleError('Only pending duties can be swapped.');
    }
    if (assignment.assignedMemberId === input.targetMemberId) {
      throw createBusinessRuleError('Choose a different roommate for the swap request.');
    }

    const [target] = await tx
      .select({ id: roomMembers.id, displayName: roomMembers.displayName })
      .from(roomMembers)
      .where(
        and(
          eq(roomMembers.roomId, input.roomId),
          eq(roomMembers.id, input.targetMemberId),
          eq(roomMembers.isActive, true),
        ),
      )
      .limit(1);
    if (!target) {
      throw createBusinessRuleError('The swap target must be an active member of this room.');
    }

    const [availability] = await tx
      .select({ id: memberAvailability.id })
      .from(memberAvailability)
      .where(
        and(
          eq(memberAvailability.roomId, input.roomId),
          eq(memberAvailability.roomMemberId, target.id),
          lte(memberAvailability.startDate, assignment.assignedDate),
          gte(memberAvailability.endDate, assignment.assignedDate),
        ),
      )
      .limit(1);
    if (availability) {
      throw createBusinessRuleError('This roommate is exempt from duties on the selected date.');
    }

    const [request] = await tx
      .insert(taskSwapRequests)
      .values({
        roomId: input.roomId,
        requesterAssignmentId: assignment.id,
        targetAssignmentId: null,
        requesterMemberId: input.actorMemberId,
        targetMemberId: target.id,
        status: 'PENDING',
        idempotencyKey: input.idempotencyKey,
      })
      .returning({ id: taskSwapRequests.id });
    if (!request) {
      throw new AppError({ code: 'INTERNAL_ERROR', message: 'Swap request was not created.', httpStatus: 500 });
    }

    await tx.insert(activityLogs).values({
      roomId: input.roomId,
      actorMemberId: input.actorMemberId,
      actionType: 'DUTY_SWAP_REQUESTED',
      entityType: 'task_swap_request',
      entityId: request.id,
      summary: `${input.actorDisplayName} requested that another roommate take "${assignment.title}" for ${assignment.assignedDate}.`,
      metadataJson: { requesterAssignmentId: assignment.id, targetMemberId: target.id },
    });

    return { id: request.id, status: 'PENDING', deduplicated: false };
  });
}

export async function respondToRoomDutySwap(input: {
  readonly roomId: string;
  readonly requestId: string;
  readonly actorMemberId: string;
  readonly actorDisplayName: string;
  readonly decision: 'ACCEPT' | 'DECLINE';
}): Promise<{
  readonly id: string;
  readonly status: 'ACCEPTED' | 'REJECTED';
  readonly resolution?: SwapResolution;
}> {
  const db = requireDb();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${input.roomId}), hashtext('duty-schedule'))`,
    );
    const [request] = await tx
      .select()
      .from(taskSwapRequests)
      .where(
        and(
          eq(taskSwapRequests.roomId, input.roomId),
          eq(taskSwapRequests.id, input.requestId),
        ),
      )
      .for('update');
    if (!request) {
      throw new AppError({ code: 'NOT_FOUND', message: 'Swap request not found.', httpStatus: 404 });
    }
    if (request.targetMemberId !== input.actorMemberId) {
      throw createAuthorizationError('Only the selected swap target can respond to this request.');
    }
    if (request.status !== 'PENDING') {
      const requestedStatus = input.decision === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED';
      if (request.status === requestedStatus) {
        return { id: request.id, status: requestedStatus };
      }
      throw createConflictError('This swap request has already been answered.');
    }

    const respondedAt = new Date();
    if (input.decision === 'DECLINE') {
      await tx
        .update(taskSwapRequests)
        .set({ status: 'REJECTED', respondedAt })
        .where(
          and(
            eq(taskSwapRequests.id, request.id),
            eq(taskSwapRequests.status, 'PENDING'),
          ),
        );
      await tx.insert(activityLogs).values({
        roomId: input.roomId,
        actorMemberId: input.actorMemberId,
        actionType: 'DUTY_SWAP_DECLINED',
        entityType: 'task_swap_request',
        entityId: request.id,
        summary: `${input.actorDisplayName} declined a duty swap request.`,
      });
      return { id: request.id, status: 'REJECTED' };
    }

    if (!request.requesterAssignmentId) {
      throw createConflictError('The requested duty no longer exists.');
    }
    const [assignment] = await tx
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
      .where(
        and(
          eq(taskAssignments.roomId, input.roomId),
          eq(taskAssignments.id, request.requesterAssignmentId),
        ),
      )
      .for('update');
    if (!assignment) {
      throw createConflictError('The requested duty no longer exists.');
    }
    if (
      assignment.status !== 'PENDING' ||
      assignment.assignedMemberId !== request.requesterMemberId
    ) {
      throw createConflictError('The duty changed after the swap request was made.');
    }

    const [target] = await tx
      .select({ id: roomMembers.id, displayName: roomMembers.displayName })
      .from(roomMembers)
      .where(
        and(
          eq(roomMembers.id, request.targetMemberId),
          eq(roomMembers.roomId, input.roomId),
          eq(roomMembers.isActive, true),
        ),
      )
      .limit(1);
    if (!target) {
      throw createConflictError('The swap target is no longer an active member of this room.');
    }
    const [availability] = await tx
      .select({ id: memberAvailability.id })
      .from(memberAvailability)
      .where(
        and(
          eq(memberAvailability.roomId, input.roomId),
          eq(memberAvailability.roomMemberId, target.id),
          lte(memberAvailability.startDate, assignment.assignedDate),
          gte(memberAvailability.endDate, assignment.assignedDate),
        ),
      )
      .limit(1);
    if (availability) {
      throw createConflictError('The swap target became unavailable for this duty date.');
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
      targetMemberId: target.id,
      dutyTitle: assignment.title,
      openDues,
    });

    const [updatedAssignment] = await tx
      .update(taskAssignments)
      .set({
        assignedMemberId: target.id,
        swappedFromMemberId: assignment.assignedMemberId,
        swappedAt: respondedAt,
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
    if (!updatedAssignment) {
      throw createConflictError('The duty changed while the swap was being accepted.');
    }

    await tx
      .update(taskSwapRequests)
      .set({
        status: 'ACCEPTED',
        respondedAt,
      })
      .where(
        and(
          eq(taskSwapRequests.id, request.id),
          eq(taskSwapRequests.status, 'PENDING'),
        ),
      );

    if (resolution.kind === 'SETTLE_EXISTING_DUE') {
      await tx
        .update(dutySwaps)
        .set({
          status: 'SETTLED',
          settledAssignmentId: assignment.id,
          settledAt: respondedAt,
        })
        .where(
          and(
            eq(dutySwaps.roomId, input.roomId),
            eq(dutySwaps.id, resolution.settledDueId),
            eq(dutySwaps.status, 'OPEN'),
          ),
        );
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
    }

    await tx.insert(activityLogs).values({
      roomId: input.roomId,
      actorMemberId: input.actorMemberId,
      actionType:
        resolution.kind === 'SETTLE_EXISTING_DUE'
          ? 'DUTY_SWAP_SETTLED'
          : 'DUTY_SWAP_ACCEPTED',
      entityType: 'task_swap_request',
      entityId: request.id,
      summary:
        resolution.kind === 'SETTLE_EXISTING_DUE'
          ? `${input.actorDisplayName} accepted a swap for "${assignment.title}" and settled an existing duty due.`
          : `${input.actorDisplayName} accepted a swap for "${assignment.title}" from ${assignment.previousAssigneeName}.`,
      metadataJson: {
        assignmentId: assignment.id,
        requesterMemberId: request.requesterMemberId,
        targetMemberId: target.id,
        resolution: resolution.kind,
      },
    });

    return {
      id: request.id,
      status: 'ACCEPTED',
      resolution: resolution.kind === 'SETTLE_EXISTING_DUE' ? 'SETTLED_DUE' : 'CREATED_DUE',
    };
  });
}

export async function listMyPendingDutySwapRequests(input: {
  readonly roomId: string;
  readonly memberId: string;
}) {
  const db = requireDb();
  const requester = alias(roomMembers, 'requester');
  const target = alias(roomMembers, 'target');
  const rows = await db
    .select({
      id: taskSwapRequests.id,
      requesterMemberId: taskSwapRequests.requesterMemberId,
      targetMemberId: taskSwapRequests.targetMemberId,
      requesterName: requester.displayName,
      targetName: target.displayName,
      title: tasks.title,
      createdAt: taskSwapRequests.createdAt,
    })
    .from(taskSwapRequests)
    .innerJoin(requester, eq(taskSwapRequests.requesterMemberId, requester.id))
    .innerJoin(target, eq(taskSwapRequests.targetMemberId, target.id))
    .leftJoin(
      taskAssignments,
      eq(taskSwapRequests.requesterAssignmentId, taskAssignments.id),
    )
    .leftJoin(tasks, eq(taskAssignments.taskId, tasks.id))
    .where(
      and(
        eq(taskSwapRequests.roomId, input.roomId),
        eq(taskSwapRequests.status, 'PENDING'),
        or(
          eq(taskSwapRequests.requesterMemberId, input.memberId),
          eq(taskSwapRequests.targetMemberId, input.memberId),
        ),
      ),
    )
    .orderBy(desc(taskSwapRequests.createdAt))
    .limit(50);

  return rows.map((row) => ({
    id: row.id,
    requesterMemberId: row.requesterMemberId,
    requesterName: row.requesterName,
    targetMemberId: row.targetMemberId,
    targetName: row.targetName,
    dutyTitle: row.title ?? 'Duty',
    createdAt: row.createdAt.toISOString(),
    direction: row.targetMemberId === input.memberId ? ('INCOMING' as const) : ('OUTGOING' as const),
  }));
}
