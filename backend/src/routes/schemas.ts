import { z } from '@hono/zod-openapi';

export const ErrorResponseSchema = z
  .object({
    error: z.object({
      code: z.string(),
      message: z.string(),
    }),
  })
  .openapi('ErrorResponse');

export const HealthResponseSchema = z
  .object({
    status: z.string(),
    service: z.string(),
    database: z.enum(['connected', 'not_configured', 'error']),
    timestamp: z.string(),
  })
  .openapi('HealthResponse');

export const SessionUserSchema = z
  .object({
    memberId: z.string().uuid(),
    displayName: z.string(),
    username: z.string(),
    role: z.enum(['ROOM_HEAD', 'MEMBER']),
    roomId: z.string().uuid(),
    roomName: z.string(),
  })
  .openapi('SessionUser');

export const RegisterHeadBodySchema = z
  .object({
    roomName: z.string().trim().min(2).max(80).openapi({ example: 'Room 404' }),
    stateCode: z.string().trim().min(2).max(8).openapi({ example: 'MH' }),
    displayName: z.string().trim().min(2).max(60).openapi({ example: 'Alex' }),
    username: z.string().trim().min(2).max(40).openapi({ example: 'alex' }),
    password: z.string().min(8).max(128),
  })
  .openapi('RegisterHeadRequest');

export const LoginBodySchema = z
  .object({
    username: z.string().trim().min(2).max(40).openapi({ example: 'alex' }),
    password: z.string().min(6).max(128),
  })
  .openapi('LoginRequest');

export const SuperAdminLoginBodySchema = z
  .object({
    username: z.string().trim().min(2).max(40),
    password: z.string().min(12).max(128),
  })
  .openapi('SuperAdminLoginRequest');

export const SuperAdminRecordSchema = z.record(z.string(), z.unknown());

export const SuperAdminTableSchema = z
  .object({
    name: z.string(),
    label: z.string(),
    primaryKey: z.string(),
    fields: z.array(z.string()),
    editableFields: z.array(z.string()),
    canCreateRows: z.boolean(),
    requiredOnCreate: z.array(z.string()),
    canDeleteRows: z.boolean(),
    canReset: z.boolean(),
    readOnlyReason: z.string().optional(),
  })
  .openapi('SuperAdminTable');

export const SuperAdminRowsPageSchema = z
  .object({
    rows: z.array(SuperAdminRecordSchema),
    nextCursor: z.string().optional(),
  })
  .openapi('SuperAdminRowsPage');

export const SuperAdminResetPreviewSchema = z
  .object({
    table: z.string(),
    rowCount: z.number().int().nonnegative(),
    fingerprint: z.string(),
    confirmationPhrase: z.string(),
    auditId: z.string().uuid(),
  })
  .openapi('SuperAdminResetPreview');

export const ChangePasswordBodySchema = z
  .object({
    currentPassword: z.string().min(6).max(128),
    newPassword: z.string().min(8).max(128),
  })
  .openapi('ChangePasswordRequest');

export const RoomSummarySchema = z
  .object({
    id: z.string().uuid(),
    name: z.string(),
    stateCode: z.string(),
    memberCount: z.number().int(),
    monthlyExpensesPaise: z.number().int(),
    pendingDutiesCount: z.number().int(),
    pendingRequestsCount: z.number().int(),
  })
  .openapi('RoomSummary');

export const MemberBalanceSchema = z
  .object({
    memberId: z.string().uuid(),
    displayName: z.string(),
    paidPaise: z.number().int(),
    sharePaise: z.number().int(),
    netBalancePaise: z.number().int(),
  })
  .openapi('MemberBalance');

export const DutyAssignmentSchema = z
  .object({
    id: z.string().uuid(),
    title: z.string(),
    assignedMemberId: z.string().uuid(),
    assignedMemberName: z.string(),
    assignedDate: z.string(),
    difficultyPoints: z.number().int(),
    status: z.enum(['PENDING', 'COMPLETED']),
    swappedFromMemberId: z.string().uuid().optional(),
    swappedFromMemberName: z.string().optional(),
  })
  .openapi('DutyAssignment');

export const RoomMemberSchema = z
  .object({
    id: z.string().uuid(),
    displayName: z.string(),
    username: z.string(),
    role: z.enum(['ROOM_HEAD', 'MEMBER']),
    isActive: z.boolean(),
  })
  .openapi('RoomMember');

export const ActivityLogSchema = z
  .object({
    id: z.string().uuid(),
    timestampLabel: z.string(),
    summary: z.string(),
  })
  .openapi('ActivityLog');

export const DashboardResponseSchema = z
  .object({
    room: RoomSummarySchema,
    selfBalance: MemberBalanceSchema,
    todayDuties: z.array(DutyAssignmentSchema),
  })
  .openapi('DashboardResponse');

export const RoomOverviewResponseSchema = z
  .object({
    room: RoomSummarySchema,
    members: z.array(RoomMemberSchema),
    activity: z.array(ActivityLogSchema),
  })
  .openapi('RoomOverviewResponse');

export const AddMemberBodySchema = z
  .object({
    displayName: z.string().trim().min(2).max(60).openapi({ example: 'Rahul' }),
    username: z.string().trim().min(2).max(40).openapi({ example: 'rahul' }),
    password: z.string().min(6).max(128),
  })
  .openapi('AddMemberRequest');

export const ExpenseItemSchema = z
  .object({
    id: z.string().uuid(),
    title: z.string(),
    category: z.string(),
    amountPaise: z.number().int(),
    paidByNames: z.array(z.string()),
    participantNames: z.array(z.string()),
    splitMethod: z.enum(['EQUAL', 'UNEQUAL', 'PERCENTAGE', 'EXACT']),
    occurredAt: z.string(),
    notes: z.string().optional(),
  })
  .openapi('ExpenseItem');

export const SuggestedSettlementSchema = z
  .object({
    id: z.string(),
    fromMemberId: z.string().uuid(),
    fromName: z.string(),
    toMemberId: z.string().uuid(),
    toName: z.string(),
    amountPaise: z.number().int(),
  })
  .openapi('SuggestedSettlement');

export const ExpensesOverviewResponseSchema = z
  .object({
    expenses: z.array(ExpenseItemSchema),
    balances: z.array(MemberBalanceSchema),
    suggestedSettlements: z.array(SuggestedSettlementSchema),
  })
  .openapi('ExpensesOverviewResponse');

export const CreateExpenseBodySchema = z
  .object({
    title: z.string().trim().min(2).max(120).openapi({ example: 'Milk and groceries' }),
    amountPaise: z.number().int().positive().openapi({ example: 48000 }),
    categoryName: z.string().trim().min(1).max(60).openapi({ example: 'Milk and groceries' }),
    paidByMemberId: z.string().uuid(),
    participantIds: z.array(z.string().uuid()).min(1),
    participantSplits: z
      .array(
        z.object({
          memberId: z.string().uuid(),
          value: z.number().nonnegative().optional(),
        }),
      )
      .optional(),
    splitMethod: z.enum(['EQUAL', 'UNEQUAL', 'PERCENTAGE', 'EXACT']).default('EQUAL'),
    occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).openapi({ example: '2026-09-14' }),
    notes: z.string().max(500).optional(),
    idempotencyKey: z.string().min(8).max(120),
  })
  .openapi('CreateExpenseRequest');

export const RecordSettlementBodySchema = z
  .object({
    fromMemberId: z.string().uuid(),
    toMemberId: z.string().uuid(),
    amountPaise: z.number().int().positive().openapi({ example: 100000 }),
    billingMonth: z.string().regex(/^\d{4}-\d{2}$/).openapi({ example: '2026-09' }),
    idempotencyKey: z.string().min(8).max(120),
  })
  .openapi('RecordSettlementRequest');

export const CreateDutyBodySchema = z
  .object({
    title: z.string().trim().min(2).max(80).openapi({ example: 'Fill drinking water' }),
    assignedMemberId: z.string().uuid(),
    assignedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).openapi({ example: '2026-09-14' }),
    difficultyPoints: z.number().int().min(1).max(10).default(1),
  })
  .openapi('CreateDutyRequest');

export const DutyTemplateSchema = z
  .object({
    key: z.string(),
    title: z.string(),
    defaultDifficultyPoints: z.number().int().min(1).max(10),
    isBuiltIn: z.boolean(),
  })
  .openapi('DutyTemplate');

export const AutoAssignDutiesBodySchema = z
  .object({
    templateKey: z.string().trim().min(1).max(100),
    month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be a valid YYYY-MM value.')
      .openapi({ example: '2026-09' }),
  })
  .openapi('AutoAssignDutiesRequest');

export const RequestDutySwapBodySchema = z
  .object({
    targetMemberId: z.string().uuid(),
    idempotencyKey: z.string().min(8).max(120),
  })
  .openapi('RequestDutySwapRequest');

export const RespondDutySwapBodySchema = z
  .object({
    decision: z.enum(['ACCEPT', 'DECLINE']),
  })
  .openapi('RespondDutySwapRequest');

export const DutySwapRequestSchema = z
  .object({
    id: z.string().uuid(),
    requesterMemberId: z.string().uuid(),
    requesterName: z.string(),
    targetMemberId: z.string().uuid(),
    targetName: z.string(),
    dutyTitle: z.string(),
    createdAt: z.string(),
    direction: z.enum(['INCOMING', 'OUTGOING']),
  })
  .openapi('DutySwapRequest');

export const ReassignDutyBodySchema = z
  .object({
    targetMemberId: z.string().uuid(),
  })
  .openapi('ReassignDutyRequest');

export const ExemptMemberFromDutiesBodySchema = z
  .object({
    memberId: z.string().uuid(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .refine((value) => value.startDate <= value.endDate, {
    message: 'End date must be on or after start date.',
    path: ['endDate'],
  })
  .openapi('ExemptMemberFromDutiesRequest');

export const DutySwapRecordSchema = z
  .object({
    id: z.string().uuid(),
    assignmentId: z.string().uuid().nullable(),
    dutyTitle: z.string(),
    difficultyPoints: z.number().int(),
    debtorMemberId: z.string().uuid(),
    debtorMemberName: z.string(),
    creditorMemberId: z.string().uuid(),
    creditorMemberName: z.string(),
    status: z.enum(['OPEN', 'SETTLED']),
    createdAt: z.string(),
    settledAt: z.string().optional(),
  })
  .openapi('DutySwapRecord');

export const DutySwapsResponseSchema = z
  .object({
    openDues: z.array(DutySwapRecordSchema),
    history: z.array(DutySwapRecordSchema),
  })
  .openapi('DutySwapsResponse');

export const CalendarEventSchema = z
  .object({
    id: z.string(),
    date: z.string(),
    title: z.string(),
    kind: z.enum(['DUTY', 'HOLIDAY', 'BILL_DEADLINE', 'ROOM_EVENT', 'UNAVAILABILITY']),
    assigneeName: z.string().optional(),
    subtitle: z.string().optional(),
  })
  .openapi('CalendarEvent');

export const CreateCalendarEventBodySchema = z
  .object({
    title: z.string().trim().min(2).max(100).openapi({ example: 'Rent payment deadline' }),
    eventType: z.enum(['BILL_DEADLINE', 'ROOM_EVENT']),
    eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).openapi({ example: '2026-09-15' }),
    subtitle: z.string().max(200).optional(),
  })
  .openapi('CreateCalendarEventRequest');
