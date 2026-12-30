# ADR-0003: Backend HTTP Framework, Session Auth & Neon/Drizzle Driver

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

`backend/` deploys independently to Render and connects to Neon PostgreSQL using Drizzle ORM (per [ADR-0002](ADR-0002-split-deployment-and-stack.md)). We need an HTTP framework, session/password mechanism, and driver setup aligned with strict TypeScript, thin routes, and room-level isolation.

## Decision

1. **HTTP Transport:** Use **Hono** (`hono` + `@hono/node-server`) with strict CORS (`credentials: true`, explicit `FRONTEND_ORIGIN`) and centralized `AppError` handling.
2. **Database Driver:** Use `@neondatabase/serverless` (`Pool` + `drizzle-orm/neon-serverless`) so transactional multi-table operations (`db.transaction(...)`) work reliably over WebSockets/serverless pooling on Render and local dev.
3. **Authentication & Sessions:**
   - Hash passwords using Node's built-in `crypto.scrypt` with random 16-byte salts (`salt:hash`) — zero native C++ compilation dependencies.
   - Store opaque hashed session tokens in a PostgreSQL `sessions` table bound to `(room_id, room_member_id)`, transmitted via `HttpOnly`, `SameSite=Lax` (or `None; Secure` across HTTPS Vercel/Render origins in production) cookies.
   - DB-backed sessions guarantee immediate revocation when a Room Head deactivates a departing member.
4. **Providers:**
   - Receipt uploads: `ImageKitStorageProvider` implementing `StorageProvider`.
   - Holidays: `IndiaHolidayProvider` implementing `HolidayProvider` with `holiday_cache` persistence (never hardcoding movable festival dates in domain logic).

## Consequences

- `backend/` builds to standard Node ESM (`dist/index.js`) for Render with zero shared dependencies on `frontend/`.
- Cross-origin cookie auth between Vercel (`frontend/`) and Render (`backend/`) requires `SameSite=None; Secure` in production HTTPS environments and explicit `FRONTEND_ORIGIN` CORS allowlisting.
