# Backend Standards

## Standard Request Lifecycle

Keep route handlers and server functions thin. Every request follows:

```text
Request
  → Authentication (session verification)
  → Authorization (room membership + role/permission check)
  → Input Validation (Zod runtime validation)
  → Application Service (use case orchestration + transaction boundary)
  → Domain Business Rules (pure calculations / state transitions)
  → Repository (persistence isolation)
  → Database
  → Typed Response
```

---

## Mandatory Rules

1. **Zero Business Logic in Routes/Handlers:** Handlers only parse/validate transport inputs, invoke application services, and map typed responses/errors.
2. **Strict Tenant Enforcement:** Every room-scoped operation must verify on the server that the authenticated user belongs to the target `room_id` and holds the required role (`ROOM_HEAD` or `MEMBER`).
3. **Centralized Typed Error Handling:** Distinguish clearly between:
   - Validation errors (`400`)
   - Authentication errors (`401`)
   - Authorization / tenant isolation errors (`403`)
   - Not-found errors (`404`)
   - Conflict / concurrency errors (`409`)
   - Business-rule violations (`422`)
   - External provider failures (`502/503`)
   - Internal server errors (`500`)
4. **Never Leak Internals:** Return user-safe error messages to clients; keep stack traces, SQL errors, and credentials in structured server logs (with correlation IDs).
5. **Transactions & Concurrency Control:** Wrap multi-step mutations (expense + splits, swap acceptance, settlement allocation, member departure) in database transactions. Use idempotency keys, unique constraints, and atomic updates to prevent duplicate or conflicting mutations.
6. **External Service Isolation:** Wrap third-party integrations (holiday APIs, push notifications, file/image storage) behind adapter interfaces defined in `infrastructure/providers/` or domain ports.
7. **Pagination & Query Discipline:** Paginate growing lists (expenses, activity logs, notifications). Never expose secrets or password hashes.
