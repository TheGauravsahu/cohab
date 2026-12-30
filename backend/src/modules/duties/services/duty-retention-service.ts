import { and, eq, sql } from 'drizzle-orm';
import { requireDb } from '../../../infrastructure/database/client.js';
import { platformAdminAuditLogs, taskAssignments } from '../../../infrastructure/database/schema.js';

export async function purgeCompletedDutyAssignments(cutoffDate: string): Promise<{
  readonly deletedCount: number;
  readonly skipped: boolean;
}> {
  const db = requireDb();
  return db.transaction(async (tx) => {
    const lockResult = await tx.execute(
      sql`select pg_try_advisory_xact_lock(hashtext('duty-retention')) as locked`,
    );
    const lockRow = lockResult.rows[0];
    if (!lockRow || Reflect.get(lockRow, 'locked') !== true) {
      return { deletedCount: 0, skipped: true };
    }

    const deleted = await tx
      .delete(taskAssignments)
      .where(
        and(
          eq(taskAssignments.status, 'COMPLETED'),
          sql`${taskAssignments.assignedDate} < ${cutoffDate}`,
        ),
      )
      .returning({ roomId: taskAssignments.roomId });

    const countByRoom = new Map<string, number>();
    for (const assignment of deleted) {
      countByRoom.set(assignment.roomId, (countByRoom.get(assignment.roomId) ?? 0) + 1);
    }
    if (countByRoom.size > 0) {
      await tx.insert(platformAdminAuditLogs).values(
        Array.from(countByRoom, ([roomId, count]) => ({
          adminId: null,
          actionType: 'DUTY_RETENTION_PURGE',
          resourceType: 'task_assignments',
          resourceId: cutoffDate,
          roomId,
          detailsJson: { deletedCount: count, cutoffDate },
        })),
      );
    }

    return { deletedCount: deleted.length, skipped: false };
  });
}
