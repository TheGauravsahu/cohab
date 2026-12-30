# Coding & TypeScript Standards

## Core Principles

- **Correctness > Speed**, **Simplicity > Cleverness**, **Explicit > Implicit**.
- Follow **DRY**, **KISS**, **YAGNI**, **SOLID**, and **Separation of Concerns**.
- Prefer pure functions for domain calculations and immutability over mutation.
- Keep functions small, cohesive, and understandable without jumping across unrelated files.
- Fail early with typed, meaningful errors; never swallow errors or add silent fallbacks that hide bugs.

---

## TypeScript Rules

- Enable strict compiler options (`strict: true`, `noUncheckedIndexedAccess: true`, etc.).
- **No `any`**. Use `unknown` for untrusted external/input data and narrow via Zod schemas or type guards.
- Avoid unsafe type assertions (`as Foo`) and non-null assertions (`!`) unless strictly invariant-proven and commented.
- Use **discriminated unions** for finite states (e.g., swap status, settlement status, request results) with exhaustive checks (`never`).
- Provide **explicit return types** on all exported/public functions.
- Infer static types from Zod schemas (`z.infer<typeof Schema>`) instead of duplicating definitions.
- Never rely on TypeScript types alone for runtime safety at trust boundaries.

---

## Naming & File Conventions

| Construct | Convention |
| :--- | :--- |
| Components | `PascalCase` (`MemberBalanceCard.tsx`) |
| Types & Interfaces | `PascalCase` (`DutyAssignment`, `HolidayProvider`) |
| Functions & Variables | `camelCase` (`calculateNetBalances`) |
| Constants | `UPPER_SNAKE_CASE` (`MAX_SPLIT_PARTICIPANTS`) |
| Directories | `kebab-case` |
| Utility / Domain Files | `kebab-case.ts` (`debt-simplifier.ts`) |

*(Follow framework-mandated route/file conventions where applicable.)*

---

## Documentation & Comments

- Comment **why** a non-obvious rule, invariant, or workaround exists—not **what** the syntax does.
- Update relevant feature specs (`docs/features/<name>/spec.md`) and ADRs (`docs/architecture/decisions/`) whenever behavior or design changes.
