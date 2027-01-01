---
name: csv-import-export
description: Per-user CSV export/import of transactions. Use when changing CSV format or import behaviour.
---

- `GET /api/data/export`; `POST /api/data/import` (body `text/csv`). Columns: date,type,category,amount,currency,rate,note,payment_method,paid (yes/no; missing = yes).
- Savings: type `saving` / `withdraw`, category = name of the saving (see `savings`).
- Import creates missing categories, fetches exchange rates per row, returns `{imported, skipped, failed: [line numbers]}`; `?skip_duplicates=1`; saved in batches of 500. Text starting with = + - @ gets a leading ' on export, removed on import.
- Code: `apps/backend/src/routes/data.js`; UI in `apps/frontend/src/pages/Settings.jsx`.
