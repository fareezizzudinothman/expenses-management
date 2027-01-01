---
name: budgets
description: Monthly per-category expense budgets with spent/left progress. Use when changing budget logic or UI.
---

- Table `budgets` (004), one amount per (user, category), applied to every month; amounts are in the user's base currency.
- API `/api/budgets?month=YYYY-MM` (GET with `spent`), `PUT /` upsert, `DELETE /:id`. UI `apps/frontend/src/pages/Budgets.jsx`.
