# Product Requirements

## Functional Scope Summary

### 1. Multi-Tenant Room Workspaces & Access
- **Room Head** registers and creates a room, configures room details/state, adds members with unique usernames and passwords, resets passwords, and deactivates/removes departing members.
- **Members** log in directly with room-scoped credentials and access only their assigned room.
- **Role Permissions:** Strictly enforce `ROOM_HEAD` vs. `MEMBER` capabilities on the server.

### 2. Member & Room Head Dashboards
- **Member Dashboard:** Current date & room name, personal net balance (`Paid - Share`), today's assigned duty (with quick completion), other members' duties today, and quick actions (*Add expense, Calendar, Swap duty, Settle up*).
- **Room Head Dashboard:** Total members, monthly expenses, pending duties, pending swap/settlement requests, and shortcuts to member/duty/report/rotation/log/settings management.

### 3. Expense Management & Settlements
- **Categories:** Milk & groceries, Rent, Electricity, Wi-Fi, Gas, Water, Food, Cleaning supplies, Entertainment, Transportation, and custom room categories.
- **Split Methods:** Equal, unequal/weighted, percentage, exact amount, excluded members, and multiple payers for one expense.
- **Discovery & Reports:** Filter by month and category, inspect payer/share breakdown, attach notes and optional receipt images, download monthly expense reports.
- **Settlements & Closing:** Debt simplification algorithm minimizing transfer count, partial/full settlement recording, monthly financial closing, archiving, and carry-forward of unsettled balances.

### 4. Smart Duty Rotation & Swapping
- **Duties:** Fill water, clean room, wash utensils, prepare breakfast, prepare dinner, dispose of garbage, buy groceries, clean bathroom, plus custom duties with configurable **difficulty points** and frequencies.
- **Fairness Engine:** Generates schedules balancing difficulty points across members while respecting unavailability, overlapping tasks, holidays, swap history, and member joins/departures.
- **Smart Duty Swapping:** Reciprocal swap workflow (select duty → pick eligible target member & future duty → notify → accept/reject → atomic calendar update). Room Head can also manually reassign with full audit logging.

### 5. Shared Smart Calendar, Notifications & Audit Log
- **Calendar Views:** Daily, weekly, monthly, yearly, and agenda views.
- **Events:** Personal & roommate duties, swaps, bill deadlines (rent, electricity, Wi-Fi), custom room events, private unavailability, and **dynamic India national/state holidays & movable festivals**.
- **Notifications & History:** Today/tomorrow duty reminders, new expenses, swap requests/responses, settlements, bill deadlines, membership changes, and an immutable room activity log.

### 6. PWA-First Mobile Experience
- Installable on Android & iOS, custom icon/splash, light & dark themes, bottom navigation (`Home`, `Calendar`, `Add`, `Expenses`, `Room`), offline viewing of recent schedules/expenses, offline queued expense entry, and server-confirmed settlements/swaps.

---

## Non-Functional Requirements

- **Tenant Isolation:** Zero cross-room data leakage across APIs, DB queries, caches, jobs, and file access.
- **Financial Precision:** Integer minor units (paise) everywhere; zero floating-point rounding drift.
- **Concurrency Safety:** Atomic transactions and idempotency keys for simultaneous expense edits, settlements, swaps, and offline replays.
- **Mobile Performance:** Fast load times, small client bundles, responsive touch-first layouts.
