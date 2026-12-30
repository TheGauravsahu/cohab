import { apiRequest } from '@/shared/api/client';

export interface SuperAdminIdentity {
  readonly id: string;
  readonly username: string;
}

export interface SuperAdminTable {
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

export interface SuperAdminRowsPage {
  readonly rows: readonly Readonly<Record<string, unknown>>[];
  readonly nextCursor?: string;
}

export interface SuperAdminResetPreview {
  readonly table: string;
  readonly rowCount: number;
  readonly fingerprint: string;
  readonly confirmationPhrase: string;
  readonly auditId: string;
}

export function fetchSuperAdmin(): Promise<{ readonly admin: SuperAdminIdentity }> {
  return apiRequest('/super-admin/auth/me');
}

export function loginSuperAdmin(input: {
  readonly username: string;
  readonly password: string;
}): Promise<{ readonly admin: SuperAdminIdentity }> {
  return apiRequest('/super-admin/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function logoutSuperAdmin(): Promise<{ readonly ok: true }> {
  return apiRequest('/super-admin/auth/logout', { method: 'POST' });
}

export function fetchSuperAdminTables(): Promise<{ readonly tables: readonly SuperAdminTable[] }> {
  return apiRequest('/super-admin/tables');
}

export function fetchSuperAdminRows(
  table: string,
  cursor?: string,
): Promise<SuperAdminRowsPage> {
  const query = new URLSearchParams({ limit: '20' });
  if (cursor) {
    query.set('cursor', cursor);
  }
  return apiRequest(`/super-admin/tables/${encodeURIComponent(table)}/rows?${query}`);
}

export function fetchSuperAdminAudit(cursor?: string): Promise<SuperAdminRowsPage> {
  const query = new URLSearchParams({ limit: '20' });
  if (cursor) {
    query.set('cursor', cursor);
  }
  return apiRequest(`/super-admin/audit?${query}`);
}

export function createSuperAdminRow(
  table: string,
  data: Readonly<Record<string, unknown>>,
): Promise<{ readonly record: Readonly<Record<string, unknown>> }> {
  return apiRequest(`/super-admin/tables/${encodeURIComponent(table)}/rows`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function updateSuperAdminRow(
  table: string,
  id: string,
  data: Readonly<Record<string, unknown>>,
): Promise<{ readonly record: Readonly<Record<string, unknown>> }> {
  return apiRequest(
    `/super-admin/tables/${encodeURIComponent(table)}/rows/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(data),
    },
  );
}

export function deleteSuperAdminRow(table: string, id: string): Promise<{ readonly ok: true }> {
  return apiRequest(
    `/super-admin/tables/${encodeURIComponent(table)}/rows/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
}

export function fetchResetPreview(table: string): Promise<SuperAdminResetPreview> {
  return apiRequest(`/super-admin/tables/${encodeURIComponent(table)}/reset-preview`);
}

export function resetSuperAdminTable(input: {
  readonly table: string;
  readonly confirmationPhrase: string;
  readonly expectedRowCount: number;
  readonly expectedFingerprint: string;
  readonly currentPassword: string;
}): Promise<{ readonly deletedCount: number; readonly auditId: string }> {
  return apiRequest(`/super-admin/tables/${encodeURIComponent(input.table)}/reset`, {
    method: 'POST',
    body: JSON.stringify({
      confirmationPhrase: input.confirmationPhrase,
      expectedRowCount: input.expectedRowCount,
      expectedFingerprint: input.expectedFingerprint,
      currentPassword: input.currentPassword,
    }),
  });
}

export function reassignSuperAdminDuty(input: {
  readonly assignmentId: string;
  readonly targetMemberId: string;
}): Promise<{ readonly id: string; readonly status: 'PENDING'; readonly assignedMemberId: string }> {
  return apiRequest(
    `/super-admin/duties/assignments/${encodeURIComponent(input.assignmentId)}/reassign`,
    {
      method: 'POST',
      body: JSON.stringify({ targetMemberId: input.targetMemberId }),
    },
  );
}

export function cancelSuperAdminDuty(
  assignmentId: string,
): Promise<{ readonly id: string; readonly status: 'CANCELLED' }> {
  return apiRequest(`/super-admin/duties/assignments/${encodeURIComponent(assignmentId)}`, {
    method: 'DELETE',
  });
}
