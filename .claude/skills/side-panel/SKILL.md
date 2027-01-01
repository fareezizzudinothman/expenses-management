---
name: side-panel
description: The floating panel (clipboard tab) on the right of every page (upcoming this month, instalments, recent transactions), the "Fixed expenses this month" group and month arrows on History, and how pages refresh each other. Use when changing any of these.
---

## Side panel (`apps/frontend/src/SidePanel.jsx`, mounted in `App.jsx` after `<main>`)
- Tab `.sp-tab` fixed to the right edge. Users drag it up/down (pointer events, `touch-action:none`; <6px movement = tap); its place is saved as a share of the usable height in `localStorage.sidePanelTabY` (default 0.3), kept below the top bar and above the phone bottom bar. It opens on `click`, not pointerup: on phones the follow-up click would otherwise hit the new backdrop and close the panel; the click right after a drag is ignored.
- The tab has a badge = unpaid items due up to the end of this month (`/api/dashboard` `pending`, overdue included).
- Opens `.side-panel` (slides in from the right, 390px / 88vw). Closes on backdrop click/tap (`.sp-back`), Esc, ✕ or page change.
- Data: `/api/dashboard?month=<current>` (pending, recent) + `/api/recurring` (instalments still running), reloaded on every page change and on `DATA_CHANGED`.
- Home no longer shows Upcoming, Instalments or Recent; they live only here.

## History (`pages/Transactions.jsx`)
- Month filter has ‹ › buttons (`shiftMonth` from `currencies.js`, shared with Home).
- `FixedStatus.jsx` under the filters: `GET /api/transactions/fixed-status?month=` = expense transactions with `recurring_id` whose `recurring_month` is that month, paid or not. It groups by the month a bill is FOR, so a January bill paid in February shows in January as "Paid 3 Feb" while the money counts in February (the list and totals go by `tx_date`). Foldable; state in `localStorage.fixedStatusOpen`.

## Refresh between parts
- After saving, deleting or paying, call `dataChanged()` (`currencies.js`); Home, History, the fixed group and the panel listen for `DATA_CHANGED` and reload.

## Testing
- Temporary `zz_` user, create fixed items via `POST /api/recurring` with `start: 'this'`; move one to last month with SQL (`recurring_month`, `tx_date`) to test overdue. Check badge counts, outside-click close, paying from the panel and from the group, ‹ › months, 390/360px. Money text uses a non-breaking space ("RM 45.00"): match with `RM.45.00` in tests.
