import type {
  ActivityLogItem,
  CalendarEventItem,
  DutyAssignmentItem,
  ExpenseRecord,
  MemberBalanceSummary,
  RoomMemberSummary,
  RoomSummary,
  SuggestedSettlement,
} from '@/shared/types/domain';

/**
 * Sample Room 404 data drawn directly from docs/product/vision.md & docs/product/requirements.md.
 * Used ONLY when the user explicitly toggles "Preview Room 404" before the backend API is connected.
 */
export const CONCEPT_ROOM_SUMMARY: RoomSummary = {
  id: 'concept-room-404',
  name: 'Room 404',
  stateCode: 'MH',
  memberCount: 4,
  monthlyExpensesPaise: 1200000,
  pendingDutiesCount: 5,
  pendingRequestsCount: 2,
};

export const CONCEPT_MEMBERS: readonly RoomMemberSummary[] = [
  { id: 'm-alex', displayName: 'Alex', username: 'alex', role: 'ROOM_HEAD', isActive: true },
  { id: 'm-rahul', displayName: 'Rahul', username: 'rahul', role: 'MEMBER', isActive: true },
  { id: 'm-rohit', displayName: 'Rohit', username: 'rohit', role: 'MEMBER', isActive: true },
  { id: 'm-vivek', displayName: 'Vivek', username: 'vivek', role: 'MEMBER', isActive: true },
];

export const CONCEPT_BALANCES: readonly MemberBalanceSummary[] = [
  { memberId: 'm-alex', displayName: 'Alex', paidPaise: 500000, sharePaise: 300000, netBalancePaise: 200000 },
  { memberId: 'm-rahul', displayName: 'Rahul', paidPaise: 300000, sharePaise: 300000, netBalancePaise: 0 },
  { memberId: 'm-rohit', displayName: 'Rohit', paidPaise: 200000, sharePaise: 300000, netBalancePaise: -100000 },
  { memberId: 'm-vivek', displayName: 'Vivek', paidPaise: 200000, sharePaise: 300000, netBalancePaise: -100000 },
];

export const CONCEPT_SETTLEMENTS: readonly SuggestedSettlement[] = [
  {
    id: 's-1',
    fromMemberId: 'm-rohit',
    fromName: 'Rohit',
    toMemberId: 'm-alex',
    toName: 'Alex',
    amountPaise: 100000,
  },
  {
    id: 's-2',
    fromMemberId: 'm-vivek',
    fromName: 'Vivek',
    toMemberId: 'm-alex',
    toName: 'Alex',
    amountPaise: 100000,
  },
];

export const CONCEPT_EXPENSES: readonly ExpenseRecord[] = [
  {
    id: 'exp-1',
    title: 'Milk and groceries',
    category: 'Milk and groceries',
    amountPaise: 48000,
    paidByNames: ['Alex'],
    participantNames: ['Alex', 'Rahul', 'Rohit', 'Vivek'],
    splitMethod: 'EQUAL',
    occurredAt: '2026-09-14',
    notes: 'Weekly dairy and essentials',
  },
  {
    id: 'exp-2',
    title: 'Wi-Fi fiber renewal',
    category: 'Wi-Fi',
    amountPaise: 99900,
    paidByNames: ['Rahul'],
    participantNames: ['Alex', 'Rahul', 'Rohit', 'Vivek'],
    splitMethod: 'EQUAL',
    occurredAt: '2026-09-10',
  },
  {
    id: 'exp-3',
    title: 'Electricity bill',
    category: 'Electricity',
    amountPaise: 240000,
    paidByNames: ['Alex'],
    participantNames: ['Alex', 'Rahul', 'Rohit', 'Vivek'],
    splitMethod: 'EQUAL',
    occurredAt: '2026-09-05',
  },
];

export const CONCEPT_DUTIES: readonly DutyAssignmentItem[] = [
  {
    id: 'd-1',
    title: 'Fill drinking water',
    assignedMemberId: 'm-alex',
    assignedMemberName: 'Alex',
    assignedDate: '2026-09-14',
    difficultyPoints: 1,
    status: 'PENDING',
  },
  {
    id: 'd-2',
    title: 'Prepare dinner',
    assignedMemberId: 'm-rahul',
    assignedMemberName: 'Rahul',
    assignedDate: '2026-09-14',
    difficultyPoints: 4,
    status: 'PENDING',
  },
  {
    id: 'd-3',
    title: 'Clean room',
    assignedMemberId: 'm-rohit',
    assignedMemberName: 'Rohit',
    assignedDate: '2026-09-15',
    difficultyPoints: 3,
    status: 'PENDING',
  },
  {
    id: 'd-4',
    title: 'Wash utensils',
    assignedMemberId: 'm-vivek',
    assignedMemberName: 'Vivek',
    assignedDate: '2026-09-15',
    difficultyPoints: 2,
    status: 'COMPLETED',
  },
];

export const CONCEPT_CALENDAR_EVENTS: readonly CalendarEventItem[] = [
  {
    id: 'cal-1',
    date: '2026-09-14',
    title: 'Fill drinking water',
    kind: 'DUTY',
    assigneeName: 'Alex',
  },
  {
    id: 'cal-2',
    date: '2026-09-14',
    title: 'Prepare dinner',
    kind: 'DUTY',
    assigneeName: 'Rahul',
  },
  {
    id: 'cal-3',
    date: '2026-09-14',
    title: 'Ganesh Chaturthi (sample state holiday)',
    kind: 'HOLIDAY',
    subtitle: 'Resolved dynamically by HolidayProvider when backend connects',
  },
  {
    id: 'cal-4',
    date: '2026-09-15',
    title: 'Rent payment deadline',
    kind: 'BILL_DEADLINE',
    subtitle: 'Monthly recurring reminder',
  },
];

export const CONCEPT_ACTIVITY: readonly ActivityLogItem[] = [
  { id: 'a-1', timestampLabel: '10:30 AM', summary: 'Alex added ₹480 expense (Milk and groceries)' },
  { id: 'a-2', timestampLabel: '11:15 AM', summary: 'Rahul requested a duty swap with Rohit' },
  { id: 'a-3', timestampLabel: '11:20 AM', summary: 'Rohit accepted the swap' },
  { id: 'a-4', timestampLabel: '02:45 PM', summary: 'Vivek completed room cleaning' },
  { id: 'a-5', timestampLabel: '05:10 PM', summary: 'Head added a new recurring duty' },
];
