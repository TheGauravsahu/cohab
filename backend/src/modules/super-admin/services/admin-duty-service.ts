import { and, eq } from 'drizzle-orm';
import { requireDb } from '../../../infrastructure/database/client.js';
import {
  activityLogs,
  platformAdminAuditLogs,
  roomMembers,
  taskAssignments,
} from '../../../infrastructure/database/schema.js';
import { AppError, createBusinessRuleError } from '../../../shared/types/errors.js';
import type { SuperAdminIdentity } from './admin-auth-service.js';

export async function reassignDutyAsSuperAdmin(input: {
  readonly admin: SuperAdminIdentity;
  readonly assignmentId: string;
  readonly targetMemberId: string;
}): Promise<{ readonly id: string; readonly status: 'PENDING'; readonly assignedMemberId: string }> {
  const db = requireDb();
  return db.transaction(async (tx) => {
    const [assignment] = await tx
      .select({
        id: taskAssignments.id,
        roomId: taskAssignments.roomId,
        assignedMemberId: taskAssignments.assignedMemberId,
        assignedDate: taskAssignments.assignedDate,
        status: taskAssignments.status,
        version: taskAssignments.version,
      })
      .from(taskAssignments)
      .where(eq(taskAssignments.id, input.assignmentId))
      .for('update');

    if (!assignment) {
      throw new AppError({ code: 'NOT_FOUND', message: 'Duty assignment not found.', httpStatus: 404 });
    }
    if (assignment.status !== 'PENDING') {
      throw createBusinessRuleError('Only pending duty assignments can be reassigned.');
    }

    const [target] = await tx
      .select({ id: roomMembers.id })
      .from(roomMembers)
      .where(
        and(
          eq(roomMembers.id, input.targetMemberId),
          eq(roomMembers.roomId, assignment.roomId),
          eq(roomMembers.isActive, true),
        ),
      )
      .limit(1);
    if (!target) {
      throw createBusinessRuleError('The target must be an active member of the assignment room.');
    }

    const [previousMember] = await tx
      .select({ displayName: roomMembers.displayName })
      .from(roomMembers)
      .where(eq(roomMembers.id, assignment.assignedMemberId))
      .limit(1);

    const [updated] = await tx
      .update(taskAssignments)
      .set({ assignedMemberId: target.id, version: assignment.version + 1 })
      .where(
        and(
          eq(taskAssignments.id, assignment.id),
          eq(taskAssignments.status, 'PENDING'),
          eq(taskAssignments.version, assignment.version),
        ),
      )
      .returning({
        id: taskAssignments.id,
        status: taskAssignments.status,
        assignedMemberId: taskAssignments.assignedMemberId,
      });
    if (!updated || updated.status !== 'PENDING') {
      throw new AppError({
        code: 'CONFLICT',
        message: 'The duty changed while it was being reassigned. Refresh and retry.',
        httpStatus: 409,
      });
    }

    await tx.insert(activityLogs).values({
      roomId: assignment.roomId,
      actorMemberId: null,
      actionType: 'DUTY_ADMIN_REASSIGNED',
      entityType: 'task_assignment',
      entityId: assignment.id,
      summary: `Super Admin reassigned a duty from ${previousMember?.displayName ?? 'a former member'} to another roommate.`,
      metadataJson: {
        assignedDate: assignment.assignedDate,
        fromMemberId: assignment.assignedMemberId,
        toMemberId: target.id,
      },
    });
    await tx.insert(platformAdminAuditLogs).values({
      adminId: input.admin.id,
      actionType: 'DUTY_ASSIGNMENT_REASSIGNED',
      resourceType: 'task_assignments',
      resourceId: assignment.id,
      roomId: assignment.roomId,
      detailsJson: {
        fromMemberId: assignment.assignedMemberId,
        toMemberId: target.id,
      },
    });
    return {
      id: updated.id,
      status: 'PENDING',
      assignedMemberId: updated.assignedMemberId,
    };
  });
}

export async function cancelDutyAsSuperAdmin(input: {
  readonly admin: SuperAdminIdentity;
  readonly assignmentId: string;
}): Promise<{ readonly id: string; readonly status: 'CANCELLED' }> {
  const db = requireDb();
  return db.transaction(async (tx) => {
    const [assignment] = await tx
      .select({
        id: taskAssignments.id,
        roomId: taskAssignments.roomId,
        assignedDate: taskAssignments.assignedDate,
        status: taskAssignments.status,
        version: taskAssignments.version,
      })
      .from(taskAssignments)
      .where(eq(taskAssignments.id, input.assignmentId))
      .for('update');
    if (!assignment) {
      throw new AppError({ code: 'NOT_FOUND', message: 'Duty assignment not found.', httpStatus: 404 });
    }
    if (assignment.status !== 'PENDING') {
      throw createBusinessRuleError('Only pending duty assignments can be cancelled.');
    }

    const [updated] = await tx
      .update(taskAssignments)
      .set({ status: 'CANCELLED', version: assignment.version + 1 })
      .where(
        and(
          eq(taskAssignments.id, assignment.id),
          eq(taskAssignments.status, 'PENDING'),
          eq(taskAssignments.version, assignment.version),
        ),
      )
      .returning({ id: taskAssignments.id, status: taskAssignments.status });
    if (!updated || updated.status !== 'CANCELLED') {
      throw new AppError({
        code: 'CONFLICT',
        message: 'The duty changed while it was being cancelled. Refresh and retry.',
        httpStatus: 409,
      });
    }

    await tx.insert(activityLogs).values({
      roomId: assignment.roomId,
      actorMemberId: null,
      actionType: 'DUTY_ADMIN_CANCELLED',
      entityType: 'task_assignment',
      entityId: assignment.id,
      summary: 'Super Admin cancelled a pending duty assignment.',
      metadataJson: { assignedDate: assignment.assignedDate },
    });
    await tx.insert(platformAdminAuditLogs).values({
      adminId: input.admin.id,
      actionType: 'DUTY_ASSIGNMENT_CANCELLED',
      resourceType: 'task_assignments',
      resourceId: assignment.id,
      roomId: assignment.roomId,
      detailsJson: { assignedDate: assignment.assignedDate },
    });
    return { id: updated.id, status: 'CANCELLED' };
  });
}
