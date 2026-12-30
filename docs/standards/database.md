# Database Standards

## Engine & Schema Design

Use **PostgreSQL** (when persistence is wired) with strict relational modeling:
- Normalize core entities cleanly; use foreign keys, `UNIQUE` constraints, and `CHECK` constraints to enforce invariants at the database level.
- Maintain consistent audit timestamps (`created_at`, `updated_at`) and version-controlled migrations.
- **Never modify already-applied migrations** or run destructive operations without explicit approval.

---

## Multi-Tenancy & Query Discipline

- Every room-owned table must include a non-null `room_id` foreign key.
- Define composite indexes aligned with common room-scoped access patterns (e.g., `(room_id, occurred_at)`, `(room_id, status)`, `(room_id, assigned_date)`).
- Avoid N+1 queries; batch or join intentionally and paginate unbounded lists.
- Preserve financial records, receipts, and member display identities on departure—use soft deactivation (`left_at`, `is_active = false`) rather than cascading deletes on historical ledgers.

---

## Financial Precision Rules

- **Never** use `FLOAT`, `DOUBLE`, or IEEE-754 floating-point numbers for money.
- Store all monetary values as **integer minor units (paise)** using `BIGINT` or `INTEGER` (e.g., `₹100.50` → `10050`).
- Enforce deterministic remainder allocation when splitting expenses so `SUM(splits) === expense_total` always holds.
- Enforce `CHECK` constraints where applicable (e.g., positive amounts, valid percentages, non-empty participants).
