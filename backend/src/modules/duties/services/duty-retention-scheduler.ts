import cron, { type ScheduledTask } from 'node-cron';
import { purgeCompletedDutyAssignments } from './duty-retention-service.js';

export function startDutyRetentionScheduler(): ScheduledTask {
  return cron.schedule(
    '0 3 1 */2 *',
    async () => {
      const cutoffDate = `${new Date().toISOString().slice(0, 7)}-01`;
      try {
        const result = await purgeCompletedDutyAssignments(cutoffDate);
        if (!result.skipped) {
          console.info(
            `[duty-retention] removed ${result.deletedCount} completed assignments before ${cutoffDate}`,
          );
        }
      } catch (error) {
        console.error('[duty-retention] scheduled cleanup failed:', error);
      }
    },
    { timezone: 'UTC' },
  );
}
