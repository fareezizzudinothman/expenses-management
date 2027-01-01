---
name: payment-methods
description: The list of payment methods (cash, debit/credit card, QR Pay, e-wallets, transfer) used by transactions, fixed items, CSV and the dashboard. Use when adding, renaming or removing a payment method.
---

- Server list and cleaning: `apps/backend/src/payments.js` (`PAY`, `payment(value, fallback)`; old names such as `card` map to new ones, so old CSV files still import).
- Browser list (same order): `PAYMENTS` in `apps/frontend/src/currencies.js`; each key needs a label in both languages in `apps/frontend/src/i18n.js`.
- Renaming a stored key needs a manual SQL patch in `database/script/` (plus rollback) that updates `transactions` and `recurring` (see `009_receipt_pages_payments.sql`, which turned `card` into `debit_card`).
