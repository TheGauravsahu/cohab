# Feature Specification: Authentication

## 1. Objective
Enable frictionless, secure room-scoped login for Room Heads and Members while guaranteeing strict multi-tenant isolation and session safety across shared devices and PWA installs.

## 2. User Stories
- As a Room Head, I want to register and create a room so I can start managing roommates, expenses, and duties.
- As a Member, I want to log in directly using the username and password given by my Room Head and land straight inside my assigned room.
- As a Room Head, I want to reset a roommate's password if they forget it.

## 3. Functional Requirements
- Room Head registration & room creation flow.
- Member login with username + password routing directly into their assigned room workspace.
- Session issuance, validation, expiration, and logout (including clearing user-specific PWA caches).
- Administrative password reset by Room Head for room members.
- Rate limiting on failed login attempts.

## 4. Non-Functional Requirements
- Secure password hashing (Argon2id or bcrypt; never plaintext).
- HTTP-only, secure session cookies or hardened tokens; zero credential leakage in responses/logs.
- Auth verification must complete cleanly on mobile networks.

## 5. Business Rules
- Deactivated/departed members are denied login immediately and existing sessions invalidated.
- A Member session is permanently bound to a single `room_id`.
- Password hashes are never returned to any client or admin view.

## 6. Permissions
- Public: Login, Room Head registration.
- Authenticated (`ROOM_HEAD` & `MEMBER`): Logout, view own session/profile.
- `ROOM_HEAD` only: Reset member password, revoke member access.

## 7. Data Model
- `users`, `member_credentials` (`room_id`, `room_member_id`, `username`, `password_hash`), `sessions` (implementation-dependent).

## 8. API Contracts (Draft)
- `POST /auth/register-head` — Register Room Head & initial room.
- `POST /auth/login` — Authenticate with username & password; returns session + room context.
- `POST /auth/logout` — Terminate session and signal client cache purge.
- `POST /auth/change-password` — Authenticated member changes own password after verifying current password.
- `POST /members/:memberId/reset-password` — `ROOM_HEAD` resets member credentials.

## 9. UI States
- Loading (submitting login), Empty (fresh form), Validation Error (missing fields), Auth Error (invalid credentials / deactivated account / rate-limited), Offline (login blocked with clear offline notice), Success (redirect to dashboard).

## 10. Edge Cases
- Member logs in after Room Head deactivated them → reject with clear message.
- Username collisions across rooms if room code is omitted → enforce globally unique usernames or require room identifier (to be finalized in Auth ADR).
- User switches accounts on shared PWA → purge previous user's TanStack Query / service worker data cache.

## 11. Acceptance Criteria
- Room Head can create an account + room and log in.
- Member can log in with Head-created credentials and access only their room.
- Cross-room access attempts fail with `403 Forbidden`.
- Deactivated members cannot log in or reuse old sessions.

## 12. Dependencies
- `rooms`, `members`, `notifications` (activity log).

## 13. Implementation Status
- **Status:** Specification Draft (Pending Tech Stack Selection)
