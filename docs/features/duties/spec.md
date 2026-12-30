# Feature Specification: Duties

## 1. Objective
Automate fair, workload-weighted chore rotation across roommates and support reciprocal, conflict-free duty swapping and private availability management.

## 2. User Stories
- As a Room Head, I want to configure common and custom duties with difficulty points and let the system generate a fair schedule.
- As a Member, I want to see today's duties, mark mine complete, and mark dates I'm unavailable without sharing private reasons.
- As a Member, I want to swap an upcoming duty with a roommate so neither of us ends up doing extra chores.

## 3. Functional Requirements
- Built-in extensible duty templates (`Fill Water`, `Clean Room`, `Clean Utensils`) plus custom room duties with difficulty weights. Manual assignment selects from the room's template catalog rather than accepting an arbitrary task name.
- Monthly auto-assign rotation: `ROOM_HEAD` can open a bottom drawer, select a task template and month, and equally distribute unassigned dates across active roommates (skipping dates that already have an assignment for that task).
- Room Head assignment controls: remove a pending assignment without deleting its audit/swap history, or change its assignee directly without creating a swap due.
- Room Head absence: choose a roommate and inclusive date range; pending duties in that range are evenly redistributed across other active roommates. Completed duties and existing swap dues remain unchanged, and the absence range is honored by later manual and monthly assignments.
- Mark duty completed.
- Swap workflow:
  - Clicking Swap on a pending duty opens a user-selection dialog listing active roommates (excluding the current assignee).
  - Selecting a roommate atomically reassigns the duty to that roommate, records `swappedFromMemberId` / `swappedAt` on the assignment, and tracks the swap in a `duty_swaps` ledger.
  - When member A swaps duty X to member B, member A owes member B one X duty (`OPEN` due).
  - When member B later swaps their own X duty to member A, the oldest matching `OPEN` due from A to B is automatically marked `SETTLED` instead of creating a new debt.
- Manual reassignment by Room Head (logged).
- Member unavailability date ranges (private reason).

## 4. Non-Functional Requirements
- Swap acceptance must be atomic and strictly server-validated (never confirmed offline).
- Rotation algorithm must be pure, deterministic, and unit-testable.

## 5. Business Rules
- Normal swaps are executed atomically on the server by the assigned member or `ROOM_HEAD` and must never be confirmed offline.
- The task catalog is sourced from built-in templates plus active room tasks, with normalized duplicate titles merged; adding a built-in task requires only extending the catalog.
- Monthly auto-assignment is room-scoped, available only to `ROOM_HEAD`, rejects malformed or past months, and creates no duplicate task/date assignments on repeated requests.
- Direct assignment removal, reassignment, and date-range exemption are Room Head-only, transactional, room-scoped, and audit logged.
- Removal marks an assignment cancelled rather than deleting its row; it remains available to preserve swap ledger references and history.
- Absence ranges are inclusive. Exempt members are excluded from manual and automatic assignments during those dates; pending assignments are redistributed across other available active members, while completed assignments and swap dues remain unchanged.
- The duties view has a dedicated `Swaps due` tab that displays open dues separately from assignment status filters.
- A member cannot swap a duty to themselves or to an inactive/non-room member.
- Completed duties cannot be swapped.
- Swapping a duty records the previous assignee (`swappedFromMemberId`) on the assignment and either settles a matching reverse `OPEN` swap due or opens a new `OPEN` swap due for the same duty title.
- Preserve original assignment audit trail on swap or manual reassignment via `activity_logs` and `duty_swaps`.

## 6. Permissions
- `ROOM_HEAD`: Create/edit duty definitions, difficulty points, recurrence rules; manually reassign duties; trigger rotation settings.
- `MEMBER`: View duties, complete own duties, manage own unavailability, request/respond to swaps.

## 7. Data Model
- `tasks`, `task_recurrence_rules`, `task_assignments` (including `swapped_from_member_id`, `swapped_at`), `duty_swaps`, `task_swap_requests`, `member_availability`.

## 8. API Contracts
- `GET /rooms/current/duties` — List room duty assignments (with `swappedFromMemberId` / `swappedFromMemberName`).
- `GET /rooms/current/duties/templates` — List extensible built-in and room duty templates for the room.
- `POST /rooms/current/duties/assignments` — Assign a duty (`ROOM_HEAD`).
- `POST /rooms/current/duties/auto-assign` — Equally distribute a selected task across active roommates for a month (`ROOM_HEAD`); skips already-assigned task dates.
- `POST /rooms/current/duties/assignments/{id}/reassign` — Change the assignee of a pending duty (`ROOM_HEAD`), without changing swap dues.
- `DELETE /rooms/current/duties/assignments/{id}` — Remove a pending assignment by marking it cancelled (`ROOM_HEAD`).
- `POST /rooms/current/duties/exemptions` — Record a Room Head-managed member date range and redistribute the member's pending duties.
- `POST /rooms/current/duties/assignments/:id/complete` — Mark complete.
- `POST /rooms/current/duties/assignments/:id/swap` — Swap a pending duty to a chosen roommate atomically and update swap due ledger.
- `GET /rooms/current/duties/swaps` — List open swap dues and recent swap history for the room.
- `POST /rooms/current/availability` — Set unavailability dates.

## 9. UI States
- Loading, Empty (no duties or no swap dues in the selected view), Error, Offline (completion/swap disabled or queued per policy—swaps strictly online), Permission Denied, Success.

## 10. Edge Cases
- Two roommates accept overlapping swaps simultaneously → transactional row lock / version check rejects stale request with `409 Conflict`.
- Member goes unavailable *after* schedule generation → flag affected assignments for swap or automatic regeneration.
- Member departs room → cancel future duties and regenerate remaining members' schedule fairly.

## 11. Acceptance Criteria
- Monthly auto-assignment balances selected-task assignment counts across active members with no member receiving more than one extra assignment in the generated set.
- The Room Head can choose only catalog tasks and trigger auto-assignment from a bottom drawer; already-assigned task dates are not duplicated.
- Swap dues are visible in their own tab and can be settled through the existing swap-back flow.
- Swapping a pending duty atomically updates its assignee and records a matching swap due or settles an existing reverse due.
- The Room Head can redistribute a member's pending duties for an inclusive absence range; members cannot grant themselves exemptions or alter other members' assignments.

## 12. Dependencies
- `members`, `calendar`, `notifications`.

## 13. Implementation Status
- **Status:** In Progress — Direct duty assignment, task templates, monthly auto-assignment, Room Head assignment controls and absence redistribution, roommate swap dialog, and swap due tracking.
