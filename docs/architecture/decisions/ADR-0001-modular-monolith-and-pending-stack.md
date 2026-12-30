# ADR-0001: Modular Monolith Architecture & Deferred Tech Stack Selection

- **Status:** Accepted (Architecture) / Deferred (Vendor & Framework Stack)
- **Date:** 2026-12-30

## Context

We are building a PWA-first shared room and expense management platform combining multi-tenant room auth, exact-paise expense splitting, debt simplification, workload-weighted duty rotation, reciprocal duty swaps, and a dynamic India-first calendar. At this initial stage, the **technology stack and runtime vendors are intentionally not yet finalized** so the team can evaluate tradeoffs without premature lock-in.

## Decision

1. **Adopt a Modular Monolith (`src/modules/*`)** with strict domain boundaries, repository isolation, and clean architecture (`Presentation → Application → Domain ← Infrastructure`).
2. **Defer final framework/vendor selection** (full-stack web framework, ORM, auth library, cache/queue infrastructure, file storage, and holiday API vendor) until Phase 1 kickoff.
3. **Establish stack-agnostic TypeScript domain contracts and invariants now**, including:
   - Pure domain layer with zero framework or database imports
   - Integer minor-unit (paise) money representation
   - Adapter interfaces for external providers (starting with `HolidayProvider`)
   - Typed application errors and strict room-tenant isolation rules

## Consequences

### Positive
- Domain logic (splitting, debt simplification, rotation fairness, swap state machine) can be specified, prototyped, and unit-tested independently of framework choices.
- Swapping candidates (e.g., TanStack Start vs. Next.js, Drizzle vs. Prisma, Redis/BullMQ vs. Postgres-backed jobs) will not require rewriting core business logic.

### Negative / Follow-up Required
- Framework-specific routing (`src/routes/`) and database migrations (`src/infrastructure/database/`) remain placeholders until the stack ADR is approved.
- A follow-up ADR must finalize the web framework, database/ORM, auth mechanism, and hosting model before Phase 1 feature implementation begins.
