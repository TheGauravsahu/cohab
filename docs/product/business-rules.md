# Core Business Rules & Invariants

These domain invariants are permanent and must hold across every module and UI flow.

---

## 1. Room Isolation & Access Rules
1. Every room-owned record must belong to exactly one `room_id`.
2. A `MEMBER` can never read or mutate resources outside their assigned `room_id`.
3. Only `ROOM_HEAD` may add/remove members, reset member passwords, configure rotation rules/weights, manually reassign duties, or edit room settings.
4. Deactivated/departed members lose login access immediately, are removed from future uncompleted duties, and trigger future rotation recalculation, while **all historical financial records and display identities remain intact**.

---

## 2. Financial & Ledger Rules
1. All monetary amounts are stored and calculated in **integer minor units (paise)**: `₹100.50 = 10050`.
2. For every expense, `SUM(payer_amounts) === expense_total` and `SUM(member_shares) === expense_total`.
3. Deterministic rounding must allocate any remainder paise predictably so no paise is ever created or lost.
4. Across any room ledger, `SUM(member_net_balances) === 0` must always hold.
5. Debt simplification must produce settlement suggestions whose net effect exactly zeroes out all member balances with minimal transactions.
6. Monthly closing archives the period against casual modification and carries forward any remaining unsettled balances into the next period.
7. Settlements (partial or full) require **server validation** and atomic execution before being marked confirmed.

---

## 3. Duty Rotation & Fairness Rules
1. Each duty carries a positive integer difficulty weight (e.g., Fill water = 1, Buy groceries = 2, Clean room = 3, Prepare dinner = 4, Clean bathroom = 4).
2. Automatic rotation cannot assign a duty to a member marked **unavailable** on that date.
3. Unavailability may be recorded without exposing a personal reason to other roommates.
4. Rotation balances cumulative workload points over rolling windows—not merely raw task counts—and accounts for completed swaps and roster changes.

---

## 4. Duty Swap Rules
1. A standard swap is **reciprocal**: both members exchange scheduled responsibilities so overall workload stays balanced.
2. Both assignments must belong to the same room, be in valid pending/future states, and not create conflicting or unavailable assignments.
3. Duplicate or conflicting pending swap requests for the same assignment must be blocked.
4. Swaps require explicit **acceptance** by the target member and execute **atomically on the server** (updating both assignments, preserving history, and appending to the activity log).
5. Manual reassignments by `ROOM_HEAD` bypass member-to-member reciprocity but must still validate availability/conflicts and record an immutable activity log entry.

---

## 5. Calendar & Holiday Rules
1. Movable festivals (Diwali, Holi, Eid, Dussehra, Ganesh Chaturthi, etc.) and state-specific holidays must **never** be hardcoded to static dates.
2. Holidays must resolve dynamically by **year**, **country**, and **room-configured state**, cached safely for offline calendar viewing.
