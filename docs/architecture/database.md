# Conceptual Database Architecture

> [!NOTE]
> The schema model below targets **PostgreSQL** with relational integrity and integer minor-unit finance, while remaining independent of any specific ORM or migration tool until the stack is finalized.

---

## Core Table Groups (Conceptual)

Every room-scoped table includes `room_id` (referencing `rooms.id`) and uses composite indexes beginning with `room_id`.

### Tenancy & Identity
- `users` — Primary user identity (Room Heads / unified accounts)
- `rooms` — Tenant workspace (`id`, `name`, `country_code`, `state_code`, `created_at`)
- `room_members` — Membership & role (`id`, `room_id`, `user_id`, `display_name`, `role` [`ROOM_HEAD` | `MEMBER`], `is_active`, `joined_at`, `left_at`)
- `member_credentials` — Room-scoped login (`id`, `room_id`, `room_member_id`, `username`, `password_hash`, `updated_at`) — unique `(room_id, username)` or globally unique username as decided in Auth ADR
- `room_settings` — Per-room preferences (`room_id`, `currency_code`, `closing_day`, `rotation_config`, `updated_at`)

### Expenses & Settlements
- `expense_categories` — Built-in & custom categories (`id`, `room_id`, `name`, `is_system`)
- `expenses` — Header record (`id`, `room_id`, `title`, `amount_paise` [`BIGINT`, `> 0`], `category_id`, `occurred_at`, `notes`, `receipt_key`, `billing_month`, `is_archived`, `created_by_member_id`, `version`)
- `expense_payers` — Supports single & multi-payer (`id`, `room_id`, `expense_id`, `room_member_id`, `paid_paise`)
- `expense_splits` — Per-member share (`id`, `room_id`, `expense_id`, `room_member_id`, `split_method`, `share_paise`, `share_bps_or_ratio`)
- `settlements` — Confirmed transfer (`id`, `room_id`, `from_member_id`, `to_member_id`, `amount_paise`, `status`, `idempotency_key`, `settled_at`, `billing_month`)
- `settlement_allocations` — Links settlements to periods / carry-forward balances
- `monthly_closings` — Archived monthly snapshots (`id`, `room_id`, `billing_month`, `closed_at`, `summary_json`)

### Duties, Rotation & Swaps
- `tasks` — Duty definitions (`id`, `room_id`, `title`, `difficulty_points`, `is_active`)
- `task_recurrence_rules` — Frequency & schedule rules (`id`, `room_id`, `task_id`, `frequency`, `interval`, `days_of_week`)
- `task_assignments` — Dated duty instance (`id`, `room_id`, `task_id`, `assigned_member_id`, `assigned_date`, `status`, `difficulty_points`, `completed_at`, `version`)
- `task_swap_requests` — Reciprocal exchange (`id`, `room_id`, `requester_assignment_id`, `target_assignment_id`, `requester_member_id`, `target_member_id`, `status`, `idempotency_key`, `responded_at`)
- `member_availability` — Unavailability ranges (`id`, `room_id`, `room_member_id`, `start_date`, `end_date`, `private_note`)

### Calendar, Notifications & Audit
- `calendar_events` — Bill deadlines & custom room events (`id`, `room_id`, `title`, `event_type`, `event_date`, `recurrence_rule`)
- `holiday_cache` — Cached dynamic holidays (`id`, `country_code`, `state_code`, `year`, `holiday_date`, `name`, `holiday_type`)
- `notifications` — In-app & push alerts (`id`, `room_id`, `recipient_member_id`, `type`, `payload_json`, `read_at`, `created_at`)
- `push_subscriptions` — Web Push endpoints (`id`, `room_id`, `room_member_id`, `endpoint`, `keys_json`)
- `activity_logs` — Immutable room audit trail (`id`, `room_id`, `actor_member_id`, `action_type`, `entity_type`, `entity_id`, `metadata_json`, `created_at`)

---

## Key Integrity Constraints

- All monetary columns use integer minor units (`amount_paise`, `paid_paise`, `share_paise`) with `CHECK` constraints preventing invalid negative totals.
- Unique constraints on `(room_id, idempotency_key)` for settlements and swaps to guarantee idempotent retries.
- Departing members flip `is_active = false` and set `left_at` instead of deleting rows referenced by historical expenses or logs.
