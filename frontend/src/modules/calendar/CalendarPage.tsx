import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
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
import { triggerHaptic } from '@/shared/utils/haptics';

type CalendarView = 'MONTHLY' | 'WEEKLY' | 'DAILY' | 'YEARLY' | 'AGENDA';

const VIEWS: readonly { readonly id: CalendarView; readonly label: string }[] = [
  { id: 'MONTHLY', label: 'Monthly' },
  { id: 'WEEKLY', label: 'Weekly' },
  { id: 'DAILY', label: 'Daily' },
  { id: 'YEARLY', label: 'Yearly' },
  { id: 'AGENDA', label: 'Agenda' },
];

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const WEEKDAYS_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const KIND_LABELS: Record<CalendarEventItem['kind'], string> = {
  DUTY: 'Duty',
  HOLIDAY: 'Festival / Holiday',
  BILL_DEADLINE: 'Bill due',
  ROOM_EVENT: 'Room event',
  UNAVAILABILITY: 'Unavailable',
};

const KIND_PILL_CLASSES: Record<CalendarEventItem['kind'], string> = {
  DUTY: 'bg-[var(--color-mint-1)] text-[var(--color-mint-ink)]',
  HOLIDAY: 'bg-[var(--color-peach-soft)] text-[var(--color-ink)]',
  BILL_DEADLINE: 'bg-[var(--color-sky-soft)] text-[var(--color-ink)]',
  ROOM_EVENT: 'bg-[var(--color-sand-soft)] text-[var(--color-ink)]',
  UNAVAILABILITY: 'bg-[var(--color-paper-3)] text-[var(--color-muted)]',
};

const CreateEventSchema = z.object({
  title: z.string().trim().min(2, 'Enter an event or bill title.'),
  eventType: z.enum(['BILL_DEADLINE', 'ROOM_EVENT']),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date.'),
  subtitle: z.string().max(200).optional(),
});

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
}

function getMondayStart(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function buildMonthGrid(year: number, monthIndex: number): readonly {
  readonly iso: string;
  readonly dayNumber: number;
  readonly inCurrentMonth: boolean;
}[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startDay = getMondayStart(firstOfMonth);
  const cells: { iso: string; dayNumber: number; inCurrentMonth: boolean }[] = [];

  for (let i = 0; i < 42; i += 1) {
    const cellDate = new Date(
      startDay.getFullYear(),
      startDay.getMonth(),
      startDay.getDate() + i,
    );
    cells.push({
      iso: toIsoDate(cellDate),
      dayNumber: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndex,
    });
  }
  return cells;
}

function formatReadableDate(iso: string): string {
  const parsed = parseIsoDate(iso);
  return parsed.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function CalendarPage() {
  const queryClient = useQueryClient();
  const todayIso = useMemo(() => toIsoDate(new Date()), []);

  const [view, setView] = useState<CalendarView>('MONTHLY');
  const [selectedDate, setSelectedDate] = useState<string>(() => todayIso);
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());

  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<'BILL_DEADLINE' | 'ROOM_EVENT'>('BILL_DEADLINE');
  const [eventDate, setEventDate] = useState(() => todayIso);
  const [formError, setFormError] = useState<string | null>(null);

  const selectedYear = cursorDate.getFullYear();

  const query = useQuery({
    queryKey: ['calendar', view, selectedYear],
    queryFn: () => fetchCalendarFeed(view, selectedYear),
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: createCalendarEvent,
    onSuccess: () => {
      triggerHaptic('success');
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

  const events = query.data ?? [];

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const item of events) {
      const existing = map.get(item.date);
      if (existing) {
        existing.push(item);
      } else {
        map.set(item.date, [item]);
      }
    }
    return map;
  }, [events]);

  const monthCells = useMemo(
    () => buildMonthGrid(cursorDate.getFullYear(), cursorDate.getMonth()),
    [cursorDate],
  );

  const weekDays = useMemo(() => {
    const start = getMondayStart(cursorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      return {
        iso: toIsoDate(d),
        label: WEEKDAYS[i]!,
        dayNumber: d.getDate(),
        monthShort: MONTHS[d.getMonth()]!.slice(0, 3),
      };
    });
  }, [cursorDate]);

  const selectedDayEvents = useMemo(
    () => eventsByDate.get(selectedDate) ?? [],
    [eventsByDate, selectedDate],
  );

  const shiftPeriod = (direction: -1 | 1) => {
    triggerHaptic('light');
    setCursorDate((prev) => {
      if (view === 'YEARLY') {
        return new Date(prev.getFullYear() + direction, prev.getMonth(), 1);
      }
      if (view === 'WEEKLY') {
        const next = new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + direction * 7);
        setSelectedDate(toIsoDate(next));
        return next;
      }
      if (view === 'DAILY') {
        const current = parseIsoDate(selectedDate);
        const next = new Date(
          current.getFullYear(),
          current.getMonth(),
          current.getDate() + direction,
        );
        setSelectedDate(toIsoDate(next));
        return next;
      }
      return new Date(prev.getFullYear(), prev.getMonth() + direction, 1);
    });
  };

  const jumpToToday = () => {
    triggerHaptic('light');
    const now = new Date();
    const iso = toIsoDate(now);
    setCursorDate(now);
    setSelectedDate(iso);
    setEventDate(iso);
  };

  const selectDay = (iso: string) => {
    triggerHaptic('light');
    setSelectedDate(iso);
    setEventDate(iso);
  };

  const periodHeading = useMemo(() => {
    if (view === 'YEARLY') {
      return String(cursorDate.getFullYear());
    }
    if (view === 'WEEKLY' && weekDays.length === 7) {
      const first = weekDays[0]!;
      const last = weekDays[6]!;
      return `${first.dayNumber} ${first.monthShort} - ${last.dayNumber} ${last.monthShort} ${cursorDate.getFullYear()}`;
    }
    if (view === 'DAILY') {
      return formatReadableDate(selectedDate);
    }
    return `${MONTHS[cursorDate.getMonth()]} ${cursorDate.getFullYear()}`;
  }, [cursorDate, selectedDate, view, weekDays]);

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
    <div className="space-y-7">
      <header className="space-y-4">
        <div className="space-y-1.5">
          <h1>Calendar</h1>

        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label="Calendar view">
          {VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={view === item.id}
              onClick={() => {
                triggerHaptic('light');
                setView(item.id);
              }}
              className={`btn btn--compact ${view === item.id ? 'btn--primary' : ''}`}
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

      {view !== 'AGENDA' ? (
        <section className="surface-card p-4 sm:p-5 space-y-5" aria-label="Room calendar schedule">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[var(--text-lg)] font-semibold tracking-[-0.02em]">
              {periodHeading}
            </h2>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={jumpToToday}
                className="btn btn--compact"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                className="icon-circle-btn"
                aria-label="Previous period"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                className="icon-circle-btn"
                aria-label="Next period"
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-[11px] font-medium">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-mint-1)] text-[var(--color-mint-ink)] px-2.5 py-1">
              Duty
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-peach-soft)] text-[var(--color-ink)] px-2.5 py-1">
              Festival / Holiday
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-sky-soft)] text-[var(--color-ink)] px-2.5 py-1">
              Bill due
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-sand-soft)] text-[var(--color-ink)] px-2.5 py-1">
              Room event
            </span>
          </div>

          {view === 'MONTHLY' ? (
            <div className="space-y-2">
              <div className="grid grid-cols-7 gap-1 text-center">
                {WEEKDAYS.map((day) => (
                  <div
                    key={day}
                    className="py-2 text-[11px] font-semibold text-[var(--color-muted)]"
                  >
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {monthCells.map((cell) => {
                  const dayEvents = eventsByDate.get(cell.iso) ?? [];
                  const isToday = cell.iso === todayIso;
                  const isSelected = cell.iso === selectedDate;

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => selectDay(cell.iso)}
                      aria-label={`${formatReadableDate(cell.iso)}, ${dayEvents.length} events`}
                      aria-pressed={isSelected}
                      className={`min-h-[78px] sm:min-h-[96px] rounded-[var(--radius-tile)] border p-1.5 flex flex-col items-stretch justify-start text-left transition-colors duration-[var(--dur-micro)] cursor-pointer tap-press ${isSelected
                          ? 'border-[var(--color-ink)] bg-[var(--color-paper-3)]'
                          : 'border-[var(--color-rule)] bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)]'
                        } ${!cell.inCurrentMonth ? 'opacity-45' : ''}`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className={`inline-flex items-center justify-center size-6 rounded-full text-[11px] font-semibold font-mono-num ${isToday
                              ? 'cta-surface'
                              : 'text-[var(--color-ink)]'
                            }`}
                        >
                          {cell.dayNumber}
                        </span>
                        {dayEvents.some((e) => e.kind === 'HOLIDAY') ? (
                          <Sparkles
                            className="size-3 text-[var(--color-ink-2)] shrink-0"
                            aria-hidden="true"
                          />
                        ) : null}
                      </div>

                      <div className="space-y-1 overflow-hidden">
                        {dayEvents.slice(0, 2).map((evt) => (
                          <span
                            key={evt.id}
                            className={`block truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-tight ${KIND_PILL_CLASSES[evt.kind]}`}
                          >
                            {evt.title}
                          </span>
                        ))}
                        {dayEvents.length > 2 ? (
                          <span className="block px-1 text-[10px] font-semibold text-[var(--color-muted)]">
                            +{dayEvents.length - 2} more
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {view === 'WEEKLY' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
              {weekDays.map((day) => {
                const dayEvents = eventsByDate.get(day.iso) ?? [];
                const isToday = day.iso === todayIso;
                const isSelected = day.iso === selectedDate;
                return (
                  <button
                    key={day.iso}
                    type="button"
                    onClick={() => selectDay(day.iso)}
                    aria-pressed={isSelected}
                    className={`rounded-[var(--radius-entry)] border p-3 flex flex-col gap-2.5 min-h-[140px] text-left cursor-pointer transition-colors duration-[var(--dur-micro)] tap-press ${isSelected
                        ? 'border-[var(--color-ink)] bg-[var(--color-paper-3)]'
                        : 'border-[var(--color-rule)] bg-[var(--color-paper)] hover:bg-[var(--color-paper-3)]'
                      }`}
                  >
                    <div className="w-full flex items-center justify-between gap-2 pb-2 border-b border-[var(--color-rule)]">
                      <div>
                        <p className="text-[11px] font-semibold text-[var(--color-muted)]">
                          {day.label}
                        </p>
                        <p className="text-[var(--text-sm)] font-bold font-mono-num text-[var(--color-ink)]">
                          {day.dayNumber} {day.monthShort}
                        </p>
                      </div>
                      {isToday ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold cta-surface">
                          Today
                        </span>
                      ) : null}
                    </div>

                    {dayEvents.length === 0 ? (
                      <p className="text-[11px] text-[var(--color-muted)] my-auto">
                        Clear day
                      </p>
                    ) : (
                      <div className="w-full space-y-1.5">
                        {dayEvents.map((evt) => (
                          <div
                            key={evt.id}
                            className={`rounded-[var(--radius-tile)] px-2.5 py-2 space-y-0.5 ${KIND_PILL_CLASSES[evt.kind]}`}
                          >
                            <p className="text-[11px] font-semibold leading-snug">
                              {evt.title}
                            </p>
                            <p className="text-[10px] opacity-80">
                              {evt.assigneeName ?? KIND_LABELS[evt.kind]}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ) : null}

          {view === 'YEARLY' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {MONTHS.map((monthName, monthIdx) => {
                const miniCells = buildMonthGrid(selectedYear, monthIdx);
                const monthPrefix = `${selectedYear}-${String(monthIdx + 1).padStart(2, '0')}`;
                const monthEventsCount = events.filter((e) => e.date.startsWith(monthPrefix)).length;

                return (
                  <div
                    key={monthName}
                    className="rounded-[var(--radius-entry)] border border-[var(--color-rule)] bg-[var(--color-paper)] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          setCursorDate(new Date(selectedYear, monthIdx, 1));
                          setView('MONTHLY');
                        }}
                        className="text-[var(--text-sm)] font-semibold text-[var(--color-ink)] bg-transparent border-0 p-0 cursor-pointer hover:underline"
                      >
                        {monthName}
                      </button>
                      <span className="text-[11px] font-mono-num text-[var(--color-muted)]">
                        {monthEventsCount} events
                      </span>
                    </div>

                    <div className="grid grid-cols-7 gap-0.5 text-center">
                      {WEEKDAYS_SHORT.map((d, i) => (
                        <span key={i} className="text-[10px] text-[var(--color-muted)] py-0.5">
                          {d}
                        </span>
                      ))}
                      {miniCells.map((cell) => {
                        const cellEvents = eventsByDate.get(cell.iso) ?? [];
                        const hasHoliday = cellEvents.some((e) => e.kind === 'HOLIDAY');
                        const hasDutyOrBill = cellEvents.some(
                          (e) => e.kind === 'DUTY' || e.kind === 'BILL_DEADLINE' || e.kind === 'ROOM_EVENT',
                        );
                        const isToday = cell.iso === todayIso;
                        return (
                          <button
                            key={cell.iso}
                            type="button"
                            disabled={!cell.inCurrentMonth}
                            onClick={() => {
                              selectDay(cell.iso);
                              setCursorDate(parseIsoDate(cell.iso));
                              setView('MONTHLY');
                            }}
                            className={`size-6 mx-auto rounded-full text-[10px] font-mono-num border-0 flex items-center justify-center cursor-pointer ${!cell.inCurrentMonth
                                ? 'opacity-20 bg-transparent cursor-default'
                                : isToday
                                  ? 'cta-surface font-bold'
                                  : hasHoliday
                                    ? 'bg-[var(--color-peach-soft)] text-[var(--color-ink)] font-semibold'
                                    : hasDutyOrBill
                                      ? 'bg-[var(--color-mint-1)] text-[var(--color-mint-ink)] font-semibold'
                                      : 'bg-transparent text-[var(--color-ink)] hover:bg-[var(--color-paper-3)]'
                              }`}
                          >
                            {cell.dayNumber}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {view === 'DAILY' ? (
            selectedDayEvents.length === 0 ? (
              <EmptyState
                title={`Nothing scheduled on ${formatReadableDate(selectedDate)}`}
              />
            ) : (
              <ul className="space-y-2.5 m-0 p-0 list-none">
                {selectedDayEvents.map((eventItem) => (
                  <li
                    key={eventItem.id}
                    className="rounded-[var(--radius-entry)] border border-[var(--color-rule)] bg-[var(--color-paper)] p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[var(--text-sm)] font-semibold text-[var(--color-ink)]">
                        {eventItem.title}
                      </p>
                      <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                        {eventItem.assigneeName ? `${eventItem.assigneeName}` : ''}
                        {eventItem.assigneeName && eventItem.subtitle ? ', ' : ''}
                        {eventItem.subtitle ?? ''}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 ${KIND_PILL_CLASSES[eventItem.kind]}`}
                    >
                      {KIND_LABELS[eventItem.kind]}
                    </span>
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </section>
      ) : null}

      {view === 'MONTHLY' || view === 'WEEKLY' ? (
        <section aria-labelledby="selected-day-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="selected-day-heading" className="text-[var(--text-section)] font-semibold">
              {formatReadableDate(selectedDate)}
            </h2>
            <span className="text-[var(--text-xs)] font-mono-num text-[var(--color-muted)]">
              {selectedDayEvents.length} {selectedDayEvents.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          {selectedDayEvents.length === 0 ? (
            <EmptyState
              title="No duties or events on this date"
              description="Tap any highlighted date on the grid or add a reminder below."
            />
          ) : (
            <ul className="space-y-2.5 m-0 p-0 list-none">
              {selectedDayEvents.map((eventItem) => (
                <li
                  key={eventItem.id}
                  className="list-card p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[var(--text-sm)] font-semibold text-[var(--color-ink)]">
                      {eventItem.title}
                    </p>
                    <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                      {eventItem.assigneeName ? `${eventItem.assigneeName}` : ''}
                      {eventItem.assigneeName && eventItem.subtitle ? ', ' : ''}
                      {eventItem.subtitle ?? ''}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 ${KIND_PILL_CLASSES[eventItem.kind]}`}
                  >
                    {KIND_LABELS[eventItem.kind]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {view === 'AGENDA' ? (
        events.length === 0 ? (
          <EmptyState
            title="No scheduled items yet"
            description="Duties, rent reminders, and Indian festivals will appear here."
          />
        ) : (
          <section className="space-y-3" aria-label="Upcoming schedule agenda">
            <h2 className="text-[var(--text-section)] font-semibold">Upcoming agenda</h2>
            <ul className="space-y-2.5 m-0 p-0 list-none mt-4">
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
                    <div className="min-w-0 space-y-0.5">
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
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 ${KIND_PILL_CLASSES[eventItem.kind]}`}
                  >
                    {KIND_LABELS[eventItem.kind]}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )
      ) : null}

      <section aria-labelledby="add-event-heading" className="surface-card p-5 space-y-4">
        <div className="space-y-1">
          <h2 id="add-event-heading" className="text-[var(--text-section)] font-semibold">
            Add reminder or event
          </h2>
        </div>

        <form onSubmit={handleAddEvent} noValidate className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
          <div className="space-y-1.5">
            <label htmlFor="cal-title" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
              Title
            </label>
            <input
              id="cal-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Rent payment deadline"
              className="field-input field-input--pill"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="cal-type" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
              Type
            </label>
            <div className="relative">
              <select
                id="cal-type"
                value={eventType}
                onChange={(e) => setEventType(e.target.value as 'BILL_DEADLINE' | 'ROOM_EVENT')}
                className="field-input field-input--pill appearance-none"
              >
                <option value="BILL_DEADLINE">Bill deadline</option>
                <option value="ROOM_EVENT">Room event</option>
              </select>
              <ChevronDown
                className="size-4 text-[var(--color-muted)] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="cal-date" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
              Date
            </label>
            <input
              id="cal-date"
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="field-input field-input--pill font-mono-num"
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
    </div>
  );
}
