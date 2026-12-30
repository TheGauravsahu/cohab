# Feature Specification: Expenses

## 1. Objective
Enable fast, accurate shared expense logging with flexible splitting modes, multi-payer support, receipt attachments, filtering, and monthly reporting using exact integer-paise arithmetic.

## 2. User Stories
- As a Member, I want to add a ₹480 grocery bill split equally across 4 roommates in a few taps.
- As a Member, I want to split an expense unequally, by percentage, by exact amounts, or excluding roommates who didn't participate.
- As a Member, I want to record bills paid by multiple roommates, filter expenses by month/category, attach a receipt, and export monthly reports.

## 3. Functional Requirements
- Add, view, edit, and reverse/delete expenses (within open/unarchived periods).
- Categories: Milk & groceries, Rent, Electricity, Wi-Fi, Gas, Water, Food, Cleaning supplies, Entertainment, Transportation, plus custom room categories.
- Split strategies: Equal, Unequal/weighted, Percentage, Exact amount, Exclude selected members, Multiple payers.
- Optional notes and receipt image upload.
- Filter by month & category; view payer/share breakdown and individual contributions.
- Download monthly expense report (CSV/PDF).
- Offline draft queueing for new expenses with idempotent sync on reconnect.

## 4. Non-Functional Requirements
- All amounts stored and computed in integer minor units (paise).
- Zero floating-point math; deterministic remainder distribution.

## 5. Business Rules
- `amount_paise > 0`.
- `SUM(payers.paid_paise) === amount_paise`.
- `SUM(splits.share_paise) === amount_paise`.
- Net balance per member = `Total Paid - Total Share`; room-wide sum of net balances always equals `0`.
- Expenses in an archived/closed month cannot be silently edited without reopening or recording an adjustment.

## 6. Permissions
- `ROOM_HEAD` & `MEMBER`: Create expenses, view room expenses, download reports. Edit/reverse rules configurable (creator or `ROOM_HEAD`).
- `ROOM_HEAD`: Manage custom categories.

## 7. Data Model
- `expenses`, `expense_payers`, `expense_splits`, `expense_categories`.

## 8. API Contracts (Draft)
- `GET /rooms/current/expenses?month=&categoryId=&cursor=` — Paginated filtered list.
- `POST /rooms/current/expenses` — Create expense with `idempotencyKey`.
- `PATCH /rooms/current/expenses/:id` — Update expense (optimistic version check).
- `GET /rooms/current/expenses/report?month=` — Download monthly report.

## 9. UI States
- Loading, Empty (no expenses this month → quick-add CTA), Validation Error (split sum mismatch), Offline (queued draft badge for new expenses), Submitting, Success.

## 10. Edge Cases
- ₹100 split equally among 3 people (`10000 paise / 3 = 3333` with `1 paisa` remainder) → deterministic allocation (`3334, 3333, 3333`) so total is exact `10000`.
- Duplicate tap or offline reconnect replay → `idempotencyKey` prevents duplicate expense creation.
- Simultaneous edits by two roommates → version conflict (`409`) handled cleanly.

## 11. Acceptance Criteria
- All 6 split modes produce exact paise totals matching `amount_paise`.
- Room-wide net balances always sum to zero across additions, edits, reversals, and member departures.

## 12. Dependencies
- `members`, `settlements`, `notifications`, `infrastructure/storage` (receipts).

## 13. Implementation Status
- **Status:** Specification Draft (Pending Tech Stack Selection)
