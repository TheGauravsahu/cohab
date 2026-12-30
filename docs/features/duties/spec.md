# Feature Specification: Duties

## 1. Objective
Automate fair, workload-weighted chore rotation across roommates and support reciprocal, conflict-free duty swapping and private availability management.

## 2. User Stories
- As a Room Head, I want to configure common and custom duties with difficulty points and let the system generate a fair schedule.
- As a Member, I want to see today's duties, mark mine complete, and mark dates I'm unavailable without sharing private reasons.
- As a Member, I want to swap an upcoming duty with a roommate so neither of us ends up doing extra chores.

## 3. Functional Requirements
- Built-in duty templates (fill water, clean room, wash utensils, breakfast, dinner, garbage, groceries, bathroom) + custom duties with difficulty weights & recurrence rules.
- Automatic duty rotation engine considering workload points, unavailability, overlapping tasks, frequencies, holidays, swap history, and membership changes.
- Mark duty completed.
- Reciprocal swap workflow: select upcoming duty → view eligible members & their future duties → send swap request → target accepts/rejects → atomic swap & activity log.
- Manual reassignment by Room Head (logged).
- Member unavailability date ranges (private reason).

## 4. Non-Functional Requirements
- Swap acceptance must be atomic and strictly server-validated (never confirmed offline).
- Rotation algorithm must be pure, deterministic, and unit-testable.

## 5. Business Rules
- Normal swaps require reciprocal exchange and target acceptance.
- Cannot assign or swap a duty onto a date where the assignee is marked unavailable or already has a conflicting assignment rule violation.
- Prevent duplicate pending swap requests for the same assignment.
- Preserve original assignment audit trail on swap or manual reassignment.

## 6. Permissions
- `ROOM_HEAD`: Create/edit duty definitions, difficulty points, recurrence rules; manually reassign duties; trigger rotation settings.
- `MEMBER`: View duties, complete own duties, manage own unavailability, request/respond to swaps.

## 7. Data Model
- `tasks`, `task_recurrence_rules`, `task_assignments`, `task_swap_requests`, `member_availability`.

## 8. API Contracts (Draft)
- `GET /rooms/current/duties/today` — Today's duties for user & roommates.
- `POST /rooms/current/duties/assignments/:id/complete` — Mark complete.
- `POST /rooms/current/duties/swaps` — Request reciprocal swap.
- `POST /rooms/current/duties/swaps/:id/respond` — Accept or reject swap (atomic).
- `POST /rooms/current/availability` — Set unavailability dates.
- `POST /rooms/current/duties/tasks` & `POST /rooms/current/duties/assignments/:id/reassign` (`ROOM_HEAD`).

## 9. UI States
- Loading, Empty (no duties configured yet), Error, Offline (completion/swap disabled or queued per policy—swaps strictly online), Permission Denied, Success.

## 10. Edge Cases
- Two roommates accept overlapping swaps simultaneously → transactional row lock / version check rejects stale request with `409 Conflict`.
- Member goes unavailable *after* schedule generation → flag affected assignments for swap or automatic regeneration.
- Member departs room → cancel future duties and regenerate remaining members' schedule fairly.

## 11. Acceptance Criteria
- Workload points remain balanced across active members over rolling windows.
- Approved swaps exchange both assignments atomically and notify both parties.

## 12. Dependencies
- `members`, `calendar`, `notifications`.

## 13. Implementation Status
- **Status:** Specification Draft (Pending Tech Stack Selection)
