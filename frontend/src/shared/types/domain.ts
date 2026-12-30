export type RoomRole = 'ROOM_HEAD' | 'MEMBER';

export type Paise = number;

export type SplitMethod = 'EQUAL' | 'UNEQUAL' | 'PERCENTAGE' | 'EXACT';

export interface RoomMemberSummary {
  readonly id: string;
  readonly displayName: string;
  readonly username: string;
  readonly role: RoomRole;
  readonly isActive: boolean;
}

export interface RoomSummary {
  readonly id: string;
  readonly name: string;
  readonly stateCode: string;
  readonly memberCount: number;
  readonly monthlyExpensesPaise: Paise;
  readonly pendingDutiesCount: number;
  readonly pendingRequestsCount: number;
}

export interface MemberBalanceSummary {
  readonly memberId: string;
  readonly displayName: string;
  readonly paidPaise: Paise;
  readonly sharePaise: Paise;
  readonly netBalancePaise: Paise;
}

export interface SuggestedSettlement {
  readonly id: string;
  readonly fromMemberId: string;
  readonly fromName: string;
  readonly toMemberId: string;
  readonly toName: string;
  readonly amountPaise: Paise;
}

export interface ExpenseRecord {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly amountPaise: Paise;
  readonly paidByNames: readonly string[];
  readonly participantNames: readonly string[];
  readonly splitMethod: SplitMethod;
  readonly occurredAt: string;
  readonly notes?: string;
}

export type DutyStatus = 'PENDING' | 'COMPLETED';

export interface DutyAssignmentItem {
  readonly id: string;
  readonly title: string;
  readonly assignedMemberId: string;
  readonly assignedMemberName: string;
  readonly assignedDate: string;
  readonly difficultyPoints: number;
  readonly status: DutyStatus;
}

export interface CalendarEventItem {
  readonly id: string;
  readonly date: string;
  readonly title: string;
  readonly kind: 'DUTY' | 'HOLIDAY' | 'BILL_DEADLINE' | 'ROOM_EVENT' | 'UNAVAILABILITY';
  readonly assigneeName?: string;
  readonly subtitle?: string;
}

export interface ActivityLogItem {
  readonly id: string;
  readonly timestampLabel: string;
  readonly summary: string;
}
