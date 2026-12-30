# Feature Specification: Super Admin Console

## 1. Objective
Provide a separately authenticated platform-level console for support and maintenance across rooms, with safe table browsing, audited duty administration, and explicitly confirmed table resets.

## 2. User Stories
- As a platform Super Admin, I want to inspect and manage application data across rooms without impersonating a Room Head.
- As a platform Super Admin, I want to reset one eligible application table at a time after previewing the affected row count and confirming the exact table name.
- As a platform Super Admin, I want all cross-room changes and resets recorded in an immutable platform audit log.

## 3. Functional Requirements
- Separate `SUPER_ADMIN` identities, login/session cookies, API middleware, and frontend route group from room-member authentication.
- No public Super Admin sign-up. The initial account is created through a protected backend bootstrap command; credentials are stored as a password hash and session tokens are stored as hashes.
- Expose a table catalog and cursor-paginated row browser for application tables, with a default page size of 20.
- Allow CRUD and single-table reset only through an explicit server-side table/column allowlist; never accept arbitrary SQL identifiers or raw SQL from the client.
- Super Admin can use audited duty operations, including direct reassignment, cancellation, and room/member lookup.
- Production resets require a preview, typed exact table-name confirmation, recent Super Admin authentication, and immutable audit entry. The reset operation itself is transactional.
- Add an every-two-months background retention job that deletes completed duty assignments dated before the current month while retaining swap ledger rows, swap request history, and activity history.

## 4. Non-Functional Requirements
- Every admin endpoint independently validates a Super Admin session and capability; frontend route guards are not security controls.
- Admin credentials, password hashes, session tokens, environment secrets, migration metadata, and internal configuration values are never returned by list or record APIs.
- All admin mutations are audited with actor, timestamp, table/entity, room scope where applicable, operation, and redacted before/after details.
- Cursor pagination uses stable keyset ordering and bounded page limits.
- Retention work is safe across multiple backend instances using a PostgreSQL transaction-level advisory lock; it is idempotent and reports failures explicitly.

## 5. Business Rules
- Super Admin is a platform identity, not a room role and not an elevated `ROOM_HEAD`.
- Activity logs and platform-admin audit logs are append-only and cannot be updated, deleted, or reset through the console.
- Monetary records (`expenses`, payer/split rows, and `settlements`) are read-only in generic table CRUD/reset views. Mutations must use domain operations that preserve exact split totals and ledger invariants.
- Credentials, member sessions, Super Admin accounts/sessions, secrets, and migration metadata are excluded from generic CRUD and reset.
- Room-owned edits must validate the room/member/task relationship on the server and use transactions for related writes.
- The retention job deletes only completed task assignments. Pending, future, or open-due-related business state is not silently discarded. Historical swap and swap-request records retain their snapshots while assignment references become null.
- A table reset is permitted only for configured resettable tables; dependency-sensitive tables require a dedicated service operation instead of generic `TRUNCATE`.

## 6. Permissions
- `SUPER_ADMIN`: Cross-room read access to non-secret application data; allowlisted CRUD/reset operations; audited duty administration.
- Room Heads and Members: No access to Super Admin routes, sessions, or screens.
- No identity can grant itself Super Admin from the room-management UI.

## 7. Data Model
- `platform_admins`: id, normalized username, password hash, active status, created timestamp.
- `platform_admin_sessions`: id, admin id, hashed token, expiry, creation timestamp.
- `platform_admin_audit_logs`: immutable actor/action/resource metadata, redacted details, timestamp.
- `duty_swaps.assignment_id` and swap-request assignment references become nullable with `ON DELETE SET NULL` so retained history survives assignment cleanup.

## 8. API Contracts
- `POST /admin/auth/login`, `GET /admin/auth/me`, `POST /admin/auth/logout`.
- `GET /admin/tables` — Catalog of allowlisted tables and supported operations.
- `GET /admin/tables/{table}/rows?limit=20&cursor=...` — Cursor-paginated rows with sensitive columns omitted.
- `POST /admin/tables/{table}/rows`, `PATCH /admin/tables/{table}/rows/{id}`, `DELETE /admin/tables/{table}/rows/{id}` — Allowlisted, validated, audited row operations.
- `POST /admin/tables/{table}/reset/preview` — Return impact count and required confirmation phrase.
- `POST /admin/tables/{table}/reset` — Execute only after confirmation and fresh-auth checks; log immutable audit details.
- `GET /admin/audit?limit=20&cursor=...` — Cursor-paginated append-only platform admin audit log.
- Duty mutations use dedicated validated domain services and are logged; raw SQL is never exposed.

## 9. UI States
- Super Admin login: loading, invalid credentials, locked/rate-limited, authenticated.
- Table browser: loading, empty, error/retry, pagination, read-only columns, permission denied.
- Reset flow: preview count, destructive warning, typed confirmation, pending, success, failure.
- Production reset flow requires an additional confirmation step and displays the immutable audit reference.

## 10. Edge Cases
- Expired/revoked admin sessions are rejected server-side.
- Unknown table names, hidden columns, malformed cursors, and unsupported operations are rejected before database access.
- Concurrent reset requests for the same table serialize; a repeated confirmation cannot delete newly inserted rows without a fresh preview.
- The two-month retention schedule running on multiple replicas performs cleanup once per period through advisory locking.
- Deleting an eligible old assignment nulls historical swap/request references but does not delete associated swap/audit rows.
- Database reset, audit deletion, or raw ledger edits are never available through generic table tooling.

## 11. Acceptance Criteria
- Room members and Room Heads receive `401`/`403` on every admin endpoint, regardless of UI navigation.
- Super Admin records and sessions cannot appear in generic table listings.
- Only allowlisted tables/columns and operations are accepted.
- Reset preview and confirmed reset are audited, transactional, and cannot target protected tables.
- Completed old duties are purged on the two-month schedule while swap and audit history remains readable.
- Financial invariants and immutable audit history remain intact after every admin operation.

## 12. Dependencies
- Backend auth/session infrastructure, PostgreSQL, Drizzle migrations, admin frontend routes, and `node-cron`.

## 13. Implementation Status
- **Status:** Specified; implementation not started.
