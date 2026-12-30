import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { requireDb } from '../../../infrastructure/database/client.js';
import {
  platformAdmins,
  platformAdminAuditLogs,
  roomMembers,
} from '../../../infrastructure/database/schema.js';
import {
  AppError,
  createBusinessRuleError,
  createConflictError,
} from '../../../shared/types/errors.js';
import { verifyPassword } from '../../auth/domain/password.js';
import type { SuperAdminIdentity } from './admin-auth-service.js';

type AdminFieldKind = 'string' | 'integer' | 'boolean' | 'uuid' | 'date' | 'enum';

interface AdminField {
  readonly kind: AdminFieldKind;
  readonly maxLength?: number;
  readonly min?: number;
  readonly max?: number;
  readonly nullable?: boolean;
  readonly values?: readonly string[];
}

interface AdminTableDefinition {
  readonly table: string;
  readonly label: string;
  readonly primaryKey: string;
  readonly fields: readonly string[];
  readonly editable: Readonly<Record<string, AdminField>>;
  readonly canCreateRows: boolean;
  readonly requiredOnCreate: readonly string[];
  readonly canDeleteRows: boolean;
  readonly canReset: boolean;
  readonly readOnlyReason?: string;
}

const uuidField: AdminField = { kind: 'uuid' };
const textField = (maxLength: number): AdminField => ({ kind: 'string', maxLength });
const integerField = (min: number, max: number): AdminField => ({ kind: 'integer', min, max });
const dateField: AdminField = { kind: 'date' };
const booleanField: AdminField = { kind: 'boolean' };

const ADMIN_TABLES: readonly AdminTableDefinition[] = [
  {
    table: 'rooms',
    label: 'Rooms',
    primaryKey: 'id',
    fields: ['id', 'name', 'country_code', 'state_code', 'created_at', 'updated_at'],
    editable: {
      name: textField(80),
      country_code: textField(2),
      state_code: textField(8),
    },
    canCreateRows: true,
    requiredOnCreate: ['name', 'country_code', 'state_code'],
    canDeleteRows: false,
    canReset: false,
  },
  {
    table: 'room_settings',
    label: 'Room settings',
    primaryKey: 'room_id',
    fields: ['room_id', 'currency_code', 'closing_day', 'timezone', 'updated_at'],
    editable: {
      currency_code: textField(3),
      closing_day: integerField(1, 31),
      timezone: textField(80),
    },
    canCreateRows: false,
    requiredOnCreate: [],
    canDeleteRows: false,
    canReset: false,
  },
  {
    table: 'room_members',
    label: 'Room members',
    primaryKey: 'id',
    fields: ['id', 'room_id', 'display_name', 'role', 'is_active', 'joined_at', 'left_at'],
    editable: {
      display_name: textField(60),
    },
    canCreateRows: false,
    requiredOnCreate: [],
    canDeleteRows: false,
    canReset: false,
  },
  {
    table: 'expense_categories',
    label: 'Expense categories',
    primaryKey: 'id',
    fields: ['id', 'room_id', 'name', 'is_system'],
    editable: {
      room_id: uuidField,
      name: textField(60),
      is_system: booleanField,
    },
    canCreateRows: true,
    requiredOnCreate: ['room_id', 'name'],
    canDeleteRows: false,
    canReset: false,
  },
  {
    table: 'expenses',
    label: 'Expenses',
    primaryKey: 'id',
    fields: [
      'id',
      'room_id',
      'category_id',
      'title',
      'amount_paise',
      'split_method',
      'occurred_at',
      'billing_month',
      'is_archived',
      'created_at',
    ],
    editable: {},
    canCreateRows: false,
    requiredOnCreate: [],
    canDeleteRows: false,
    canReset: false,
    readOnlyReason: 'Expense changes must preserve payer/split integrity and use the expense domain service.',
  },
  {
    table: 'expense_payers',
    label: 'Expense payers',
    primaryKey: 'id',
    fields: ['id', 'room_id', 'expense_id', 'room_member_id', 'paid_paise'],
    editable: {},
    canCreateRows: false,
    requiredOnCreate: [],
    canDeleteRows: false,
    canReset: false,
    readOnlyReason: 'Payer rows are part of the immutable expense split calculation.',
  },
  {
    table: 'expense_splits',
    label: 'Expense splits',
    primaryKey: 'id',
    fields: ['id', 'room_id', 'expense_id', 'room_member_id', 'share_paise'],
    editable: {},
    canCreateRows: false,
    requiredOnCreate: [],
    canDeleteRows: false,
    canReset: false,
    readOnlyReason: 'Split rows are part of the immutable expense split calculation.',
  },
  {
    table: 'settlements',
    label: 'Settlements',
    primaryKey: 'id',
    fields: [
      'id',
      'room_id',
      'from_member_id',
      'to_member_id',
      'amount_paise',
      'billing_month',
      'settled_at',
    ],
    editable: {},
    canCreateRows: false,
    requiredOnCreate: [],
    canDeleteRows: false,
    canReset: false,
    readOnlyReason: 'Financial settlement history is immutable and must use the settlement domain service.',
  },
  {
    table: 'tasks',
    label: 'Duty tasks',
    primaryKey: 'id',
    fields: ['id', 'room_id', 'title', 'difficulty_points', 'is_active'],
    editable: {
      room_id: uuidField,
      title: textField(80),
      difficulty_points: integerField(1, 10),
      is_active: booleanField,
    },
    canCreateRows: true,
    requiredOnCreate: ['room_id', 'title'],
    canDeleteRows: false,
    canReset: false,
    readOnlyReason: 'Tasks with assignments cannot be deleted without removing historical duty records.',
  },
  {
    table: 'task_assignments',
    label: 'Duty assignments',
    primaryKey: 'id',
    fields: [
      'id',
      'room_id',
      'task_id',
      'assigned_member_id',
      'assigned_date',
      'difficulty_points',
      'status',
      'swapped_from_member_id',
      'swapped_at',
      'completed_at',
    ],
    editable: {},
    canCreateRows: false,
    requiredOnCreate: [],
    canDeleteRows: false,
    canReset: true,
    readOnlyReason: 'Use audited duty actions for reassignment/removal; table reset is supported separately.',
  },
  {
    table: 'task_swap_requests',
    label: 'Duty swap requests',
    primaryKey: 'id',
    fields: [
      'id',
      'room_id',
      'requester_assignment_id',
      'target_assignment_id',
      'requester_member_id',
      'target_member_id',
      'status',
      'responded_at',
      'created_at',
    ],
    editable: {},
    canCreateRows: false,
    requiredOnCreate: [],
    canDeleteRows: false,
    canReset: false,
    readOnlyReason: 'Swap requests are participant-authorized history and cannot be changed by table CRUD.',
  },
  {
    table: 'duty_swaps',
    label: 'Duty swap ledger',
    primaryKey: 'id',
    fields: [
      'id',
      'room_id',
      'assignment_id',
      'duty_title',
      'difficulty_points',
      'debtor_member_id',
      'creditor_member_id',
      'status',
      'settled_assignment_id',
      'settled_at',
      'created_at',
    ],
    editable: {},
    canCreateRows: false,
    requiredOnCreate: [],
    canDeleteRows: false,
    canReset: false,
    readOnlyReason: 'Swap due and settlement history is retained and cannot be mutated through the generic console.',
  },
  {
    table: 'member_availability',
    label: 'Member availability',
    primaryKey: 'id',
    fields: ['id', 'room_id', 'room_member_id', 'start_date', 'end_date'],
    editable: {
      room_id: uuidField,
      room_member_id: uuidField,
      start_date: dateField,
      end_date: dateField,
    },
    canCreateRows: true,
    requiredOnCreate: ['room_id', 'room_member_id', 'start_date', 'end_date'],
    canDeleteRows: true,
    canReset: true,
  },
  {
    table: 'calendar_events',
    label: 'Calendar events',
    primaryKey: 'id',
    fields: ['id', 'room_id', 'title', 'event_type', 'event_date', 'subtitle'],
    editable: {
      room_id: uuidField,
      title: textField(100),
      event_type: { kind: 'enum', values: ['BILL_DEADLINE', 'ROOM_EVENT'] },
      event_date: dateField,
      subtitle: { ...textField(200), nullable: true },
    },
    canCreateRows: true,
    requiredOnCreate: ['room_id', 'title', 'event_type', 'event_date'],
    canDeleteRows: true,
    canReset: true,
  },
  {
    table: 'holiday_cache',
    label: 'Holiday cache',
    primaryKey: 'id',
    fields: ['id', 'country_code', 'state_code', 'year', 'holiday_date', 'name', 'holiday_type', 'fetched_at'],
    editable: {},
    canCreateRows: false,
    requiredOnCreate: [],
    canDeleteRows: false,
    canReset: true,
    readOnlyReason: 'Holiday records are externally sourced; clear the cache to refresh it.',
  },
  {
    table: 'activity_logs',
    label: 'Room activity log',
    primaryKey: 'id',
    fields: ['id', 'room_id', 'actor_member_id', 'action_type', 'entity_type', 'entity_id', 'summary', 'created_at'],
    editable: {},
    canCreateRows: false,
    requiredOnCreate: [],
    canDeleteRows: false,
    canReset: false,
    readOnlyReason: 'Activity history is append-only and cannot be edited or reset.',
  },
];

export interface AdminTableSummary {
  readonly name: string;
  readonly label: string;
  readonly primaryKey: string;
  readonly fields: readonly string[];
  readonly editableFields: readonly string[];
  readonly canCreateRows: boolean;
  readonly requiredOnCreate: readonly string[];
  readonly canDeleteRows: boolean;
  readonly canReset: boolean;
  readonly readOnlyReason?: string;
}

export interface AdminRowsPage {
  readonly rows: readonly Readonly<Record<string, unknown>>[];
  readonly nextCursor?: string;
}

function getTableDefinition(name: string): AdminTableDefinition {
  const definition = ADMIN_TABLES.find((item) => item.table === name);
  if (!definition) {
    throw new AppError({
      code: 'NOT_FOUND',
      message: 'This table is not available in the Super Admin console.',
      httpStatus: 404,
    });
  }
  return definition;
}

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function encodeCursor(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function decodeCursor(cursor: string | undefined): string | null {
  if (!cursor) {
    return null;
  }
  const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
  if (!z.string().uuid().safeParse(decoded).success) {
    throw createBusinessRuleError('Invalid table pagination cursor.');
  }
  return decoded;
}

function validateRecord(
  definition: AdminTableDefinition,
  input: unknown,
  requiredFields: readonly string[],
): Readonly<Record<string, unknown>> {
  const parsed = z.record(z.string(), z.unknown()).safeParse(input);
  if (!parsed.success) {
    throw createBusinessRuleError('Provide a valid record object.');
  }

  const entries = Object.entries(parsed.data);
  if (entries.length === 0) {
    throw createBusinessRuleError('Provide at least one editable field.');
  }
  for (const [name, value] of entries) {
    const field = definition.editable[name];
    if (!field) {
      throw createBusinessRuleError(`Field "${name}" cannot be changed through the console.`);
    }

    const valid = value === null && field.nullable
      ? true
      :
      field.kind === 'string'
        ? typeof value === 'string' && value.length <= (field.maxLength ?? 500)
        : field.kind === 'integer'
          ? typeof value === 'number' &&
            Number.isSafeInteger(value) &&
            value >= (field.min ?? Number.MIN_SAFE_INTEGER) &&
            value <= (field.max ?? Number.MAX_SAFE_INTEGER)
          : field.kind === 'boolean'
            ? typeof value === 'boolean'
            : field.kind === 'uuid'
              ? z.string().uuid().safeParse(value).success
              : field.kind === 'date'
              ? typeof value === 'string' &&
                /^\d{4}-\d{2}-\d{2}$/.test(value) &&
                isValidDateOnly(value)
                : field.values?.includes(String(value)) === true;
    if (!valid) {
      throw createBusinessRuleError(`Invalid value for field "${name}".`);
    }
  }

  for (const field of requiredFields) {
    if (!(field in parsed.data)) {
      throw createBusinessRuleError(`Field "${field}" is required.`);
    }
  }
  return parsed.data;
}

function isValidDateOnly(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function adminAuditValues(input: {
  readonly admin: SuperAdminIdentity;
  readonly actionType: string;
  readonly table: string;
  readonly resourceId: string;
  readonly roomId?: string;
  readonly changedFields?: readonly string[];
  readonly rowCount?: number;
}) {
  return {
    adminId: input.admin.id,
    actionType: input.actionType,
    resourceType: input.table,
    resourceId: input.resourceId,
    roomId: input.roomId ?? null,
    detailsJson: {
      ...(input.changedFields ? { changedFields: [...input.changedFields] } : {}),
      ...(input.rowCount !== undefined ? { rowCount: input.rowCount } : {}),
    },
  };
}

function getStringProperty(record: object, key: string): string | undefined {
  const value = Reflect.get(record, key);
  return typeof value === 'string' ? value : undefined;
}

export function listAdminTables(): readonly AdminTableSummary[] {
  return ADMIN_TABLES.map((definition) => ({
    name: definition.table,
    label: definition.label,
    primaryKey: definition.primaryKey,
    fields: definition.fields,
    editableFields: Object.keys(definition.editable),
    canCreateRows: definition.canCreateRows,
    requiredOnCreate: definition.requiredOnCreate,
    canDeleteRows: definition.canDeleteRows,
    canReset: definition.canReset,
    ...(definition.readOnlyReason ? { readOnlyReason: definition.readOnlyReason } : {}),
  }));
}

export async function listAdminRows(input: {
  readonly table: string;
  readonly limit: number;
  readonly cursor?: string;
}): Promise<AdminRowsPage> {
  const definition = getTableDefinition(input.table);
  const cursorValue = decodeCursor(input.cursor);
  const columns = definition.fields.map(quoteIdentifier).join(', ');
  const tableName = quoteIdentifier(definition.table);
  const primaryKey = quoteIdentifier(definition.primaryKey);
  const query = cursorValue
    ? sql`select ${sql.raw(columns)} from ${sql.raw(tableName)} where ${sql.raw(primaryKey)} > ${cursorValue} order by ${sql.raw(primaryKey)} asc limit ${input.limit + 1}`
    : sql`select ${sql.raw(columns)} from ${sql.raw(tableName)} order by ${sql.raw(primaryKey)} asc limit ${input.limit + 1}`;
  const result = await requireDb().execute(query);
  const selectedRows = result.rows.slice(0, input.limit);
  const lastRow = selectedRows[selectedRows.length - 1];
  const hasMore = result.rows.length > input.limit;
  const lastValue =
    lastRow && typeof lastRow === 'object'
      ? Reflect.get(lastRow, definition.primaryKey)
      : undefined;

  return {
    rows: selectedRows,
    ...(hasMore && typeof lastValue === 'string'
      ? { nextCursor: encodeCursor(lastValue) }
      : {}),
  };
}

export async function createAdminRow(input: {
  readonly admin: SuperAdminIdentity;
  readonly table: string;
  readonly data: unknown;
}): Promise<Readonly<Record<string, unknown>>> {
  const definition = getTableDefinition(input.table);
  if (!definition.canCreateRows) {
    throw createBusinessRuleError('This table is read-only in the Super Admin console.');
  }
  const data = validateRecord(definition, input.data, definition.requiredOnCreate);
  const entries = Object.entries(data);
  const columns = entries.map(([name]) => quoteIdentifier(name)).join(', ');
  const values = sql.join(entries.map(([, value]) => sql`${value}`), sql`, `);
  return requireDb().transaction(async (tx) => {
    const result = await tx.execute(
      sql`insert into ${sql.raw(quoteIdentifier(definition.table))} (${sql.raw(columns)}) values (${values}) returning ${sql.raw(definition.fields.map(quoteIdentifier).join(', '))}`,
    );
    const row = result.rows[0];
    if (!row || typeof row !== 'object') {
      throw new AppError({ code: 'INTERNAL_ERROR', message: 'Unable to create table record.', httpStatus: 500 });
    }
    if (definition.table === 'member_availability') {
      const roomId = getStringProperty(row, 'room_id');
      const memberId = getStringProperty(row, 'room_member_id');
      const [member] = roomId && memberId
        ? await tx
            .select({ id: roomMembers.id })
            .from(roomMembers)
            .where(and(eq(roomMembers.id, memberId), eq(roomMembers.roomId, roomId)))
            .limit(1)
        : [];
      if (!member) {
        throw createBusinessRuleError('Availability member must belong to the selected room.');
      }
    }
    const resourceId = getStringProperty(row, definition.primaryKey);
    if (!resourceId) {
      throw new AppError({ code: 'INTERNAL_ERROR', message: 'Created record is missing its identifier.', httpStatus: 500 });
    }
    await tx.insert(platformAdminAuditLogs).values(
      adminAuditValues({
        admin: input.admin,
        actionType: 'ROW_CREATED',
        table: definition.table,
        resourceId,
        roomId: getStringProperty(row, 'room_id'),
        changedFields: entries.map(([name]) => name),
      }),
    );
    return row;
  });
}

export async function updateAdminRow(input: {
  readonly admin: SuperAdminIdentity;
  readonly table: string;
  readonly id: string;
  readonly data: unknown;
}): Promise<Readonly<Record<string, unknown>>> {
  const definition = getTableDefinition(input.table);
  if (Object.keys(definition.editable).length === 0) {
    throw createBusinessRuleError('This table is read-only in the Super Admin console.');
  }
  const data = validateRecord(definition, input.data, []);
  const assignments = sql.join(
    Object.entries(data).map(
      ([name, value]) => sql`${sql.raw(quoteIdentifier(name))} = ${value}`,
    ),
    sql`, `,
  );
  return requireDb().transaction(async (tx) => {
    const result = await tx.execute(
      sql`update ${sql.raw(quoteIdentifier(definition.table))} set ${assignments} where ${sql.raw(quoteIdentifier(definition.primaryKey))} = ${input.id} returning ${sql.raw(definition.fields.map(quoteIdentifier).join(', '))}`,
    );
    const row = result.rows[0];
    if (!row || typeof row !== 'object') {
      throw new AppError({ code: 'NOT_FOUND', message: 'Table record not found.', httpStatus: 404 });
    }
    if (definition.table === 'member_availability') {
      const roomId = getStringProperty(row, 'room_id');
      const memberId = getStringProperty(row, 'room_member_id');
      const [member] = roomId && memberId
        ? await tx
            .select({ id: roomMembers.id })
            .from(roomMembers)
            .where(and(eq(roomMembers.id, memberId), eq(roomMembers.roomId, roomId)))
            .limit(1)
        : [];
      if (!member) {
        throw createBusinessRuleError('Availability member must belong to the selected room.');
      }
    }
    const resourceId = getStringProperty(row, definition.primaryKey);
    if (!resourceId) {
      throw new AppError({ code: 'INTERNAL_ERROR', message: 'Updated record is missing its identifier.', httpStatus: 500 });
    }
    await tx.insert(platformAdminAuditLogs).values(
      adminAuditValues({
        admin: input.admin,
        actionType: 'ROW_UPDATED',
        table: definition.table,
        resourceId,
        roomId: getStringProperty(row, 'room_id'),
        changedFields: Object.keys(data),
      }),
    );
    return row;
  });
}

export async function deleteAdminRow(input: {
  readonly admin: SuperAdminIdentity;
  readonly table: string;
  readonly id: string;
}): Promise<void> {
  const definition = getTableDefinition(input.table);
  if (!definition.canDeleteRows) {
    throw createBusinessRuleError('Individual record deletion is disabled for this table.');
  }
  await requireDb().transaction(async (tx) => {
    const result = await tx.execute(
      sql`delete from ${sql.raw(quoteIdentifier(definition.table))} where ${sql.raw(quoteIdentifier(definition.primaryKey))} = ${input.id} returning ${sql.raw(quoteIdentifier(definition.primaryKey))}`,
    );
    if (result.rows.length === 0) {
      throw new AppError({ code: 'NOT_FOUND', message: 'Table record not found.', httpStatus: 404 });
    }
    await tx.insert(platformAdminAuditLogs).values(
      adminAuditValues({
        admin: input.admin,
        actionType: 'ROW_DELETED',
        table: definition.table,
        resourceId: input.id,
        rowCount: 1,
      }),
    );
  });
}

export async function previewAdminTableReset(input: {
  readonly table: string;
  readonly admin: SuperAdminIdentity;
}): Promise<{
  readonly table: string;
  readonly rowCount: number;
  readonly fingerprint: string;
  readonly confirmationPhrase: string;
  readonly auditId: string;
}> {
  const definition = getTableDefinition(input.table);
  if (!definition.canReset) {
    throw createBusinessRuleError('This table cannot be reset through the Super Admin console.');
  }
  return requireDb().transaction(async (tx) => {
    const result = await tx.execute(
      sql`select count(*)::int as row_count, md5(coalesce(string_agg(${sql.raw(quoteIdentifier(definition.primaryKey))}::text, ',' order by ${sql.raw(quoteIdentifier(definition.primaryKey))}), '')) as fingerprint from ${sql.raw(quoteIdentifier(definition.table))}`,
    );
    const rowCountValue = result.rows[0] && typeof result.rows[0] === 'object'
      ? Reflect.get(result.rows[0], 'row_count')
      : undefined;
    const fingerprint = result.rows[0] && typeof result.rows[0] === 'object'
      ? Reflect.get(result.rows[0], 'fingerprint')
      : undefined;
    const rowCount = typeof rowCountValue === 'number' ? rowCountValue : Number(rowCountValue);
    if (!Number.isSafeInteger(rowCount) || typeof fingerprint !== 'string') {
      throw new AppError({ code: 'INTERNAL_ERROR', message: 'Unable to count table rows for reset preview.', httpStatus: 500 });
    }
    const [audit] = await tx
      .insert(platformAdminAuditLogs)
      .values({
        adminId: input.admin.id,
        actionType: 'TABLE_RESET_PREVIEWED',
        resourceType: definition.table,
        resourceId: definition.table,
        detailsJson: { rowCount },
      })
      .returning({ id: platformAdminAuditLogs.id });
    if (!audit) {
      throw new AppError({ code: 'INTERNAL_ERROR', message: 'Reset preview audit record was not created.', httpStatus: 500 });
    }
    return {
      table: definition.table,
      rowCount,
      fingerprint,
      confirmationPhrase: `RESET ${definition.table}`,
      auditId: audit.id,
    };
  });
}

export async function resetAdminTable(input: {
  readonly admin: SuperAdminIdentity;
  readonly table: string;
  readonly confirmationPhrase: string;
  readonly expectedRowCount: number;
  readonly expectedFingerprint: string;
  readonly currentPassword: string;
}): Promise<{ readonly deletedCount: number; readonly auditId: string }> {
  const definition = getTableDefinition(input.table);
  if (!definition.canReset) {
    throw createBusinessRuleError('This table cannot be reset through the Super Admin console.');
  }
  if (input.confirmationPhrase !== `RESET ${definition.table}`) {
    throw createBusinessRuleError('Type the exact reset confirmation phrase.');
  }

  const db = requireDb();
  return db.transaction(async (tx) => {
    const [admin] = await tx
      .select({
        passwordHash: platformAdmins.passwordHash,
        isActive: platformAdmins.isActive,
      })
      .from(platformAdmins)
      .where(eq(platformAdmins.id, input.admin.id))
      .limit(1);
    if (!admin || !admin.isActive || !(await verifyPassword(input.currentPassword, admin.passwordHash))) {
      throw new AppError({
        code: 'AUTHENTICATION_ERROR',
        message: 'Re-enter the current Super Admin password to confirm this reset.',
        httpStatus: 401,
      });
    }

    const lockResult = await tx.execute(
      sql`select pg_try_advisory_xact_lock(hashtext('super-admin-reset'), hashtext(${definition.table})) as locked`,
    );
    const lockRow = lockResult.rows[0];
    if (!lockRow || Reflect.get(lockRow, 'locked') !== true) {
      throw createConflictError('Another reset is already running for this table.');
    }

    await tx.execute(
      sql`lock table ${sql.raw(quoteIdentifier(definition.table))} in access exclusive mode`,
    );
    const countResult = await tx.execute(
      sql`select count(*)::int as row_count, md5(coalesce(string_agg(${sql.raw(quoteIdentifier(definition.primaryKey))}::text, ',' order by ${sql.raw(quoteIdentifier(definition.primaryKey))}), '')) as fingerprint from ${sql.raw(quoteIdentifier(definition.table))}`,
    );
    const countValue = countResult.rows[0] && typeof countResult.rows[0] === 'object'
      ? Reflect.get(countResult.rows[0], 'row_count')
      : undefined;
    const currentCount = typeof countValue === 'number' ? countValue : Number(countValue);
    const currentFingerprint = countResult.rows[0] && typeof countResult.rows[0] === 'object'
      ? Reflect.get(countResult.rows[0], 'fingerprint')
      : undefined;
    if (currentCount !== input.expectedRowCount || currentFingerprint !== input.expectedFingerprint) {
      throw createConflictError('The table changed after preview. Refresh the preview before resetting.');
    }

    const deleteResult = await tx.execute(
      sql`delete from ${sql.raw(quoteIdentifier(definition.table))}`,
    );
    const [audit] = await tx
      .insert(platformAdminAuditLogs)
      .values({
        adminId: input.admin.id,
        actionType: 'TABLE_RESET',
        resourceType: definition.table,
        resourceId: definition.table,
        detailsJson: {
          deletedCount: deleteResult.rowCount ?? 0,
          production: process.env.NODE_ENV === 'production',
        },
      })
      .returning({ id: platformAdminAuditLogs.id });
    if (!audit) {
      throw new AppError({ code: 'INTERNAL_ERROR', message: 'Reset audit record was not created.', httpStatus: 500 });
    }

    return { deletedCount: deleteResult.rowCount ?? 0, auditId: audit.id };
  });
}

export async function listSuperAdminAudit(input: {
  readonly limit: number;
  readonly cursor?: string;
}): Promise<AdminRowsPage> {
  const cursorValue = decodeCursor(input.cursor);
  const query = cursorValue
    ? sql`select id, admin_id, action_type, resource_type, resource_id, room_id, details_json, created_at from platform_admin_audit_logs where id > ${cursorValue} order by id asc limit ${input.limit + 1}`
    : sql`select id, admin_id, action_type, resource_type, resource_id, room_id, details_json, created_at from platform_admin_audit_logs order by id asc limit ${input.limit + 1}`;
  const result = await requireDb().execute(query);
  const rows = result.rows.slice(0, input.limit);
  const lastRow = rows[rows.length - 1];
  const lastId =
    lastRow && typeof lastRow === 'object' ? Reflect.get(lastRow, 'id') : undefined;
  return {
    rows,
    ...(result.rows.length > input.limit && typeof lastId === 'string'
      ? { nextCursor: encodeCursor(lastId) }
      : {}),
  };
}

