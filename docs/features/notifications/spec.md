# Feature Specification: Notifications & Activity History

## 1. Objective
Keep roommates informed with timely reminders and real-time event alerts while maintaining an immutable chronological activity history that prevents disputes.

## 2. User Stories
- As a Member, I want reminders for today's and tomorrow's duties, swap requests, new expenses, and upcoming rent deadlines.
- As a Room Head or Member, I want a transparent activity log showing every expense, swap, completion, and schedule override.

## 3. Functional Requirements
- Notification types: Today's duty reminder, tomorrow's duty reminder, new expense added, duty swap requested, duty swap accepted/rejected, settlement recorded, upcoming bill/rent deadline, member added/removed.
- In-app notification inbox with read/unread state.
- Web Push notifications where browser/device supports them, behind a `PushProvider` adapter.
- Immutable room activity feed recording significant domain events.

## 4. Non-Functional Requirements
- Decoupled via domain events / observer pattern so core expense or swap transactions don't break if push delivery fails transiently.
- Strictly room-scoped: push subscriptions and notifications belong to a specific `(room_id, room_member_id)`.

## 5. Business Rules
- Activity log entries are append-only and cannot be edited or deleted by members or Room Heads.
- Logging out or switching accounts unsubscribes/clears local user push state safely.

## 6. Permissions
- `ROOM_HEAD` & `MEMBER`: Read own notifications, manage own push subscription, view room activity feed.

## 7. Data Model
- `notifications`, `push_subscriptions`, `activity_logs`.

## 8. API Contracts (Draft)
- `GET /rooms/current/notifications?cursor=` — Paginated user notifications.
- `POST /rooms/current/notifications/:id/read` — Mark read.
- `POST /rooms/current/push-subscriptions` — Register/remove device Web Push subscription.
- `GET /rooms/current/activity?cursor=` — Paginated room activity history.

## 9. UI States
- Loading, Empty (no notifications / no activity yet), Error, Offline (cached read-only feed; push subscription toggle disabled), Permission Denied (browser push permission denied → helpful guidance).

## 10. Edge Cases
- Expired/revoked push endpoint from browser vendor → mark subscription inactive cleanly on delivery error.
- Multiple devices per user → deliver push to all active subscriptions for that member.

## 11. Acceptance Criteria
- Domain actions (expense, swap request/accept, completion, settlement, member add/remove, Head override) reliably emit activity logs and user notifications.
- Push provider can be swapped without modifying domain modules.

## 12. Dependencies
- All domain modules (`authentication`, `rooms`, `members`, `expenses`, `settlements`, `duties`, `calendar`), `infrastructure/jobs`, `infrastructure/providers`.

## 13. Implementation Status
- **Status:** Specification Draft (Pending Tech Stack Selection)
