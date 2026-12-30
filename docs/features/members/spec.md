# Feature Specification: Members

## 1. Objective
Allow the Room Head to onboard, manage, and cleanly offboard roommates while preserving historical financial ledgers and dynamically rebalancing future duty schedules.

## 2. User Stories
- As a Room Head, I want to create accounts for my roommates with unique usernames and passwords.
- As a Room Head, I want to remove a member who moves out without breaking past expense reports or leaving holes in next week's chores.
- As a Member, I want to see who is in my room and view my personal profile.

## 3. Functional Requirements
- Create member account (`displayName`, `username`, initial `password`, role default `MEMBER`).
- List active and departed members in the room.
- Update member profile / reset credentials (`ROOM_HEAD`).
- Member departure workflow: compute final outstanding balance, preserve historical transactions/identity, cancel future uncompleted duty assignments, trigger future rotation regeneration, and deactivate access.

## 4. Non-Functional Requirements
- Departure workflow must execute atomically in a database transaction.

## 5. Business Rules
- Never hard-delete a member who has historical expenses, settlements, or completed duties.
- Departing a member removes only *future/pending* duties; completed duties remain in history.
- Room Head cannot self-deactivate if they are the sole `ROOM_HEAD` without transferring headship or closing the room.

## 6. Permissions
- `ROOM_HEAD`: Add, edit, reset password, deactivate/remove members.
- `MEMBER`: Read active room member directory.

## 7. Data Model
- `room_members` (`is_active`, `joined_at`, `left_at`, `role`), `member_credentials`.

## 8. API Contracts (Draft)
- `GET /rooms/current/members` — List room members.
- `POST /rooms/current/members` — Add new member (`ROOM_HEAD`).
- `POST /rooms/current/members/:id/depart` — Offboard member atomically (`ROOM_HEAD`).

## 9. UI States
- Loading, Empty (only Room Head present → prompt to add roommates), Error (duplicate username), Offline (mutations disabled), Permission Denied, Submitting/Success.

## 10. Edge Cases
- Member leaves with non-zero balance → balance remains visible for final settlement; historical expenses remain balanced (`SUM(net) === 0`).
- Member added mid-month → included in future duty rotation starting from join date; not retroactively charged for earlier expenses unless explicitly included.

## 11. Acceptance Criteria
- Room Head can add a member who can immediately log in.
- Departing a member revokes login, preserves past ledger accuracy, clears future duties, and regenerates future rotations.

## 12. Dependencies
- `authentication`, `expenses`, `settlements`, `duties`, `notifications`.

## 13. Implementation Status
- **Status:** Specification Draft (Pending Tech Stack Selection)
