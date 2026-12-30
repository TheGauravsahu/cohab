# Feature Specification: Calendar

## 1. Objective
Provide a unified, mobile-friendly smart room calendar combining scheduled duties, swaps, bill deadlines, room events, unavailability, and dynamically resolved India national and state holidays/festivals.

## 2. User Stories
- As a Member, I want to view the room schedule by day, week, month, year, or agenda.
- As a Member, I want to see upcoming rent/electricity/Wi-Fi deadlines and regional festivals without anyone entering them manually every year.

## 3. Functional Requirements
- Calendar views: Daily, Weekly, Monthly, Yearly, Agenda.
- Unified timeline aggregating: member & roommate duties, approved swaps, bill deadlines (rent, electricity, Wi-Fi), custom room events, member unavailability (reason hidden), and public holidays/festivals.
- Dynamic holiday resolution via `HolidayProvider` adapter (`date-holidays` library) keyed by year, country (`IN`), and room state, with database/local caching for performance and offline reads.

## 4. Non-Functional Requirements
- Never hardcode movable festival dates (Diwali, Holi, Eid, Dussehra, Ganesh Chaturthi, etc.).
- Timezone-aware date handling (`Asia/Kolkata` / room timezone).
- Recent calendar data cached for offline PWA viewing.

## 5. Business Rules
- Approved duty swaps immediately reflect on the shared calendar.
- Private unavailability reasons are visible only to the owning member (other roommates see only unavailable status if relevant to planning).

## 6. Permissions
- `ROOM_HEAD` & `MEMBER`: View shared room calendar, add/edit own unavailability.
- `ROOM_HEAD` (or configurable): Create/edit recurring bill deadlines & room-wide events.

## 7. Data Model
- `calendar_events`, `holiday_cache` (plus read projections from `task_assignments` and `member_availability`).

## 8. API Contracts (Draft)
- `GET /rooms/current/calendar?from=&to=&view=` — Aggregated calendar feed (duties, events, holidays, availability).
- `POST /rooms/current/calendar/events` — Create bill deadline or custom room event.
- `GET /rooms/current/holidays?year=` — Resolve/return cached national & state holidays.

## 9. UI States
- Loading, Empty (day with no events), Error (holiday provider unavailable → graceful fallback to cached holidays), Offline (cached schedule indicator), Success.

## 10. Edge Cases
- External holiday API temporary outage → serve stale-while-revalidate from `holiday_cache` and log warning without breaking calendar render.
- Year boundary transition (Dec → Jan) → prefetch/resolve next year's movable festivals cleanly.

## 11. Acceptance Criteria
- Switching between Daily, Weekly, Monthly, Yearly, and Agenda views renders accurate room events and dynamic state-specific holidays.
- Duty completions and swaps reflect accurately in the calendar feed.

## 12. Dependencies
- `rooms`, `duties`, `infrastructure/providers/holiday-provider`.

## 13. Implementation Status
- **Status:** Specification Draft (Pending Tech Stack Selection)
