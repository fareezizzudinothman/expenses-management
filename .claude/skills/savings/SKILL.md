---
name: savings
description: Savings goals (several per user, optional target and date) with money put in and taken out as transactions. Use when changing the Savings page, the Saving tab of the transaction form, the savings part of the dashboard, or how the balance is worked out.
---

## Data (patch `database/script/003_savings.sql`, run by hand BEFORE the app is updated)
- `savings`: name (unique per user), icon, color, target (base currency, optional), target_date (optional), closed.
- Money moves are transactions: `type` `saving` (in) or `withdraw` (out), `saving_id` set, `category_id` NULL, always paid. The database checks this (`transactions_saving_check`).
- What is in a saving is always the sum of its moves (`amount_base`); it is not stored.

## Rules (`apps/backend/src/savings.js`)
- Balance = income − expense − (put in − taken out). A move is never income or expense: every total, chart and budget filters on `type`. Because `category_id` can be NULL, lists use LEFT JOIN on categories and savings; `category_name/icon/color` then hold the saving's.
- `guardSavings` wraps every insert, edit, delete and CSV import of moves: it locks the savings, refuses closed ones (`saving_closed`) and refuses a result below zero (`saving_short`).
- Close only when empty (`saving_not_empty`). Delete only without moves (`saving_in_use`), so old months keep their totals. A fixed or variable bill cannot become a move.
- API: `GET/POST /api/savings`, `PUT/DELETE /api/savings/:id`, `PUT /api/savings/:id/closed`. `/api/dashboard` returns `saved` (net this month) and `savings` (open ones). `/api/transactions?type=saving` lists both directions.
- CSV: type `saving` / `withdraw`, the category column holds the saving's name; import creates missing savings (without a target).

## Screens
- `pages/Savings.jsx`; `SavingProgress.jsx` (also on the dashboard); `savings.js` (`progress()`, `sign()`, `tone()`, `isMove()`). Per month = what is left / months until the date, this month included.
- Phone bar: Savings took the place of Categories, which opens from Settings (`PHONE_NAV` in `App.jsx`).
- `--chart-saving` was checked for colour-blind safety next to the income blue and the expense orange.
