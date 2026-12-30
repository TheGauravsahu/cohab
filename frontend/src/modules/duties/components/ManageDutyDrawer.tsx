import { ChevronDown, Trash2, UserRoundCog, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ButtonSpinner, EmptyState } from '@/shared/components/StateFeedback';
import type { DutyAssignmentItem, RoomMemberSummary } from '@/shared/types/domain';

interface ManageDutyDrawerProps {
  readonly duty: DutyAssignmentItem;
  readonly members: readonly RoomMemberSummary[];
  readonly isSaving: boolean;
  readonly isRemoving: boolean;
  readonly onClose: () => void;
  readonly onReassign: (targetMemberId: string) => void;
  readonly onRemove: () => void;
}

export function ManageDutyDrawer({
  duty,
  members,
  isSaving,
  isRemoving,
  onClose,
  onReassign,
  onRemove,
}: ManageDutyDrawerProps) {
  const candidates = members.filter(
    (member) => member.isActive && member.id !== duty.assignedMemberId,
  );
  const [targetMemberId, setTargetMemberId] = useState(candidates[0]?.id ?? '');
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const isPending = isSaving || isRemoving;

  useEffect(() => {
    if (!candidates.some((member) => member.id === targetMemberId)) {
      setTargetMemberId(candidates[0]?.id ?? '');
    }
  }, [candidates, targetMemberId]);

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
        aria-labelledby="manage-duty-title"
        className="drawer-panel surface-card w-full max-w-2xl rounded-t-[var(--radius-card)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-5 max-h-[85vh] overflow-y-auto"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-[var(--color-rule)]" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 id="manage-duty-title" className="text-[var(--text-section)] font-semibold">
              Manage duty
            </h2>
            <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
              {duty.title} · {duty.assignedDate} · currently assigned to {duty.assignedMemberName}
            </p>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            aria-label="Close duty management drawer"
            className="icon-circle-btn size-9 shrink-0"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {candidates.length === 0 ? (
          <EmptyState
            title="No other active roommates"
            description="Add another active roommate before changing this assignee."
          />
        ) : (
          <div className="space-y-1.5">
            <label htmlFor="duty-new-assignee" className="block text-[var(--text-xs)] font-semibold">
              Change assignee
            </label>
            <div className="relative">
              <select
                id="duty-new-assignee"
                value={targetMemberId}
                onChange={(event) => setTargetMemberId(event.target.value)}
                className="field-input field-input--pill appearance-none"
                disabled={isPending}
              >
                {candidates.map((member) => (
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
        )}

        {confirmRemoval ? (
          <div
            role="alert"
            className="rounded-[var(--radius-entry)] bg-[var(--color-error-soft)] p-3.5 space-y-3"
          >
            <p className="text-[var(--text-sm)] text-[var(--color-ink)]">
              Remove this pending duty from the schedule? Its audit and swap history will be kept.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirmRemoval(false)}
                className="btn btn--compact"
              >
                Keep duty
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={onRemove}
                className="btn btn--compact border-[var(--color-error)] text-[var(--color-error)]"
              >
                {isRemoving ? <ButtonSpinner label="Removing..." /> : 'Remove duty'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2">
            <button
              type="button"
              disabled={isPending}
              onClick={() => setConfirmRemoval(true)}
              className="btn btn--compact"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              <span>Remove duty</span>
            </button>
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <button type="button" disabled={isPending} onClick={onClose} className="btn">
                Cancel
              </button>
              <button
                type="button"
                disabled={!targetMemberId || isPending || candidates.length === 0}
                onClick={() => onReassign(targetMemberId)}
                className="btn btn--primary"
              >
                {isSaving ? (
                  <ButtonSpinner label="Saving..." />
                ) : (
                  <>
                    <UserRoundCog className="size-4" aria-hidden="true" />
                    <span>Save assignee</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>,
    document.body,
  );
}
