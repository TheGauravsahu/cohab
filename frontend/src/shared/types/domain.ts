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
  readonly swappedFromMemberId?: string;
  readonly swappedFromMemberName?: string;
}

export interface DutyTemplateItem {
  readonly key: string;
  readonly title: string;
  readonly defaultDifficultyPoints: number;
  readonly isBuiltIn: boolean;
}

export interface DutySwapRecord {
  readonly id: string;
  readonly assignmentId: string | null;
  readonly dutyTitle: string;
  readonly difficultyPoints: number;
  readonly debtorMemberId: string;
  readonly debtorMemberName: string;
  readonly creditorMemberId: string;
  readonly creditorMemberName: string;
  readonly status: 'OPEN' | 'SETTLED';
  readonly createdAt: string;
  readonly settledAt?: string;
}

export interface DutySwapsResponse {
  readonly openDues: readonly DutySwapRecord[];
  readonly history: readonly DutySwapRecord[];
}

export interface DutySwapRequestItem {
  readonly id: string;
  readonly requesterMemberId: string;
  readonly requesterName: string;
  readonly targetMemberId: string;
  readonly targetName: string;
  readonly dutyTitle: string;
  readonly createdAt: string;
  readonly direction: 'INCOMING' | 'OUTGOING';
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
