import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import {
  cancelSuperAdminDuty,
  createSuperAdminRow,
  deleteSuperAdminRow,
  fetchResetPreview,
  fetchSuperAdmin,
  fetchSuperAdminAudit,
  fetchSuperAdminRows,
  fetchSuperAdminTables,
  loginSuperAdmin,
  logoutSuperAdmin,
  reassignSuperAdminDuty,
  resetSuperAdminTable,
  updateSuperAdminRow,
  type SuperAdminTable,
} from './api';

interface RowEditor {
  readonly id: string | null;
  readonly json: string;
}

function parseRecord(json: string): Readonly<Record<string, unknown>> {
  let value: unknown;
  try {
    value = JSON.parse(json) as unknown;
  } catch {
    throw new Error('Enter valid JSON before saving.');
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('The record must be a JSON object.');
  }
  const record: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    record[key] = entry;
  }
  return record;
}

function editableValues(
  row: Readonly<Record<string, unknown>>,
  table: SuperAdminTable,
): Readonly<Record<string, unknown>> {
  const values: Record<string, unknown> = {};
  for (const field of table.editableFields) {
    if (field in row) {
      values[field] = row[field];
    }
  }
  return values;
}

export function SuperAdminPage() {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [selectedTableName, setSelectedTableName] = useState<string | null>(null);
  const [showAudit, setShowAudit] = useState(false);
  const [editor, setEditor] = useState<RowEditor | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [resetPreview, setResetPreview] = useState<{
    readonly tableName: string;
    readonly rowCount: number;
    readonly fingerprint: string;
    readonly confirmationPhrase: string;
    readonly auditId: string;
  } | null>(null);
  const [resetPhrase, setResetPhrase] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [dutyTargets, setDutyTargets] = useState<Readonly<Record<string, string>>>({});

  const sessionQuery = useQuery({
    queryKey: ['super-admin-session'],
    queryFn: fetchSuperAdmin,
    retry: false,
  });
  const admin = sessionQuery.data?.admin;
  const tablesQuery = useQuery({
    queryKey: ['super-admin-tables'],
    queryFn: fetchSuperAdminTables,
    enabled: Boolean(admin),
  });
  const selectedTable = tablesQuery.data?.tables.find(
    (table) => table.name === selectedTableName,
  ) ?? null;

  const rowsQuery = useInfiniteQuery({
    queryKey: ['super-admin-rows', selectedTableName],
    queryFn: ({ pageParam }) => fetchSuperAdminRows(selectedTableName ?? '', pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(admin && selectedTableName && !showAudit),
  });
  const auditQuery = useInfiniteQuery({
    queryKey: ['super-admin-audit'],
    queryFn: ({ pageParam }) => fetchSuperAdminAudit(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(admin && showAudit),
  });

  const loginMutation = useMutation({
    mutationFn: loginSuperAdmin,
    onSuccess: async () => {
      setPassword('');
      await queryClient.invalidateQueries({ queryKey: ['super-admin-session'] });
    },
  });
  const logoutMutation = useMutation({
    mutationFn: logoutSuperAdmin,
    onSuccess: async () => {
      await queryClient.clear();
      setSelectedTableName(null);
      setShowAudit(false);
    },
  });
  const saveMutation = useMutation({
    mutationFn: async (input: { readonly table: string; readonly id: string | null; readonly data: Readonly<Record<string, unknown>> }) => {
      if (input.id) {
        return updateSuperAdminRow(input.table, input.id, input.data);
      }
      return createSuperAdminRow(input.table, input.data);
    },
    onSuccess: async () => {
      setEditor(null);
      setEditorError(null);
      setNotice('Record saved and audit logged.');
      await queryClient.invalidateQueries({ queryKey: ['super-admin-rows', selectedTableName] });
      await queryClient.invalidateQueries({ queryKey: ['super-admin-audit'] });
    },
    onError: (error) => setEditorError(error instanceof Error ? error.message : 'Unable to save record.'),
  });
  const deleteMutation = useMutation({
    mutationFn: (input: { readonly table: string; readonly id: string }) =>
      deleteSuperAdminRow(input.table, input.id),
    onSuccess: async () => {
      setNotice('Record deleted and audit logged.');
      await queryClient.invalidateQueries({ queryKey: ['super-admin-rows', selectedTableName] });
      await queryClient.invalidateQueries({ queryKey: ['super-admin-audit'] });
    },
  });
  const resetPreviewMutation = useMutation({
    mutationFn: fetchResetPreview,
    onSuccess: (preview) => {
      setResetPreview({
        tableName: preview.table,
        rowCount: preview.rowCount,
        fingerprint: preview.fingerprint,
        confirmationPhrase: preview.confirmationPhrase,
        auditId: preview.auditId,
      });
      setResetPhrase('');
      setResetPassword('');
      setNotice(null);
    },
  });
  const resetMutation = useMutation({
    mutationFn: resetSuperAdminTable,
    onSuccess: async (result) => {
      setNotice(`Reset complete: ${result.deletedCount} rows removed. Audit reference ${result.auditId}.`);
      setResetPreview(null);
      setResetPhrase('');
      setResetPassword('');
      await queryClient.invalidateQueries({ queryKey: ['super-admin-rows', selectedTableName] });
      await queryClient.invalidateQueries({ queryKey: ['super-admin-audit'] });
    },
  });
  const reassignMutation = useMutation({
    mutationFn: reassignSuperAdminDuty,
    onSuccess: async () => {
      setNotice('Duty reassigned and logged to the room and platform audit trails.');
      await queryClient.invalidateQueries({ queryKey: ['super-admin-rows', selectedTableName] });
      await queryClient.invalidateQueries({ queryKey: ['super-admin-audit'] });
    },
  });
  const cancelDutyMutation = useMutation({
    mutationFn: cancelSuperAdminDuty,
    onSuccess: async () => {
      setNotice('Duty cancelled and logged to the room and platform audit trails.');
      await queryClient.invalidateQueries({ queryKey: ['super-admin-rows', selectedTableName] });
      await queryClient.invalidateQueries({ queryKey: ['super-admin-audit'] });
    },
  });

  const handleLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    loginMutation.mutate({ username, password });
  };
  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTable || !editor) {
      return;
    }
    try {
      saveMutation.mutate({
        table: selectedTable.name,
        id: editor.id,
        data: parseRecord(editor.json),
      });
    } catch (error) {
      setEditorError(error instanceof Error ? error.message : 'Unable to read the record.');
    }
  };
  const handleReset = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!resetPreview || resetPhrase !== resetPreview.confirmationPhrase) {
      return;
    }
    resetMutation.mutate({
      table: resetPreview.tableName,
      confirmationPhrase: resetPhrase,
      expectedRowCount: resetPreview.rowCount,
      expectedFingerprint: resetPreview.fingerprint,
      currentPassword: resetPassword,
    });
  };

  if (sessionQuery.isPending) {
    return (
      <main className="min-h-dvh bg-[var(--color-paper)] p-6 text-[var(--color-ink)]">
        <p role="status">Checking Super Admin session…</p>
      </main>
    );
  }

  if (!admin) {
    return (
      <main className="min-h-dvh bg-[var(--color-paper)] px-4 py-10 text-[var(--color-ink)]">
        <section className="mx-auto max-w-md rounded-3xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-6 shadow-[var(--shadow-card)]">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-muted)]">Platform access</p>
          <h1 className="mt-2 text-2xl font-semibold">Super Admin</h1>
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            Sign in with the separately provisioned platform account.
          </p>
          {sessionQuery.isError ? (
            <p className="mt-4 rounded-xl bg-[var(--color-paper-3)] p-3 text-sm text-[var(--color-muted)]" role="status">
              No active Super Admin session.
            </p>
          ) : null}
          {loginMutation.isError ? (
            <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
              {loginMutation.error.message}
            </p>
          ) : null}
          <form onSubmit={handleLogin} className="mt-5 grid gap-4">
            <label className="grid gap-1.5 text-sm font-medium">
              Username
              <input
                autoComplete="username"
                required
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="min-h-11 rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper)] px-3"
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Password
              <input
                type="password"
                autoComplete="current-password"
                minLength={12}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="min-h-11 rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper)] px-3"
              />
            </label>
            <button type="submit" disabled={loginMutation.isPending} className="btn btn--primary min-h-11">
              {loginMutation.isPending ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </section>
      </main>
    );
  }

  const rows = showAudit
    ? auditQuery.data?.pages.flatMap((page) => page.rows) ?? []
    : rowsQuery.data?.pages.flatMap((page) => page.rows) ?? [];
  const pageQuery = showAudit ? auditQuery : rowsQuery;
  const pageError = showAudit ? auditQuery.error : rowsQuery.error;
  const lastAuditRef = resetPreview?.auditId;

  return (
    <main className="min-h-dvh bg-[var(--color-paper)] px-4 py-6 text-[var(--color-ink)] sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-rule)] pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-muted)]">Platform operations</p>
            <h1 className="mt-1 text-2xl font-semibold">Super Admin</h1>
            <p className="mt-1 text-sm text-[var(--color-muted)]">Signed in as {admin.username}</p>
          </div>
          <button
            type="button"
            className="btn min-h-10"
            disabled={logoutMutation.isPending}
            onClick={() => logoutMutation.mutate()}
          >
            Sign out
          </button>
        </header>

        {notice ? (
          <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900" role="status">
            {notice}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            className={`btn ${!showAudit ? 'btn--primary' : ''}`}
            onClick={() => {
              setShowAudit(false);
              setNotice(null);
            }}
          >
            Database tables
          </button>
          <button
            type="button"
            className={`btn ${showAudit ? 'btn--primary' : ''}`}
            onClick={() => {
              setShowAudit(true);
              setNotice(null);
            }}
          >
            Platform audit log
          </button>
        </div>

        {showAudit ? null : (
          <div className="mt-5 grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
            <aside className="rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-3">
              <h2 className="px-2 py-1 text-sm font-semibold">Allowlisted tables</h2>
              {tablesQuery.isPending ? <p className="p-2 text-sm text-[var(--color-muted)]">Loading tables…</p> : null}
              {tablesQuery.isError ? (
                <p className="p-2 text-sm text-red-800" role="alert">{tablesQuery.error.message}</p>
              ) : null}
              <div className="mt-2 grid gap-1">
                {tablesQuery.data?.tables.map((table) => (
                  <button
                    key={table.name}
                    type="button"
                    onClick={() => {
                      setSelectedTableName(table.name);
                      setEditor(null);
                      setResetPreview(null);
                      setNotice(null);
                    }}
                    className={`rounded-xl px-3 py-2 text-left text-sm ${
                      selectedTableName === table.name
                        ? 'cta-surface font-semibold'
                        : 'text-[var(--color-muted)] hover:bg-[var(--color-paper-3)]'
                    }`}
                  >
                    {table.label}
                  </button>
                ))}
              </div>
            </aside>

            <section className="min-w-0">
              {selectedTable ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-semibold">{selectedTable.label}</h2>
                      <p className="mt-1 text-xs text-[var(--color-muted)]">
                        Keyset pages contain 20 rows; sensitive and internal columns are omitted.
                      </p>
                      {selectedTable.readOnlyReason ? (
                        <p className="mt-2 max-w-2xl text-sm text-[var(--color-muted)]">{selectedTable.readOnlyReason}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selectedTable.canCreateRows ? (
                        <button
                          type="button"
                          className="btn btn--primary"
                          onClick={() => {
                            setEditor({ id: null, json: '{}' });
                            setEditorError(null);
                          }}
                        >
                          Create record
                        </button>
                      ) : null}
                      {selectedTable.canReset ? (
                        <button
                          type="button"
                          className="btn"
                          disabled={resetPreviewMutation.isPending}
                          onClick={() => resetPreviewMutation.mutate(selectedTable.name)}
                        >
                          Preview table reset
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {resetPreviewMutation.isError ? (
                    <p className="mt-3 text-sm text-red-800" role="alert">{resetPreviewMutation.error.message}</p>
                  ) : null}
                  {resetPreview && resetPreview.tableName === selectedTable.name ? (
                    <form onSubmit={handleReset} className="mt-4 grid gap-3 rounded-2xl border border-red-300 bg-red-50 p-4">
                      <div>
                        <h3 className="font-semibold text-red-950">Reset {selectedTable.label}</h3>
                        <p className="mt-1 text-sm text-red-900">
                          This will permanently delete {resetPreview.rowCount} rows from this table only. The preview has been audit logged.
                          Reference: {resetPreview.auditId}
                        </p>
                      </div>
                      <label className="grid gap-1 text-sm font-medium text-red-950">
                        Type <code>{resetPreview.confirmationPhrase}</code>
                        <input
                          required
                          value={resetPhrase}
                          onChange={(event) => setResetPhrase(event.target.value)}
                          className="min-h-11 rounded-xl border border-red-300 bg-white px-3"
                        />
                      </label>
                      <label className="grid gap-1 text-sm font-medium text-red-950">
                        Re-enter Super Admin password
                        <input
                          required
                          minLength={12}
                          type="password"
                          autoComplete="current-password"
                          value={resetPassword}
                          onChange={(event) => setResetPassword(event.target.value)}
                          className="min-h-11 rounded-xl border border-red-300 bg-white px-3"
                        />
                      </label>
                      {resetMutation.isError ? <p role="alert" className="text-sm text-red-900">{resetMutation.error.message}</p> : null}
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={
                            resetMutation.isPending ||
                            resetPhrase !== resetPreview.confirmationPhrase ||
                            resetPassword.length < 12
                          }
                          className="btn btn--primary"
                        >
                          {resetMutation.isPending ? 'Resetting…' : 'Confirm reset'}
                        </button>
                        <button type="button" className="btn" onClick={() => setResetPreview(null)}>Cancel</button>
                      </div>
                    </form>
                  ) : null}

                  {editor ? (
                    <form onSubmit={handleSave} className="mt-4 grid gap-3 rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-4">
                      <h3 className="font-semibold">{editor.id ? 'Edit record' : 'Create record'}</h3>
                      <p className="text-xs text-[var(--color-muted)]">
                        Editable fields: {selectedTable.editableFields.join(', ')}.
                        {selectedTable.requiredOnCreate.length > 0
                          ? ` Required on create: ${selectedTable.requiredOnCreate.join(', ')}.`
                          : ''}
                      </p>
                      <textarea
                        aria-label="Record JSON"
                        required
                        rows={9}
                        spellCheck={false}
                        value={editor.json}
                        onChange={(event) => setEditor({ ...editor, json: event.target.value })}
                        className="w-full rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper)] p-3 font-mono text-xs"
                      />
                      {editorError ? <p className="text-sm text-red-800" role="alert">{editorError}</p> : null}
                      <div className="flex gap-2">
                        <button type="submit" className="btn btn--primary" disabled={saveMutation.isPending}>
                          {saveMutation.isPending ? 'Saving…' : 'Save and audit'}
                        </button>
                        <button type="button" className="btn" onClick={() => setEditor(null)}>Cancel</button>
                      </div>
                    </form>
                  ) : null}
                </>
              ) : (
                <p className="rounded-2xl border border-[var(--color-rule)] p-6 text-sm text-[var(--color-muted)]">
                  Select a table to inspect its data.
                </p>
              )}
            </section>
          </div>
        )}

        {pageError ? (
          <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-900" role="alert">{pageError.message}</p>
        ) : null}
        {pageQuery.isPending && (showAudit || selectedTableName) ? (
          <p className="mt-5 text-sm text-[var(--color-muted)]" role="status">Loading records…</p>
        ) : null}
        {rows.length === 0 && !pageQuery.isPending && !pageError ? (
          <p className="mt-5 rounded-xl border border-[var(--color-rule)] p-5 text-sm text-[var(--color-muted)]">
            {showAudit ? 'No platform audit entries yet.' : 'No records in this table.'}
          </p>
        ) : null}
        {rows.length > 0 ? (
          <div className="mt-5 grid gap-3">
            {rows.map((row, index) => {
              const rowIdValue = selectedTable ? row[selectedTable.primaryKey] : row.id;
              const rowId = typeof rowIdValue === 'string' ? rowIdValue : null;
              return (
                <article key={rowId ?? index} className="min-w-0 rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-4">
                  {!showAudit && selectedTable && selectedTable.name === 'task_assignments' && rowId && row.status === 'PENDING' ? (
                    <div className="mb-3 flex flex-wrap items-end gap-2 border-b border-[var(--color-rule)] pb-3">
                      <label className="grid min-w-56 flex-1 gap-1 text-xs font-medium">
                        Reassign to active room-member UUID
                        <input
                          value={dutyTargets[rowId] ?? ''}
                          onChange={(event) => setDutyTargets({ ...dutyTargets, [rowId]: event.target.value })}
                          className="min-h-10 rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper)] px-2"
                        />
                      </label>
                      <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!dutyTargets[rowId] || reassignMutation.isPending}
                        onClick={() => reassignMutation.mutate({ assignmentId: rowId, targetMemberId: dutyTargets[rowId] ?? '' })}
                      >
                        Reassign
                      </button>
                      <button
                        type="button"
                        className="btn"
                        disabled={cancelDutyMutation.isPending}
                        onClick={() => {
                          if (window.confirm('Cancel this pending duty? It will remain in history.')) {
                            cancelDutyMutation.mutate(rowId);
                          }
                        }}
                      >
                        Cancel duty
                      </button>
                    </div>
                  ) : null}
                  <pre className="overflow-x-auto whitespace-pre-wrap break-words text-xs leading-relaxed">
                    {JSON.stringify(row, null, 2)}
                  </pre>
                  {!showAudit && selectedTable && rowId ? (
                    <div className="mt-3 flex gap-2">
                      {selectedTable.editableFields.length > 0 ? (
                        <button
                          type="button"
                          className="btn btn--compact"
                          onClick={() => {
                            setEditor({
                              id: rowId,
                              json: JSON.stringify(editableValues(row, selectedTable), null, 2),
                            });
                            setEditorError(null);
                          }}
                        >
                          Edit
                        </button>
                      ) : null}
                      {selectedTable.canDeleteRows ? (
                        <button
                          type="button"
                          className="btn btn--compact"
                          disabled={deleteMutation.isPending}
                          onClick={() => {
                            if (window.confirm(`Permanently delete this ${selectedTable.label.toLowerCase()} record?`)) {
                              deleteMutation.mutate({ table: selectedTable.name, id: rowId });
                            }
                          }}
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : null}
        {pageQuery.hasNextPage ? (
          <button
            type="button"
            className="btn mt-4"
            disabled={pageQuery.isFetchingNextPage}
            onClick={() => void pageQuery.fetchNextPage()}
          >
            {pageQuery.isFetchingNextPage ? 'Loading…' : 'Load more'}
          </button>
        ) : null}
        {lastAuditRef ? <span className="sr-only">Reset preview audit reference: {lastAuditRef}</span> : null}
      </div>
    </main>
  );
}
