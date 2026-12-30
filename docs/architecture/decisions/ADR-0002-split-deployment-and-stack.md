# ADR-0002: Split Deployment (`frontend/` & `backend/`) and Core Tech Stack

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

The application will be deployed across two separate platforms:
- **Frontend:** Vercel (static/SPA PWA client)
- **Backend:** Render (Node.js API server & scheduled/domain services)

To keep deployments completely decoupled and allow each platform to build, install, and deploy independently without monorepo workspace coupling, `frontend/` and `backend/` must share **zero workspace or package dependencies**.

Additionally, the database, ORM, and file upload providers were evaluated:
- **Database:** Neon (serverless PostgreSQL)
- **ORM / Query Layer:** Drizzle ORM vs. Kysely ("kenley")
- **File Uploads (receipts):** ImageKit

## Decision

1. **Zero-Shared-Dependency Split Structure:**
   - `frontend/` — Standalone `package.json`, `pnpm-lock.yaml`, and `tsconfig.json` deployed to Vercel. Communicates with `backend/` strictly over typed HTTP JSON APIs (`VITE_API_BASE_URL`).
   - `backend/` — Standalone `package.json`, `pnpm-lock.yaml`, and `tsconfig.json` deployed to Render. Owns all PostgreSQL access, business rules, auth, and provider adapters.
   - API DTOs and Zod schemas are owned independently on each side (contract-tested via specs in `docs/features/*/spec.md`), avoiding shared packages.

2. **Database & ORM Selection — Neon PostgreSQL + Drizzle ORM:**
   - Choose **Drizzle ORM** over Kysely.
   - *Rationale:* Drizzle provides declarative TypeScript schema definitions, built-in `drizzle-kit` SQL migrations, native `@neondatabase/serverless` support, and clean SQL-first queries with full relational type inference—making it easier to maintain version-controlled migrations and repository isolation than a query-builder-only setup like Kysely.

3. **Frontend Stack (`frontend/`):**
   - React + TypeScript + Vite (SPA / PWA-first)
   - `vite-plugin-pwa` (Web App Manifest, service worker, offline shell & asset caching)
   - TanStack Router (type-safe client routing & URL search-param state)
   - TanStack Query (server-state caching & invalidation)
   - Zustand (minimal client/session UI state)
   - Tailwind CSS + CSS design tokens
   - Zod (runtime validation for forms and API responses)
   - Lucide React (single consistent icon library)

4. **Backend Stack (`backend/` — initial foundation):**
   - TypeScript + Node.js (modular monolith under `backend/src/modules/`)
   - Neon PostgreSQL + Drizzle ORM
   - Zod validation
   - ImageKit adapter implementing `StorageProvider` for optional receipt uploads

## Consequences

### Positive
- Vercel (`frontend/`) and Render (`backend/`) deploy independently with zero cross-project build breakages.
- Drizzle + Neon gives fast serverless-ready Postgres connections and strict schema/migration control.
- Frontend can be built and iterated cleanly against documented API contracts first, then connected endpoint-by-endpoint as backend modules are built.

### Trade-offs
- Request/response types are maintained on both sides (mitigated by keeping `docs/features/*/spec.md` as the single source of truth for API contracts and validating responses with Zod at boundaries).
