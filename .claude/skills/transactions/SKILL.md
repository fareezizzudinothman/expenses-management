---
name: transactions
description: Income/expense transactions with multi-currency (Frankfurter v2 rates). Use when changing transaction CRUD, filters or currency conversion.
---

- Table `transactions` (001_init): original `amount`+`currency`, `rate_to_base`, `amount_base` (in user's base currency at save time).
- `apps/backend/src/rates.js`: fetches historical rate for the tx date; manual `rate` in the request overrides it. Fails with `rate_unavailable` (502) if API unreachable.
- The base currency is locked (`base_currency_locked`) once a user has transactions, fixed items or budgets, because `amount_base` is not recomputed.
- `kind` (normal/fixed/variable) stays after the fixed item is deleted; the dashboard uses it.
- UI: `apps/frontend/src/pages/Transactions.jsx` (month/type/category/search filters).
- Editing keeps the saved rate; changing the currency or date clears it so a new one is fetched.
