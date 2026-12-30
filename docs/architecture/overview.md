# Architecture Overview

> [!NOTE]
> **Split Deployment Architecture (See [ADR-0002](decisions/ADR-0002-split-deployment-and-stack.md)):**  
> `frontend/` (Vercel) and `backend/` (Render) are completely independent TypeScript applications with **zero shared packages or dependencies**.

---

## Top-Level Repository Layout

```text
cohab/
├── frontend/             # Standalone React + Vite PWA (deployed to Vercel)
│   └── src/
│       ├── routes/       # TanStack Router pages
│       ├── modules/      # Feature UI modules (auth, dashboard, expenses, settlements, duties, calendar, rooms)
│       ├── shared/       # Design tokens, UI primitives, API client, PWA utilities
│       └── stores/       # Minimal Zustand client state
├── backend/              # Standalone Node.js Modular Monolith API (deployed to Render)
│   └── src/
│       ├── routes/       # Thin HTTP route handlers
│       ├── modules/      # Domain-bounded vertical slices (auth, rooms, members, expenses, settlements, duties, calendar, notifications)
│       ├── shared/       # Pure cross-module primitives (Paise, AppError, branded IDs, roles)
│       ├── infrastructure/ # Neon/Drizzle database, ImageKit storage, holiday & push providers
│       └── config/       # Environment & runtime configuration
└── docs/                 # SDD product, architecture, standards, and feature specifications
```

---

## Clean Architecture & Dependency Flow

```text
Presentation (Routes / UI Components / Hooks)
        ↓
Application Layer (Services / Use Cases / Transaction Boundaries)
        ↓
Domain Layer (Pure Entities, Calculations, Policies, State Machines)
        ↑
Infrastructure Layer (Repositories, DB, Cache, Storage, External APIs)
```

- **Dependency Rule:** Dependencies point inward toward the domain. `domain/` must never import React, database/ORM packages, HTTP frameworks, or third-party SDKs.
- **Public Module API:** Cross-module interaction occurs strictly via each module's `index.ts` (or domain events), never by deep-importing internal files.

---

## Core Architectural Patterns

- **Adapter Pattern:** External providers (`HolidayProvider`, push notifications, receipt storage, email) sit behind interfaces in `infrastructure/providers/` or domain ports.
- **Repository Pattern:** Persistence queries live in module `repositories/`, keeping business services free of raw SQL/ORM scatter.
- **Strategy Pattern:** Interchangeable algorithms for expense splitting (equal, percentage, exact, weighted), debt simplification, and duty rotation.
- **State Machine Pattern:** Explicit transitions for duty swap requests, settlements, task completion, and member activation.
- **Observer / Domain Events:** Decoupled side effects (activity logging, notifications, calendar updates) triggered by domain events (`ExpenseCreated`, `SwapAccepted`, `SettlementRecorded`, `MemberDeparted`).
