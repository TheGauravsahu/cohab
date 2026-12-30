# Testing Standards

## Strategy & Priorities

Design all domain and service modules to be independently testable without spinning up UI or external vendors.

Test layers in priority order:
1. **Unit Tests (Domain Layer):** Pure business logic, calculations, state machines, and edge cases.
2. **Integration Tests (Repositories & Application Services):** Real database transactions, constraints, concurrency behavior, and adapter contracts.
3. **Permission & Tenant-Isolation Tests:** Verify `ROOM_HEAD` vs. `MEMBER` enforcement and zero cross-room data leakage.
4. **End-to-End Tests:** Critical mobile-first user journeys (login, add expense, settle up, complete/swap duty).
5. **Regression Tests:** Every bug fix includes a test reproducing the failure.

---

## Mandatory Critical Coverage Areas

- **Expenses & Money:** Equal/unequal/percentage/exact splits, excluded members, multi-payer expenses, deterministic paise rounding, expense edits/reversals, net-zero room ledger invariant, partial settlements, and member departures.
- **Debt Simplification:** Minimum-transfer accuracy across arbitrary debtor/creditor graphs.
- **Duty Rotation:** Difficulty-point balancing, mixed frequencies, availability exclusions, holiday handling, and roster changes (join/leave).
- **Duty Swaps:** Eligibility checks, duplicate/conflict prevention, atomic two-sided assignment updates, and concurrent acceptance races.
- **Auth & Isolation:** Cross-room access rejection, deactivated member access denial, role permission boundaries.
- **Offline Sync:** Idempotent replay of queued offline expenses on reconnection.

---

## Testing Discipline

- Test observable behavior and invariants rather than private implementation details.
- Never claim tests passed unless executed after the final edit with all cases passing.
- Run targeted tests during active development and broader verification suites at milestones.
