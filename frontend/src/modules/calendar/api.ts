import { apiRequest } from '@/shared/api/client';
import type { CalendarEventItem } from '@/shared/types/domain';

export interface CreateCalendarEventPayload {
  readonly title: string;
  readonly eventType: 'BILL_DEADLINE' | 'ROOM_EVENT';
  readonly eventDate: string;
  readonly subtitle?: string;
}

export function fetchCalendarFeed(
  view: string,
  year?: number,
): Promise<readonly CalendarEventItem[]> {
  const params = new URLSearchParams({ view });
  if (year !== undefined) {
    params.set('year', String(year));
  }
  return apiRequest<readonly CalendarEventItem[]>(`/rooms/current/calendar?${params.toString()}`);
}

export function createCalendarEvent(
  payload: CreateCalendarEventPayload,
): Promise<{ event: CalendarEventItem }> {
  return apiRequest<{ event: CalendarEventItem }>('/rooms/current/calendar/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
