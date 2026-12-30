import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { createCalendarEvent, fetchCalendarFeed } from '@/modules/calendar/api';
import { toUserFacingError } from '@/shared/api/error-mapper';
import {
  ButtonSpinner,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
} from '@/shared/components/StateFeedback';
import type { CalendarEventItem } from '@/shared/types/domain';

type CalendarView = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY' | 'AGENDA';

const VIEWS: readonly { readonly id: CalendarView; readonly label: string }[] = [
  { id: 'AGENDA', label: 'Agenda' },
  { id: 'DAILY', label: 'Daily' },
  { id: 'WEEKLY', label: 'Weekly' },
  { id: 'MONTHLY', label: 'Monthly' },
  { id: 'YEARLY', label: 'Yearly' },
];

const KIND_LABELS: Record<CalendarEventItem['kind'], string> = {
  DUTY: 'Duty',
  HOLIDAY: 'Holiday',
  BILL_DEADLINE: 'Bill due',
  ROOM_EVENT: 'Room event',
  UNAVAILABILITY: 'Unavailable',
};

const CreateEventSchema = z.object({
  title: z.string().trim().min(2, 'Enter an event or bill title.'),
  eventType: z.enum(['BILL_DEADLINE', 'ROOM_EVENT']),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date.'),
  subtitle: z.string().max(200).optional(),
});

export function CalendarPage() {
  const queryClient = useQueryClient();

  const [view, setView] = useState<CalendarView>('AGENDA');
  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<'BILL_DEADLINE' | 'ROOM_EVENT'>('BILL_DEADLINE');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formError, setFormError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['calendar', view],
    queryFn: () => fetchCalendarFeed(view),
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: createCalendarEvent,
    onSuccess: () => {
      toast.success('Added to room calendar');
      setTitle('');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const events = query.data ?? null;

  const handleAddEvent = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = CreateEventSchema.safeParse({ title, eventType, eventDate });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Check event details.');
      return;
    }
    setFormError(null);
    createMutation.mutate(parsed.data);
  };

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <h1>Calendar</h1>
        <div className="mt-3 flex gap-1.5 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label="Calendar view">
          {VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={view === item.id}
              onClick={() => setView(item.id)}
              className={`btn btn--compact px-2.5 ${view === item.id ? 'btn--primary' : ''}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {query.isLoading ? <LoadingSkeleton rows={4} /> : null}

      {query.isError ? (
        <ErrorBanner error={query.error} onRetry={() => void query.refetch()} />
      ) : null}

      <section aria-labelledby="add-event-heading" className="surface-card p-5 space-y-4">
        <h2 id="add-event-heading" className="text-[var(--text-section)] font-semibold">
          Add reminder or event
        </h2>
        <form onSubmit={handleAddEvent} noValidate className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="space-y-1">
            <label htmlFor="cal-title" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
              Title
            </label>
            <input
              id="cal-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Rent payment deadline"
              className="field-input"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="cal-type" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
              Type
            </label>
            <select
              id="cal-type"
              value={eventType}
              onChange={(e) => setEventType(e.target.value as 'BILL_DEADLINE' | 'ROOM_EVENT')}
              className="field-input"
            >
              <option value="BILL_DEADLINE">Bill deadline</option>
              <option value="ROOM_EVENT">Room event</option>
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="cal-date" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
              Date
            </label>
            <input
              id="cal-date"
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="field-input font-mono-num"
            />
          </div>

          <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3">
            <p className="field-helper field-helper--error">{formError ?? ''}</p>
            <button type="submit" disabled={createMutation.isPending} className="btn btn--primary">
              {createMutation.isPending ? <ButtonSpinner label="Saving..." /> : 'Add to calendar'}
            </button>
          </div>
        </form>
      </section>

      {events ? (
        events.length === 0 ? (
          <EmptyState
            title="No scheduled items in this window"
            description="Duties, rent reminders, and regional holidays will appear here."
          />
        ) : (
          <section className="space-y-3">
            <ul className="space-y-2.5 m-0 p-0 list-none">
              {events.map((eventItem) => (
                <li
                  key={eventItem.id}
                  className="list-card p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="icon-tile size-11 flex-col shrink-0">
                      <span className="text-[10px] font-medium text-[var(--color-muted)]">
                        {eventItem.date.slice(5, 7)}
                      </span>
                      <span className="text-[var(--text-sm)] font-bold leading-none font-mono-num">
                        {eventItem.date.slice(8)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[var(--text-sm)] font-semibold text-[var(--color-ink)] truncate">
                        {eventItem.title}
                      </p>
                      <p className="text-[var(--text-xs)] text-[var(--color-muted)] truncate">
                        {eventItem.assigneeName ? `${eventItem.assigneeName}` : ''}
                        {eventItem.assigneeName && eventItem.subtitle ? ', ' : ''}
                        {eventItem.subtitle ?? ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                      eventItem.kind === 'HOLIDAY'
                        ? 'bg-[var(--color-peach-soft)] text-[var(--color-ink)]'
                        : eventItem.kind === 'BILL_DEADLINE'
                          ? 'bg-[var(--color-sky-soft)] text-[var(--color-ink)]'
                          : 'bg-[var(--color-paper-3)] text-[var(--color-ink-2)]'
                    }`}
                  >
                    {KIND_LABELS[eventItem.kind]}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )
      ) : null}
    </div>
  );
}
