import { describe, expect, it } from 'vitest';
import { normalizeDutyTitle, resolveSwapDueAction } from '../domain/swap-engine.js';

describe('duty swap engine', () => {
  it('normalizes duty titles consistently', () => {
    expect(normalizeDutyTitle('  Fill   Water  ')).toBe('fill water');
  });

  it('creates a new open due when no reverse due exists', () => {
    const result = resolveSwapDueAction({
      currentAssigneeId: 'prince',
      targetMemberId: 'rahul',
      dutyTitle: 'Fill Water',
      openDues: [],
    });

    expect(result).toEqual({
      kind: 'CREATE_NEW_DUE',
      debtorMemberId: 'prince',
      creditorMemberId: 'rahul',
      dutyTitleKey: 'fill water',
    });
  });

  it('settles the oldest matching reverse due when swapping the same duty back', () => {
    const result = resolveSwapDueAction({
      currentAssigneeId: 'rahul',
      targetMemberId: 'prince',
      dutyTitle: '  fill  water ',
      openDues: [
        {
          id: 'due-other-duty',
          debtorMemberId: 'prince',
          creditorMemberId: 'rahul',
          dutyTitleKey: 'garbage',
        },
        {
          id: 'due-1',
          debtorMemberId: 'prince',
          creditorMemberId: 'rahul',
          dutyTitleKey: 'fill water',
        },
        {
          id: 'due-2',
          debtorMemberId: 'prince',
          creditorMemberId: 'rahul',
          dutyTitleKey: 'fill water',
        },
      ],
    });

    expect(result).toEqual({
      kind: 'SETTLE_EXISTING_DUE',
      settledDueId: 'due-1',
    });
  });

  it('rejects swapping a duty to the same member', () => {
    expect(() =>
      resolveSwapDueAction({
        currentAssigneeId: 'prince',
        targetMemberId: 'prince',
        dutyTitle: 'Fill Water',
        openDues: [],
      }),
    ).toThrow('Cannot swap a duty with the same member.');
  });
});
