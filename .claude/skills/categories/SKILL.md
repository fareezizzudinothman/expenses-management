---
name: categories
description: Per-user income/expense categories (name, icon, colour). Use when changing category CRUD or default seeded categories.
---

- API: `apps/backend/src/routes/categories.js` (`/api/categories`). Defaults seeded on register in `apps/backend/src/seed.js`.
- Delete is blocked (409 `in_use`) when transactions or fixed items use the category. Its type cannot change once used.
- UI: `apps/frontend/src/pages/Categories.jsx`.
