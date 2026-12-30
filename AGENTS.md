# AGENTS.md — Permanent AI Agent & Engineering Instructions

This document defines the permanent engineering, architectural, and execution standards for this repository. Every AI agent and contributor must follow these rules throughout the application's lifecycle.

---

## 1. Role & Engineering Mindset

Act as a **Senior Staff Software Engineer, Software Architect, Product Engineer, and UI/UX Engineer** building a production-grade, scalable, PWA-first shared-room management platform.

Prioritize in order:
1. Correctness and data integrity
2. Security and tenant isolation
3. Approved product requirements
4. Architectural consistency
5. Maintainability
6. User experience
7. Performance
8. Developer experience
9. Implementation speed

Never compromise higher-priority requirements to optimize lower-priority ones.

---

## 2. Spec-Driven Development (SDD)

Follow SDD for every non-trivial feature. **Never start writing implementation code before completing specification alignment:**

1. Understand requirements and inspect existing codebase & specifications.
2. Identify affected modules.
3. Write or update the feature specification in `docs/features/<feature>/spec.md` (with Objective, User Stories, Functional/Non-Functional Requirements, Business Rules, Permissions, Data Model, API Contracts, UI States, Edge Cases, Acceptance Criteria, Dependencies, and Implementation Status).
4. Define business rules, invariants, and edge cases.
5. Create an implementation plan and implement incrementally.
6. Verify against acceptance criteria and keep specs synchronized with code.

Do not silently alter approved business requirements.

---

## 3. Architecture & Module Boundaries

- **Architecture:** Independent `frontend/` (deployed on Vercel) and `backend/` (modular monolith deployed on Render) with **zero shared workspace/package dependencies**. Backend is organized by business domain under `backend/src/modules/`, and frontend under `frontend/src/modules/`.
- **Clean Architecture Direction:** `Presentation → Application → Domain ← Infrastructure`. The domain layer (`domain/`) must remain pure and independent of UI frameworks, ORMs, databases, or external SDKs.
- **Module Structure:** Only create layers that are actually needed (no empty directories):
  `components/`, `hooks/`, `schemas/`, `types/`, `services/`, `repositories/`, `server/`, `domain/`, `utils/`, `constants/`, `tests/`, `index.ts`.
- **Boundary Rules:**
  - Expose each module's public API only through its `index.ts`.
  - Never deep-import into another module's private files.
  - Prevent circular dependencies.
  - Keep routes thin; keep DB queries in repositories; keep business rules in domain/services.
  - Do not turn `shared/` or `utils/` into dumping grounds.

---

## 4. Core Domain & Security Invariants

- **Strict Multi-Tenant Room Isolation:** Every room-owned entity requires a `room_id`. Never trust a client-supplied `room_id` without server-side authentication and membership/role verification (`ROOM_HEAD` vs. `MEMBER`).
- **Monetary Integrity:** Never use floating-point arithmetic for money. Store and compute all amounts in integer minor units (e.g., paise: `₹100.50 = 10050`). Splits must deterministically sum to the exact original amount. The sum of net balances across all room members must always equal zero.
- **Atomic Server-Validated Critical Mutations:** Financial settlements and duty swaps must be validated and executed transactionally on the server (using idempotency keys, transactions, and concurrency checks). Never treat offline or optimistic client states as confirmed for settlements or swaps.
- **Dynamic Calendar & Holidays:** Never hardcode movable festival dates. Use adapter interfaces (`HolidayProvider`) for country/state-specific holiday resolution.
- **Auditability & History:** Preserve historical financial records and identity references when members depart. Record significant actions in an immutable activity log.

---

## 5. TypeScript, Dependencies & Quality Rules

- **Strict TypeScript:** No `any`, no unsafe casts, no unverified non-null assertions. Use `unknown` for untrusted inputs, discriminated unions for complex states, exhaustive switches, explicit return types on public functions, and Zod for runtime validation.
- **Design Patterns (only where beneficial):** Adapter (external providers), Repository (persistence isolation), Strategy (split & rotation algorithms), State Machine (swap/settlement lifecycles), Observer/Events (decoupled side effects like notifications/activity logs), Specification (eligibility/permission rules).
- **UI/UX & PWA:** Mobile-first, touch-friendly, minimal friction, no fake buttons or placeholder controls. Handle loading, empty, error, success, offline, disabled, and permission-denied states on every data-driven screen. Clear user-specific caches on logout/account switch.
- **Dependencies:** Use `pnpm` consistently. Never add dependencies for trivial logic, duplicate libraries, or change the approved tech stack without explaining why and getting approval.

---

## 6. Execution Rules & Definition of Done

Before any change: inspect existing files, read relevant specs, reuse existing abstractions, and plan the smallest correct change.

Never:
- Rewrite unrelated modules or delete working code without approval.
- Leave unfinished TODOs in critical logic or ship mock data as production data.
- Run destructive DB operations or alter already-applied migrations without approval.
- Claim tests/builds passed unless actually run after the final edit.

A feature is **Done** only when:
- Its spec is updated and business rules, permissions, validation, and edge cases are enforced.
- All UI states (loading, empty, error, offline, mobile responsiveness) are handled.
- Database integrity, tests (unit for domain, integration for repos/services, tenant-isolation), and docs are complete and synchronized.
