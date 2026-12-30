import { apiRequest } from '@/shared/api/client';
import type { CalendarEventItem } from '@/shared/types/domain';

export interface CreateCalendarEventPayload {
  readonly title: string;
  readonly eventType: 'BILL_DEADLINE' | 'ROOM_EVENT';
  readonly eventDate: string;
  readonly subtitle?: string;
}

export function fetchCalendarFeed(view: string): Promise<readonly CalendarEventItem[]> {
  return apiRequest<readonly CalendarEventItem[]>(
    `/rooms/current/calendar?view=${encodeURIComponent(view)}`,
  );
}

export function createCalendarEvent(
  payload: CreateCalendarEventPayload,
): Promise<{ event: CalendarEventItem }> {
  return apiRequest<{ event: CalendarEventItem }>('/rooms/current/calendar/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
