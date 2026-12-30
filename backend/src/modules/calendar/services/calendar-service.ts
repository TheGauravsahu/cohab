import { and, asc, eq } from 'drizzle-orm';
import { requireDb } from '../../../infrastructure/database/client.js';
import {
  activityLogs,
  calendarEvents,
  holidayCache,
  rooms,
} from '../../../infrastructure/database/schema.js';
import { PublicHolidayProvider } from '../../../infrastructure/providers/india-holiday-provider.js';
import { AppError } from '../../../shared/types/errors.js';
import { listRoomDuties } from '../../duties/services/duty-service.js';

const holidayProvider = new PublicHolidayProvider();

export async function getRoomCalendarFeed(roomId: string, requestedYear?: number) {
  const db = requireDb();
  const targetYear = requestedYear ?? new Date().getFullYear();

  const [roomRows, duties, customEvents] = await Promise.all([
    db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1),
    listRoomDuties(roomId),
    db
      .select()
      .from(calendarEvents)
      .where(eq(calendarEvents.roomId, roomId))
      .orderBy(asc(calendarEvents.eventDate)),
  ]);

  const room = roomRows[0];
  const countryCode = room?.countryCode ?? 'IN';
  const stateCode = room?.stateCode ?? 'ALL';

  let cachedHolidays = await db
    .select()
    .from(holidayCache)
    .where(
      and(
        eq(holidayCache.countryCode, countryCode),
        eq(holidayCache.stateCode, stateCode),
        eq(holidayCache.year, targetYear),
      ),
    );

  // Refresh if cache is empty or only contains tiny pre-upgrade counts for India.
  if (cachedHolidays.length === 0 || (countryCode === 'IN' && cachedHolidays.length < 15)) {
    const fetched = await holidayProvider.getHolidays(targetYear, countryCode, stateCode);
    if (fetched.length > cachedHolidays.length) {
      await db
        .delete(holidayCache)
        .where(
          and(
            eq(holidayCache.countryCode, countryCode),
            eq(holidayCache.stateCode, stateCode),
            eq(holidayCache.year, targetYear),
          ),
        );
      await db.insert(holidayCache).values(
        fetched.map((h) => ({
          countryCode,
          stateCode,
          year: targetYear,
          holidayDate: h.date,
          name: h.name,
          holidayType: h.type,
        })),
      );
      cachedHolidays = await db
        .select()
        .from(holidayCache)
        .where(
          and(
            eq(holidayCache.countryCode, countryCode),
            eq(holidayCache.stateCode, stateCode),
            eq(holidayCache.year, targetYear),
          ),
        );
    }
  }

  const items = [
    ...duties.map((d) => ({
      id: `duty-${d.id}`,
      date: d.assignedDate,
      title: d.title,
      kind: 'DUTY' as const,
      assigneeName: d.assignedMemberName,
      subtitle: d.status === 'COMPLETED' ? 'Completed' : 'Pending',
    })),
    ...customEvents.map((e) => ({
      id: `event-${e.id}`,
      date: e.eventDate,
      title: e.title,
      kind: e.eventType,
      subtitle: e.subtitle ?? undefined,
    })),
    ...cachedHolidays.map((h) => ({
      id: `holiday-${h.id}`,
      date: h.holidayDate,
      title: h.name,
      kind: 'HOLIDAY' as const,
      subtitle: `${h.holidayType.toLowerCase()} holiday`,
    })),
  ];

  return items.sort((a, b) => a.date.localeCompare(b.date));
}

export async function createRoomCalendarEvent(input: {
  readonly roomId: string;
  readonly actorMemberId: string;
  readonly actorDisplayName: string;
  readonly title: string;
  readonly eventType: 'BILL_DEADLINE' | 'ROOM_EVENT';
  readonly eventDate: string;
  readonly subtitle?: string;
}) {
  const db = requireDb();

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(calendarEvents)
      .values({
        roomId: input.roomId,
        title: input.title.trim(),
        eventType: input.eventType,
        eventDate: input.eventDate,
        subtitle: input.subtitle?.trim() || null,
      })
      .returning();

    if (!created) {
      throw new AppError({ code: 'INTERNAL_ERROR', message: 'Failed to create calendar event.', httpStatus: 500 });
    }

    await tx.insert(activityLogs).values({
      roomId: input.roomId,
      actorMemberId: input.actorMemberId,
      actionType: 'CALENDAR_EVENT_ADDED',
      entityType: 'calendar_event',
      entityId: created.id,
      summary: `${input.actorDisplayName} added "${created.title}" on ${created.eventDate}`,
    });

    return {
      id: `event-${created.id}`,
      date: created.eventDate,
      title: created.title,
      kind: created.eventType,
      subtitle: created.subtitle ?? undefined,
    };
  });
}
