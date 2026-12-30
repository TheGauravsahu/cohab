import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const rooms = pgTable('rooms', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  countryCode: text('country_code').notNull().default('IN'),
  stateCode: text('state_code').notNull().default('MH'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const roomSettings = pgTable('room_settings', {
  roomId: uuid('room_id')
    .primaryKey()
    .references(() => rooms.id, { onDelete: 'cascade' }),
  currencyCode: text('currency_code').notNull().default('INR'),
  closingDay: integer('closing_day').notNull().default(1),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const roomMembers = pgTable(
  'room_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    role: text('role').$type<'ROOM_HEAD' | 'MEMBER'>().notNull(),
    isActive: boolean('is_active').notNull().default(true),
    joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
    leftAt: timestamp('left_at', { withTimezone: true }),
  },
  (table) => [
    index('room_members_room_active_idx').on(table.roomId, table.isActive),
    check('room_members_role_check', sql`${table.role} IN ('ROOM_HEAD', 'MEMBER')`),
  ],
);

export const memberCredentials = pgTable(
  'member_credentials',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    roomMemberId: uuid('room_member_id')
      .notNull()
      .references(() => roomMembers.id, { onDelete: 'cascade' }),
    username: text('username').notNull(),
    passwordHash: text('password_hash').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('member_credentials_username_uidx').on(table.username),
    uniqueIndex('member_credentials_member_uidx').on(table.roomMemberId),
    index('member_credentials_room_idx').on(table.roomId),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    roomMemberId: uuid('room_member_id')
      .notNull()
      .references(() => roomMembers.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('sessions_token_hash_uidx').on(table.tokenHash),
    index('sessions_room_member_idx').on(table.roomId, table.roomMemberId),
  ],
);

export const platformAdmins = pgTable(
  'platform_admins',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    username: text('username').notNull(),
    passwordHash: text('password_hash').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('platform_admins_username_uidx').on(table.username)],
);

export const platformAdminSessions = pgTable(
  'platform_admin_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    adminId: uuid('admin_id')
      .notNull()
      .references(() => platformAdmins.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('platform_admin_sessions_token_uidx').on(table.tokenHash),
    index('platform_admin_sessions_admin_idx').on(table.adminId),
  ],
);

export const platformAdminAuditLogs = pgTable(
  'platform_admin_audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    adminId: uuid('admin_id')
      .references(() => platformAdmins.id, { onDelete: 'restrict' }),
    actionType: text('action_type').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id').notNull(),
    roomId: uuid('room_id').references(() => rooms.id, { onDelete: 'set null' }),
    detailsJson: jsonb('details_json').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('platform_admin_audit_room_created_idx').on(table.roomId, table.createdAt),
    index('platform_admin_audit_created_idx').on(table.createdAt),
  ],
);

export const expenseCategories = pgTable(
  'expense_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    isSystem: boolean('is_system').notNull().default(false),
  },
  (table) => [
    uniqueIndex('expense_categories_room_name_uidx').on(table.roomId, table.name),
  ],
);

export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => expenseCategories.id),
    title: text('title').notNull(),
    amountPaise: bigint('amount_paise', { mode: 'number' }).notNull(),
    splitMethod: text('split_method')
      .$type<'EQUAL' | 'UNEQUAL' | 'PERCENTAGE' | 'EXACT'>()
      .notNull(),
    occurredAt: text('occurred_at').notNull(), // YYYY-MM-DD
    billingMonth: text('billing_month').notNull(), // YYYY-MM
    notes: text('notes'),
    receiptKey: text('receipt_key'),
    isArchived: boolean('is_archived').notNull().default(false),
    idempotencyKey: text('idempotency_key').notNull(),
    createdByMemberId: uuid('created_by_member_id')
      .notNull()
      .references(() => roomMembers.id),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('expenses_room_idempotency_uidx').on(table.roomId, table.idempotencyKey),
    index('expenses_room_month_idx').on(table.roomId, table.billingMonth, table.occurredAt),
    index('expenses_category_idx').on(table.categoryId),
    check('expenses_amount_positive_check', sql`${table.amountPaise} > 0`),
  ],
);

export const expensePayers = pgTable(
  'expense_payers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    expenseId: uuid('expense_id')
      .notNull()
      .references(() => expenses.id, { onDelete: 'cascade' }),
    roomMemberId: uuid('room_member_id')
      .notNull()
      .references(() => roomMembers.id),
    paidPaise: bigint('paid_paise', { mode: 'number' }).notNull(),
  },
  (table) => [
    index('expense_payers_room_expense_idx').on(table.roomId, table.expenseId),
    index('expense_payers_member_idx').on(table.roomMemberId),
    check('expense_payers_paid_positive_check', sql`${table.paidPaise} > 0`),
  ],
);

export const expenseSplits = pgTable(
  'expense_splits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    expenseId: uuid('expense_id')
      .notNull()
      .references(() => expenses.id, { onDelete: 'cascade' }),
    roomMemberId: uuid('room_member_id')
      .notNull()
      .references(() => roomMembers.id),
    sharePaise: bigint('share_paise', { mode: 'number' }).notNull(),
  },
  (table) => [
    index('expense_splits_room_expense_idx').on(table.roomId, table.expenseId),
    index('expense_splits_member_idx').on(table.roomMemberId),
    check('expense_splits_share_non_negative_check', sql`${table.sharePaise} >= 0`),
  ],
);

export const settlements = pgTable(
  'settlements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    fromMemberId: uuid('from_member_id')
      .notNull()
      .references(() => roomMembers.id),
    toMemberId: uuid('to_member_id')
      .notNull()
      .references(() => roomMembers.id),
    amountPaise: bigint('amount_paise', { mode: 'number' }).notNull(),
    billingMonth: text('billing_month').notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    settledAt: timestamp('settled_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('settlements_room_idempotency_uidx').on(table.roomId, table.idempotencyKey),
    index('settlements_room_month_idx').on(table.roomId, table.billingMonth),
    check('settlements_amount_positive_check', sql`${table.amountPaise} > 0`),
    check('settlements_distinct_members_check', sql`${table.fromMemberId} <> ${table.toMemberId}`),
  ],
);

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    difficultyPoints: integer('difficulty_points').notNull().default(1),
    isActive: boolean('is_active').notNull().default(true),
  },
  (table) => [
    index('tasks_room_active_idx').on(table.roomId, table.isActive),
    check('tasks_difficulty_positive_check', sql`${table.difficultyPoints} > 0`),
  ],
);

export const taskAssignments = pgTable(
  'task_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    assignedMemberId: uuid('assigned_member_id')
      .notNull()
      .references(() => roomMembers.id),
    assignedDate: text('assigned_date').notNull(), // YYYY-MM-DD
    difficultyPoints: integer('difficulty_points').notNull().default(1),
    status: text('status')
      .$type<'PENDING' | 'COMPLETED' | 'REASSIGNED' | 'CANCELLED'>()
      .notNull()
      .default('PENDING'),
    swappedFromMemberId: uuid('swapped_from_member_id').references(() => roomMembers.id),
    swappedAt: timestamp('swapped_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
  },
  (table) => [
    index('task_assignments_room_date_idx').on(table.roomId, table.assignedDate, table.status),
    index('task_assignments_member_idx').on(table.assignedMemberId),
  ],
);

export const taskSwapRequests = pgTable(
  'task_swap_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    requesterAssignmentId: uuid('requester_assignment_id')
      .references(() => taskAssignments.id, { onDelete: 'set null' }),
    targetAssignmentId: uuid('target_assignment_id')
      .references(() => taskAssignments.id, { onDelete: 'set null' }),
    requesterMemberId: uuid('requester_member_id')
      .notNull()
      .references(() => roomMembers.id),
    targetMemberId: uuid('target_member_id')
      .notNull()
      .references(() => roomMembers.id),
    status: text('status')
      .$type<'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED'>()
      .notNull()
      .default('PENDING'),
    idempotencyKey: text('idempotency_key').notNull(),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('task_swap_room_idempotency_uidx').on(table.roomId, table.idempotencyKey),
    index('task_swap_room_status_idx').on(table.roomId, table.status),
  ],
);

export const dutySwaps = pgTable(
  'duty_swaps',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    assignmentId: uuid('assignment_id')
      .references(() => taskAssignments.id, { onDelete: 'set null' }),
    dutyTitle: text('duty_title').notNull(),
    dutyTitleKey: text('duty_title_key').notNull(),
    difficultyPoints: integer('difficulty_points').notNull().default(1),
    debtorMemberId: uuid('debtor_member_id')
      .notNull()
      .references(() => roomMembers.id),
    creditorMemberId: uuid('creditor_member_id')
      .notNull()
      .references(() => roomMembers.id),
    status: text('status').$type<'OPEN' | 'SETTLED'>().notNull().default('OPEN'),
    settledAssignmentId: uuid('settled_assignment_id').references(() => taskAssignments.id, {
      onDelete: 'set null',
    }),
    settledAt: timestamp('settled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('duty_swaps_room_status_idx').on(table.roomId, table.status),
    index('duty_swaps_room_lookup_idx').on(
      table.roomId,
      table.debtorMemberId,
      table.creditorMemberId,
      table.dutyTitleKey,
      table.status,
    ),
    check('duty_swaps_distinct_members_check', sql`${table.debtorMemberId} <> ${table.creditorMemberId}`),
  ],
);

export const memberAvailability = pgTable(
  'member_availability',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    roomMemberId: uuid('room_member_id')
      .notNull()
      .references(() => roomMembers.id, { onDelete: 'cascade' }),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    privateNote: text('private_note'),
  },
  (table) => [
    index('member_availability_room_dates_idx').on(table.roomId, table.startDate, table.endDate),
  ],
);

export const calendarEvents = pgTable(
  'calendar_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    eventType: text('event_type').$type<'BILL_DEADLINE' | 'ROOM_EVENT'>().notNull(),
    eventDate: text('event_date').notNull(),
    subtitle: text('subtitle'),
  },
  (table) => [
    index('calendar_events_room_date_idx').on(table.roomId, table.eventDate),
  ],
);

export const holidayCache = pgTable(
  'holiday_cache',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    countryCode: text('country_code').notNull(),
    stateCode: text('state_code').notNull().default('ALL'),
    year: integer('year').notNull(),
    holidayDate: text('holiday_date').notNull(),
    name: text('name').notNull(),
    holidayType: text('holiday_type').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('holiday_cache_lookup_idx').on(table.countryCode, table.stateCode, table.year),
  ],
);

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    actorMemberId: uuid('actor_member_id').references(() => roomMembers.id),
    actionType: text('action_type').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    summary: text('summary').notNull(),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('activity_logs_room_created_idx').on(table.roomId, table.createdAt),
  ],
);
