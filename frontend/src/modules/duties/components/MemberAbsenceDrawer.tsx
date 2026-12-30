import { CalendarDays, ChevronDown, Plane, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ButtonSpinner, EmptyState } from '@/shared/components/StateFeedback';
import type { RoomMemberSummary } from '@/shared/types/domain';

function getLocalDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

interface MemberAbsenceDrawerProps {
  readonly members: readonly RoomMemberSummary[];
  readonly isPending: boolean;
  readonly onClose: () => void;
  readonly onConfirm: (memberId: string, startDate: string, endDate: string) => void;
}

export function MemberAbsenceDrawer({
  members,
  isPending,
  onClose,
  onConfirm,
}: MemberAbsenceDrawerProps) {
  const activeMembers = members.filter((member) => member.isActive);
  const [memberId, setMemberId] = useState(activeMembers[0]?.id ?? '');
  const [startDate, setStartDate] = useState(getLocalDate);
  const [endDate, setEndDate] = useState(() => addDays(getLocalDate(), 9));

  useEffect(() => {
    if (!activeMembers.some((member) => member.id === memberId)) {
      setMemberId(activeMembers[0]?.id ?? '');
    }
  }, [activeMembers, memberId]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isPending) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPending, onClose]);

  return createPortal(
    <div
      className="dialog-backdrop fixed inset-0 z-[var(--z-modal)] flex items-end justify-center bg-black/45 backdrop-blur-xs"
      onClick={() => {
        if (!isPending) {
          onClose();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="member-absence-title"
        className="drawer-panel surface-card w-full max-w-2xl rounded-t-[var(--radius-card)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-5 max-h-[85vh] overflow-y-auto"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-[var(--color-rule)]" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 id="member-absence-title" className="text-[var(--text-section)] font-semibold">
              Exempt roommate from duties
            </h2>
            <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
              Pending duties in this inclusive date range will be shared among other active roommates.
              Completed duties and swap history stay unchanged.
            </p>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            aria-label="Close roommate exemption drawer"
            className="icon-circle-btn size-9 shrink-0"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {activeMembers.length === 0 ? (
          <EmptyState
            title="No active roommates"
            description="An active roommate is required to set a duty exemption."
          />
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (memberId && startDate && endDate >= startDate) {
                onConfirm(memberId, startDate, endDate);
              }
            }}
          >
            <div className="space-y-1.5">
              <label htmlFor="exempt-member" className="block text-[var(--text-xs)] font-semibold">
                Roommate
              </label>
              <div className="relative">
                <select
                  id="exempt-member"
                  value={memberId}
                  onChange={(event) => setMemberId(event.target.value)}
                  className="field-input field-input--pill appearance-none"
                  required
                >
                  {activeMembers.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.displayName}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="size-4 text-[var(--color-muted)] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="exempt-start-date" className="block text-[var(--text-xs)] font-semibold">
                  First day away
                </label>
                <div className="relative">
                  <CalendarDays
                    className="size-4 text-[var(--color-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="exempt-start-date"
                    type="date"
                    value={startDate}
                    onChange={(event) => {
                      const nextStartDate = event.target.value;
                      setStartDate(nextStartDate);
                      if (nextStartDate && endDate < nextStartDate) {
                        setEndDate(nextStartDate);
                      }
                    }}
                    className="field-input field-input--pill field-input--with-icon"
                    required
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="exempt-end-date" className="block text-[var(--text-xs)] font-semibold">
                  Last day away
                </label>
                <div className="relative">
                  <CalendarDays
                    className="size-4 text-[var(--color-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="exempt-end-date"
                    type="date"
                    min={startDate}
                    value={endDate}
                    onChange={(event) => setEndDate(event.target.value)}
                    className="field-input field-input--pill field-input--with-icon"
                    required
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button type="button" disabled={isPending} onClick={onClose} className="btn">
                Cancel
              </button>
              <button
                type="submit"
                disabled={!memberId || !startDate || !endDate || endDate < startDate || isPending}
                className="btn btn--primary"
              >
                {isPending ? (
                  <ButtonSpinner label="Applying exemption..." />
                ) : (
                  <>
                    <Plane className="size-4" aria-hidden="true" />
                    <span>Redistribute duties</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>,
    document.body,
  );
}
