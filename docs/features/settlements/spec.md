# Feature Specification: Settlements

## 1. Objective
Compute minimal-transaction settlement plans, record partial or full repayments reliably on the server, and close monthly financial periods cleanly.

## 2. User Stories
- As a Member, I want to see my net balance and the simplest set of transfers to settle debts.
- As a Member, I want to record partial or full payments I made or received.
- As a Room Head, I want to close a month, archive its summary, and carry unsettled balances forward.

## 3. Functional Requirements
- Real-time member balance summary (`Paid`, `Share`, `Net Balance`).
- Debt simplification algorithm minimizing total number of settlement transactions.
- Record partial or complete settlements between two room members.
- Monthly financial closing: finalize balances, generate summary, archive month, and carry forward unpaid balances.

## 4. Non-Functional Requirements
- Strictly server-validated and transactional; **never confirmed offline**.
- Idempotent mutation handling to prevent double-settlements.

## 5. Business Rules
- Settlement `amount_paise > 0` and `from_member_id !== to_member_id`.
- Settling reduces debtor's negative balance and creditor's positive balance without breaking `SUM(net_balances) === 0`.
- Closed/archived months lock underlying expense mutations and carry remaining balances into the next open month.

## 6. Permissions
- `ROOM_HEAD` & `MEMBER`: View balances, view suggested settlements, record settlements involving room members.
- `ROOM_HEAD`: Execute monthly closing.

## 7. Data Model
- `settlements`, `settlement_allocations`, `monthly_closings`.

## 8. API Contracts (Draft)
- `GET /rooms/current/balances` — Member balances + simplified settlement suggestions.
- `POST /rooms/current/settlements` — Record settlement (`idempotencyKey`, `fromMemberId`, `toMemberId`, `amountPaise`).
- `POST /rooms/current/closings/:month/close` — Archive month & carry forward (`ROOM_HEAD`).

## 9. UI States
- Loading, Empty (all settled up — `₹0`), Error (validation / conflict), Offline (settlement submission blocked with clear message), Submitting, Success.

## 10. Edge Cases
- Two roommates record the same payment simultaneously → idempotency key / duplicate guard prevents double counting.
- Over-settlement (paying more than owed) → either warn/block or reflect flipped credit balance per explicit policy.
- Departed member still owes ₹500 → settlement still allowed against historical ledger.

## 11. Acceptance Criteria
- Debt simplification minimizes transfer count and zeroes out balances when all suggested settlements are recorded.
- Monthly closing locks the month and accurately carries forward remaining balances.

## 12. Dependencies
- `expenses`, `members`, `notifications`.

## 13. Implementation Status
- **Status:** Specification Draft (Pending Tech Stack Selection)
