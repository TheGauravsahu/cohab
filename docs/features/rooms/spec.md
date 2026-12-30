# Feature Specification: Rooms

## 1. Objective
Provide an isolated multi-tenant workspace per shared room with configurable room metadata, state/region holiday settings, and a Room Head management dashboard.

## 2. User Stories
- As a Room Head, I want to configure my room's name, region/state, and closing preferences so calendars and expenses match our flat.
- As a Room Head, I want a management overview showing total members, monthly expenses, pending duties, and pending requests.

## 3. Functional Requirements
- Create room with name, country (`IN`), and state/region (for dynamic holidays).
- Configure room settings (monthly closing day, rotation preferences, currency default `INR`).
- Room Head dashboard KPIs: member count, monthly expense total, pending duties count, pending swap/settlement requests.
- View complete room activity log.

## 4. Non-Functional Requirements
- Every room-scoped API call validates membership against the authenticated user's `room_id`.
- Dashboard KPIs load quickly without heavy N+1 queries.

## 5. Business Rules
- A room has at least one active `ROOM_HEAD`.
- Changing room state/region updates future holiday resolution for that room.
- Room activity log is append-only.

## 6. Permissions
- `ROOM_HEAD`: Create room, edit room details/settings, view management dashboard & full activity logs.
- `MEMBER`: View basic room info & room activity feed (per visibility rules); denied settings edits.

## 7. Data Model
- `rooms`, `room_settings`, `activity_logs`.

## 8. API Contracts (Draft)
- `GET /rooms/current` — Room summary & settings for authenticated member.
- `PATCH /rooms/current/settings` — Update room name, state, or rotation/closing settings (`ROOM_HEAD`).
- `GET /rooms/current/head-summary` — KPI summary for Room Head dashboard (`ROOM_HEAD`).
- `GET /rooms/current/activity` — Paginated room activity history.

## 9. UI States
- Loading, Empty (no activity yet), Error, Offline (cached summary banner), Permission Denied (Member visiting Head settings), Success.

## 10. Edge Cases
- Member navigates directly to `/settings` or `/members` management URL → server returns `403` and UI shows permission-denied state.
- Room state changed mid-year → refresh cached holiday entries for the new state.

## 11. Acceptance Criteria
- Room settings persist and drive calendar holiday state and monthly closing day.
- Room Head KPIs match real expense, duty, and request counts.

## 12. Dependencies
- `authentication`, `members`, `expenses`, `duties`, `calendar`.

## 13. Implementation Status
- **Status:** Specification Draft (Pending Tech Stack Selection)
