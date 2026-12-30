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
import { CONCEPT_CALENDAR_EVENTS } from '@/shared/data/concept-preview';
import type { CalendarEventItem } from '@/shared/types/domain';
import { useSessionStore } from '@/stores/session-store';

type CalendarView = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY' | 'AGENDA';

const VIEWS: readonly { readonly id: CalendarView; readonly label: string }[] = [
  { id: 'DAILY', label: 'Daily' },
  { id: 'WEEKLY', label: 'Weekly' },
  { id: 'MONTHLY', label: 'Monthly' },
  { id: 'YEARLY', label: 'Yearly' },
  { id: 'AGENDA', label: 'Agenda' },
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
  const isPreviewConceptEnabled = useSessionStore((s) => s.isPreviewConceptEnabled);
  const setPreviewConceptEnabled = useSessionStore((s) => s.setPreviewConceptEnabled);
  const sessionUser = useSessionStore((s) => s.sessionUser);

  const [view, setView] = useState<CalendarView>('AGENDA');
  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<'BILL_DEADLINE' | 'ROOM_EVENT'>('BILL_DEADLINE');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formError, setFormError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['calendar', view],
    queryFn: () => fetchCalendarFeed(view),
    enabled: !isPreviewConceptEnabled,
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

  const events = isPreviewConceptEnabled ? CONCEPT_CALENDAR_EVENTS : (query.data ?? null);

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
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-rule)] pb-4">
        <div className="space-y-1">
          <h1>Shared calendar</h1>
          <p className="text-[var(--text-sm)] text-[var(--color-muted)]">
            Duties, bill deadlines, unavailability, and dynamically resolved state holidays.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Calendar view">
          {VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={view === item.id}
              onClick={() => setView(item.id)}
              className={`btn min-h-9 px-3 text-[var(--text-xs)] ${view === item.id ? 'btn--primary' : ''}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {!isPreviewConceptEnabled && query.isLoading ? <LoadingSkeleton rows={4} /> : null}

      {!isPreviewConceptEnabled && query.isError ? (
        <ErrorBanner
          error={query.error}
          onRetry={() => void query.refetch()}
          extraAction={
            <button
              type="button"
              onClick={() => setPreviewConceptEnabled(true)}
              className="btn"
            >
              Preview Room 404 concept
            </button>
          }
        />
      ) : null}

      {!isPreviewConceptEnabled && sessionUser ? (
        <section aria-labelledby="add-event-heading" className="surface-panel p-5 space-y-4">
          <h2 id="add-event-heading">Add reminder or event</h2>
          <form onSubmit={handleAddEvent} noValidate className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="space-y-1">
              <label htmlFor="cal-title" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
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
              <label htmlFor="cal-type" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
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
              <label htmlFor="cal-date" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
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
      ) : null}

      {events ? (
        events.length === 0 ? (
          <EmptyState
            title="No scheduled items in this window"
            description="Duties, rent reminders, and regional holidays will appear here."
          />
        ) : (
          <section className="space-y-3">
            <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
              Active view: {VIEWS.find((v) => v.id === view)?.label}
            </p>
            <ul className="ruled-list m-0 p-0 list-none">
              {events.map((eventItem) => (
                <li key={eventItem.id} className="py-3.5 flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium text-[var(--color-ink)]">{eventItem.title}</p>
                    <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                      <span className="font-mono-num">{eventItem.date}</span>
                      {eventItem.assigneeName ? `, ${eventItem.assigneeName}` : ''}
                      {eventItem.subtitle ? `: ${eventItem.subtitle}` : ''}
                    </p>
                  </div>
                  <span className="text-[var(--text-xs)] font-medium text-[var(--color-ink-2)] shrink-0">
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
