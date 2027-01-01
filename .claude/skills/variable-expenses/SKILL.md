---
name: variable-expenses
description: Variable expenses (monthly bills with a changing amount) and the "Fixed & variable expenses this month" checklist on History, including tick/undo paid. Use when changing variable items, paying with an amount, the checklist groups or unpaying.
---

## Data
- `recurring.variable` (migration `010_variable_expenses.sql`). Variable items have `amount = 0`; the monthly generator (`apps/backend/src/recurring.js`) creates each month's entry with amount 0, not paid. DB checks: a paid transaction always has amount > 0.
- Created from the transaction form's **Variable** tab (`VariableFields` in `pages/Transactions.jsx` → `POST /api/recurring {variable: true}`) or the Fixed page (kind "Amount changes every month"). Editing keeps an amount already typed into this month's entry.

## Paying and undo
- `PUT /api/transactions/:id/pay {amount?}`: sets amount (recomputes rate/amount_base for today) and marks paid today; returns 400 `amount_needed` if the entry has no amount.
- `PUT /api/transactions/:id/unpay`: only fixed/variable entries; back to not paid on the due date of the month it is for (keeps the amount).
- `apps/frontend/src/PayControl.jsx`: Mark paid button; for variable rows an amount box + button. Used in the checklist, the History list and the side panel.

## Checklist (`apps/frontend/src/FixedStatus.jsx`)
- `GET /api/transactions/fixed-status?month=` returns rows with `grp`: `fixed` / `variable` (for that month), `earlier_unpaid` (older months not paid), `earlier_paid` (older months paid during that month).
- Not paid: last month, fixed, variable. Paid: fixed, variable, from last month. Click a row to tick (variable: focuses the amount box), click a paid row to undo. Starts closed on every load; follows the History month.
- Everything calls `dataChanged()` so the list, checklist, Home and side panel refresh.
