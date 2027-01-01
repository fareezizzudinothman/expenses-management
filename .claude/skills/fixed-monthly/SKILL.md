---
name: fixed-monthly
description: Fixed monthly income/expenses and instalments, and the "not paid yet" transactions they create. Use when changing recurring items, instalment counts or paid/unpaid logic.
---

- Table `recurring` (006). `apps/backend/src/recurring.js` creates one transaction per item per month with `paid=false`, dated on the due day. Runs at API start and every 10 minutes; catches up on missed months. Month boundaries use `APP_TZ` (default Asia/Kuala_Lumpur).
- **Unpaid transactions never count in totals**: every sum (dashboard, budgets, list totals) must filter on `paid`.
- `last_month` marks months already handled, so a generated entry the user deletes is not created again.
- Paying (`PUT /api/transactions/:id/pay`) sets the date to today, so a January bill paid in February counts in February (remark: "For January · Paid with February salary"). `recurring_month` keeps the original month. The current month's list also shows older unpaid entries.
- Instalment progress = `paid_before` + sum of `covers` on paid transactions; generation stops at `total_payments`.
- Editing an item changes this month's unpaid entry and later months only. Deleting it removes unpaid entries and keeps paid ones.
- UI: `apps/frontend/src/pages/Fixed.jsx`, `apps/frontend/src/Installment.jsx`, dashboard "Upcoming" and "Instalments" cards.
- Settle now (`POST /api/recurring/:id/settle`) writes one transaction with `covers` = months left and no `recurring_month`, replacing unpaid entries. Deleting that transaction reopens the plan.
