# Infrastructure Layer (Pending Stack Selection)

Adapters and concrete infrastructure integrations live here while keeping domain logic decoupled:
- `providers/` — External service adapter contracts (`HolidayProvider`, `PushProvider`, `StorageProvider`)
- `database/` — Will be added once PostgreSQL client/ORM (e.g. Drizzle) is selected
- `cache/` — Will be added if Redis or caching layer is adopted
- `jobs/` — Will be added when background job runner (e.g. BullMQ or pg-boss) is selected
- `storage/` — Concrete receipt storage adapter implementations
