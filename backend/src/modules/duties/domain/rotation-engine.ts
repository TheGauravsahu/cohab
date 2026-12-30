export interface RotationMember {
  readonly id: string;
  readonly displayName: string;
}

export interface PlannedAssignment {
  readonly assignedMemberId: string;
  readonly assignedMemberName: string;
  readonly assignedDate: string;
}

export interface MemberUnavailableRange {
  readonly memberId: string;
  readonly startDate: string;
  readonly endDate: string;
}

export interface AssignmentToRedistribute {
  readonly id: string;
  readonly assignedDate: string;
}

export type RedistributionResult =
  | {
      readonly kind: 'ASSIGNED';
      readonly assignments: readonly {
        readonly assignmentId: string;
        readonly assignedMemberId: string;
        readonly assignedMemberName: string;
      }[];
    }
  | { readonly kind: 'NO_ELIGIBLE_MEMBER'; readonly assignedDate: string };

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isUnavailable(
  memberId: string,
  date: string,
  unavailableRanges: readonly MemberUnavailableRange[],
): boolean {
  return unavailableRanges.some(
    (range) =>
      range.memberId === memberId && range.startDate <= date && date <= range.endDate,
  );
}

/**
 * Deterministically distributes daily assignments for a target YYYY-MM month
 * as equally as possible across active members, skipping already-assigned dates.
 */
export function buildMonthlySchedule(params: {
  readonly month: string; // YYYY-MM
  readonly todayIsoDate: string; // YYYY-MM-DD
  readonly members: readonly RotationMember[];
  readonly existingDatesForTask: readonly string[];
  readonly unavailableRanges?: readonly MemberUnavailableRange[];
}): readonly PlannedAssignment[] {
  if (!/^\d{4}-\d{2}$/.test(params.month)) {
    throw new Error('Month must be in YYYY-MM format.');
  }
  const monthNumber = Number(params.month.slice(5, 7));
  if (monthNumber < 1 || monthNumber > 12) {
    throw new Error('Month must be a valid calendar month.');
  }
  if (params.members.length === 0) {
    throw new Error('At least one active roommate is required.');
  }

  const currentMonth = params.todayIsoDate.slice(0, 7);
  if (params.month < currentMonth) {
    throw new Error('Cannot auto-assign duties for a past month.');
  }

  const [yearStr, monthStr] = params.month.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const totalDays = getDaysInMonth(year, month);
  const startDay = params.month === currentMonth ? Number(params.todayIsoDate.slice(8, 10)) : 1;

  const existingSet = new Set(params.existingDatesForTask);
  const plan: PlannedAssignment[] = [];
  const assignmentCountByMember = new Map(params.members.map((member) => [member.id, 0]));
  let nextMemberIndex = 0;

  for (let day = startDay; day <= totalDays; day += 1) {
    const dateStr = `${params.month}-${String(day).padStart(2, '0')}`;
    if (existingSet.has(dateStr)) {
      continue;
    }

    const eligibleIndexes = params.members
      .map((member, index) => ({ member, index }))
      .filter(
        ({ member }) =>
          !isUnavailable(member.id, dateStr, params.unavailableRanges ?? []),
      );
    if (eligibleIndexes.length === 0) {
      continue;
    }

    const minimumCount = Math.min(
      ...eligibleIndexes.map(
        ({ member }) => assignmentCountByMember.get(member.id) ?? 0,
      ),
    );
    let selected: (typeof eligibleIndexes)[number] | undefined;
    for (let offset = 0; offset < params.members.length; offset += 1) {
      const index = (nextMemberIndex + offset) % params.members.length;
      selected = eligibleIndexes.find(
        ({ member, index: eligibleIndex }) =>
          eligibleIndex === index &&
          (assignmentCountByMember.get(member.id) ?? 0) === minimumCount,
      );
      if (selected) {
        break;
      }
    }
    if (!selected) {
      throw new Error('Unable to assign a roommate for this date.');
    }
    const member = selected.member;
    plan.push({
      assignedMemberId: member.id,
      assignedMemberName: member.displayName,
      assignedDate: dateStr,
    });
    assignmentCountByMember.set(
      member.id,
      (assignmentCountByMember.get(member.id) ?? 0) + 1,
    );
    nextMemberIndex = (selected.index + 1) % params.members.length;
  }

  return plan;
}

export function redistributeAssignments(params: {
  readonly assignments: readonly AssignmentToRedistribute[];
  readonly members: readonly RotationMember[];
  readonly unavailableRanges: readonly MemberUnavailableRange[];
  readonly excludedMemberId: string;
}): RedistributionResult {
  const assignmentCountByMember = new Map(params.members.map((member) => [member.id, 0]));
  const planned: {
    assignmentId: string;
    assignedMemberId: string;
    assignedMemberName: string;
  }[] = [];
  let nextMemberIndex = 0;
  const sortedAssignments = [...params.assignments].sort(
    (left, right) =>
      left.assignedDate.localeCompare(right.assignedDate) || left.id.localeCompare(right.id),
  );

  for (const assignment of sortedAssignments) {
    const eligibleIndexes = params.members
      .map((member, index) => ({ member, index }))
      .filter(
        ({ member }) =>
          member.id !== params.excludedMemberId &&
          !isUnavailable(member.id, assignment.assignedDate, params.unavailableRanges),
      );
    if (eligibleIndexes.length === 0) {
      return { kind: 'NO_ELIGIBLE_MEMBER', assignedDate: assignment.assignedDate };
    }

    const minimumCount = Math.min(
      ...eligibleIndexes.map(
        ({ member }) => assignmentCountByMember.get(member.id) ?? 0,
      ),
    );
    let selected: (typeof eligibleIndexes)[number] | undefined;
    for (let offset = 0; offset < params.members.length; offset += 1) {
      const index = (nextMemberIndex + offset) % params.members.length;
      selected = eligibleIndexes.find(
        ({ member, index: eligibleIndex }) =>
          eligibleIndex === index &&
          (assignmentCountByMember.get(member.id) ?? 0) === minimumCount,
      );
      if (selected) {
        break;
      }
    }
    if (!selected) {
      return { kind: 'NO_ELIGIBLE_MEMBER', assignedDate: assignment.assignedDate };
    }

    planned.push({
      assignmentId: assignment.id,
      assignedMemberId: selected.member.id,
      assignedMemberName: selected.member.displayName,
    });
    assignmentCountByMember.set(
      selected.member.id,
      (assignmentCountByMember.get(selected.member.id) ?? 0) + 1,
    );
    nextMemberIndex = (selected.index + 1) % params.members.length;
  }

  return { kind: 'ASSIGNED', assignments: planned };
}
