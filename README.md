# Cohab — Shared Room & Expense Management

> **One digital space for people living together, where every expense is transparent, every responsibility is fairly distributed, and unnecessary conflicts are reduced.**

> [!NOTE]
> **Status:** Active Frontend Build & Split Architecture  
> `frontend/` (React + Vite PWA → Vercel) and `backend/` (Modular Monolith + Neon + Drizzle ORM + ImageKit → Render) are cleanly separated with **zero shared dependencies** (see [ADR-0002](docs/architecture/decisions/ADR-0002-split-deployment-and-stack.md)).

---

## Permanent Agent & Engineering Rules

All contributors and AI agents must follow [AGENTS.md](AGENTS.md) and the Spec-Driven Development workflow before writing feature code.

---

## Documentation Structure

### Product
- [Vision](docs/product/vision.md) — Core problem, target audience, differentiation, and naming
- [Requirements](docs/product/requirements.md) — End-to-end functional & non-functional scope
- [Business Rules](docs/product/business-rules.md) — Non-negotiable financial, fairness, swap, and isolation invariants

### Architecture
- [Architecture Overview](docs/architecture/overview.md) — Split frontend/backend modular monolith, clean architecture layers, and design patterns
- [Database Design](docs/architecture/database.md) — Neon PostgreSQL + Drizzle ORM schema and integrity rules
- [ADR-0001](docs/architecture/decisions/ADR-0001-modular-monolith-and-pending-stack.md) — Initial modular monolith & deferred stack decision
- [ADR-0002](docs/architecture/decisions/ADR-0002-split-deployment-and-stack.md) — Vercel/Render split deployment, Neon + Drizzle ORM, and ImageKit

### Engineering Standards
- [Coding & TypeScript](docs/standards/coding.md)
- [Backend](docs/standards/backend.md)
- [Frontend & PWA](docs/standards/frontend.md)
- [Database](docs/standards/database.md)
- [Testing](docs/standards/testing.md)

### Feature Specifications (`docs/features/`)
- [Authentication](docs/features/authentication/spec.md)
- [Rooms](docs/features/rooms/spec.md)
- [Members](docs/features/members/spec.md)
- [Expenses](docs/features/expenses/spec.md)
- [Settlements](docs/features/settlements/spec.md)
- [Duties](docs/features/duties/spec.md)
- [Calendar](docs/features/calendar/spec.md)
- [Notifications](docs/features/notifications/spec.md)
