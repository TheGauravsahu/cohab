import { ArrowLeftRight, Check, WifiOff, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AvatarCircle } from '@/shared/components/AvatarBadge';
import { ButtonSpinner, EmptyState } from '@/shared/components/StateFeedback';
import { useOnlineStatus } from '@/shared/hooks/use-online-status';
import type {
  DutyAssignmentItem,
  DutySwapRecord,
  RoomMemberSummary,
} from '@/shared/types/domain';

function normalizeDutyTitle(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

interface SwapDutyDialogProps {
  readonly duty: DutyAssignmentItem;
  readonly members: readonly RoomMemberSummary[];
  readonly openDues: readonly DutySwapRecord[];
  readonly initialTargetMemberId?: string;
  readonly isPending: boolean;
  readonly onClose: () => void;
  readonly onConfirm: (targetMemberId: string) => void;
}

export function SwapDutyDialog({
  duty,
  members,
  openDues,
  initialTargetMemberId,
  isPending,
  onClose,
  onConfirm,
}: SwapDutyDialogProps) {
  const isOnline = useOnlineStatus();

  const candidates = useMemo(
    () => members.filter((m) => m.isActive && m.id !== duty.assignedMemberId),
    [members, duty.assignedMemberId],
  );

  const [selectedMemberId, setSelectedMemberId] = useState<string>(() => {
    if (initialTargetMemberId && candidates.some((c) => c.id === initialTargetMemberId)) {
      return initialTargetMemberId;
    }
    return candidates[0]?.id ?? '';
  });

  useEffect(() => {
    if (initialTargetMemberId && candidates.some((c) => c.id === initialTargetMemberId)) {
      setSelectedMemberId(initialTargetMemberId);
      return;
    }
    if (!candidates.some((c) => c.id === selectedMemberId)) {
      setSelectedMemberId(candidates[0]?.id ?? '');
    }
  }, [candidates, initialTargetMemberId, selectedMemberId]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isPending) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPending, onClose]);

  const normalizedTitle = normalizeDutyTitle(duty.title);

  const reverseDueCountByMember = useMemo(() => {
    const counts = new Map<string, number>();
    for (const due of openDues) {
      if (
        due.status === 'OPEN' &&
        due.creditorMemberId === duty.assignedMemberId &&
        normalizeDutyTitle(due.dutyTitle) === normalizedTitle
      ) {
        counts.set(due.debtorMemberId, (counts.get(due.debtorMemberId) ?? 0) + 1);
      }
    }
    return counts;
  }, [openDues, duty.assignedMemberId, normalizedTitle]);

  const selectedMember = candidates.find((c) => c.id === selectedMemberId) ?? null;
  const selectedDueCount = selectedMember
    ? (reverseDueCountByMember.get(selectedMember.id) ?? 0)
    : 0;

  return createPortal(
    <div
      className="dialog-backdrop fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
      onClick={() => {
        if (!isPending) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="swap-duty-dialog-title"
        className="dialog-panel surface-card w-full max-w-md rounded-[var(--radius-card)] p-5 space-y-4 max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h2 id="swap-duty-dialog-title" className="text-[var(--text-section)] font-semibold">
              Request duty swap
            </h2>
            <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
              Ask a roommate to take over{' '}
              <span className="font-semibold text-[var(--color-ink)]">{duty.title}</span> (
              {duty.assignedDate}, {duty.difficultyPoints} pts).
            </p>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            aria-label="Close swap dialog"
            className="icon-circle-btn size-9 shrink-0"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {!isOnline ? (
          <div
            role="alert"
            className="rounded-[var(--radius-entry)] bg-[var(--color-error-soft)] text-[var(--color-error)] px-3.5 py-2.5 text-[var(--text-xs)] flex items-center gap-2"
          >
            <WifiOff className="size-4 shrink-0" aria-hidden="true" />
            <span>You are offline. Reconnect to swap a duty.</span>
          </div>
        ) : null}

        {candidates.length === 0 ? (
          <EmptyState
            title="No other active roommates"
            description="Add another roommate to your room before swapping duties."
          />
        ) : (
          <div className="space-y-2" role="radiogroup" aria-label="Select roommate to swap with">
            {candidates.map((member, index) => {
              const isSelected = member.id === selectedMemberId;
              const owedCount = reverseDueCountByMember.get(member.id) ?? 0;

              return (
                <button
                  key={member.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={isPending}
                  onClick={() => setSelectedMemberId(member.id)}
                  className={`w-full text-left list-card p-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    isSelected
                      ? 'ring-2 ring-[var(--color-accent)] bg-[var(--color-paper-3)]'
                      : 'hover:bg-[var(--color-paper-3)]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarCircle name={member.displayName} index={index} size="sm" selected={isSelected} />
                    <div className="min-w-0">
                      <p className="text-[var(--text-sm)] font-semibold text-[var(--color-ink)] truncate">
                        {member.displayName}
                      </p>
                      <p className="text-[var(--text-xs)] text-[var(--color-muted)] truncate">
                        @{member.username}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {owedCount > 0 ? (
                      <span className="px-2.5 py-1 rounded-full bg-[var(--color-green-soft)] text-[var(--color-green)] text-[11px] font-semibold">
                        Owes {owedCount}× · settles
                      </span>
                    ) : null}
                    <span
                      className={`size-5 rounded-full border inline-flex items-center justify-center ${
                        isSelected
                          ? 'bg-[var(--color-accent)] border-[var(--color-accent)] text-[var(--color-accent-ink)]'
                          : 'border-[var(--color-rule)] bg-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      {isSelected ? <Check className="size-3" /> : null}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {selectedMember ? (
          <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
            The selected roommate must accept before the assignment changes.
            {selectedDueCount > 0
              ? ` If accepted, this may settle one matching "${duty.title}" duty due.`
              : ` If accepted, ${duty.assignedMemberName} will owe ${selectedMember.displayName} 1× "${duty.title}" to swap back anytime.`}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            className="btn"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!isOnline || !selectedMember || isPending}
            onClick={() => {
              if (selectedMember) {
                onConfirm(selectedMember.id);
              }
            }}
            className="btn btn--primary"
          >
            {isPending ? (
              <ButtonSpinner label="Sending request..." />
            ) : (
              <>
                <ArrowLeftRight className="size-4" aria-hidden="true" />
                <span>
                  {selectedMember ? `Request from ${selectedMember.displayName}` : 'Request swap'}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
