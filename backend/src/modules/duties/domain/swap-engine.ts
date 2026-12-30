export interface OpenSwapDue {
  readonly id: string;
  readonly debtorMemberId: string;
  readonly creditorMemberId: string;
  readonly dutyTitleKey: string;
}

export type SwapDueResolution =
  | {
      readonly kind: 'SETTLE_EXISTING_DUE';
      readonly settledDueId: string;
    }
  | {
      readonly kind: 'CREATE_NEW_DUE';
      readonly debtorMemberId: string;
      readonly creditorMemberId: string;
      readonly dutyTitleKey: string;
    };

/**
 * Normalizes a duty title so swaps of the same chore match regardless of casing or extra spaces.
 */
export function normalizeDutyTitle(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Determines whether swapping an assignment from `currentAssigneeId` to `targetMemberId`
 * settles an existing reverse swap due or creates a new open due.
 */
export function resolveSwapDueAction(params: {
  readonly currentAssigneeId: string;
  readonly targetMemberId: string;
  readonly dutyTitle: string;
  readonly openDues: readonly OpenSwapDue[];
}): SwapDueResolution {
  if (params.currentAssigneeId === params.targetMemberId) {
    throw new Error('Cannot swap a duty with the same member.');
  }

  const dutyTitleKey = normalizeDutyTitle(params.dutyTitle);
  const matchingReverseDue = params.openDues.find(
    (due) =>
      due.debtorMemberId === params.targetMemberId &&
      due.creditorMemberId === params.currentAssigneeId &&
      due.dutyTitleKey === dutyTitleKey,
  );

  if (matchingReverseDue) {
    return {
      kind: 'SETTLE_EXISTING_DUE',
      settledDueId: matchingReverseDue.id,
    };
  }

  return {
    kind: 'CREATE_NEW_DUE',
    debtorMemberId: params.currentAssigneeId,
    creditorMemberId: params.targetMemberId,
    dutyTitleKey,
  };
}
