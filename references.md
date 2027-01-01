# Requirements: Expenses Management

**This file is the requirements for this repository.** It started as the blueprint of the older `expenses-trackers` app; "the old app" below means that one.

### Decisions for this project
| Topic | Decision |
|---|---|
| Ports (host:container) | app `1001:4004`, and `3003:4004` (this machine only), Postgres `8001:5432` (this machine only) |
| Database | PostgreSQL 17, user `iprexpenses`, database `pdb`, schema `expenses_01`; the password is only in `database/connection/db.env` |
| Accounts | everyone can register on the login page; the very first account is the admin (on the server it is made with a command, before others can register) |
| SQL patches | `database/script/NNN_name.sql`, run by hand with `database/script/apply.sh` |
| Containers | one image: Express sends the React pages and the API. There is no nginx in this project |
| Deployment (CD) | GitHub Actions -> GHCR -> Tailscale -> Ansible -> web server (`.claude/skills/deployment/SKILL.md`). There: schema `expenses_management`, user `iprexpenses_management` |

Everything you need to build this app again from scratch: what the system does, every function, every screen and how it is laid out, the data model, the API, the business rules, the infrastructure, and the lessons from the audit of the current version.

Source: the current `expenses-trackers` repo (React + Node + PostgreSQL + nginx in Docker).

---

## Contents
1. [Product summary](#1-product-summary)
2. [Tech stack and ports](#2-tech-stack-and-ports)
3. [Project rules (keep these)](#3-project-rules-keep-these)
4. [Folder layout](#4-folder-layout)
5. [Data model](#5-data-model)
6. [Business rules](#6-business-rules)
7. [Function list (every feature)](#7-function-list-every-feature)
8. [API reference](#8-api-reference)
9. [Background jobs](#9-background-jobs)
10. [Receipt scanning](#10-receipt-scanning)
11. [UI: app shell and layout](#11-ui-app-shell-and-layout)
12. [UI: pages, screen by screen](#12-ui-pages-screen-by-screen)
13. [UI: shared components](#13-ui-shared-components)
14. [Language (BM / English)](#14-language-bm--english)
15. [Themes and design tokens](#15-themes-and-design-tokens)
16. [PWA and install](#16-pwa-and-install)
17. [Infrastructure (Docker, env)](#17-infrastructure-docker-env)
18. [Backup, CSV and moving to production](#18-backup-csv-and-moving-to-production)
19. [CI/CD](#19-cicd)
20. [Improvements to build in from day one](#20-improvements-to-build-in-from-day-one)
21. [Build order checklist](#21-build-order-checklist)

---

## 1. Product summary

A personal **income and expense tracker** for Malaysia-based users. It works as a desktop dashboard and as an installable phone app (PWA).

Core ideas:
- **Transactions** (income or expense) in **any currency**, converted to the user's **base currency** (default MYR).
- **Fixed monthly items** (salary, bills, subscriptions, instalments) create a **"not paid yet"** entry every month. It only counts once it's **marked paid**.
- **Variable expenses** (electricity, water) repeat monthly, but you type the amount when you pay.
- **Budgets** per expense category, per month.
- **Receipt scanning**: take a photo and the form fills in amount, date, shop and category. There's a free OCR reader and a Claude AI reader.
- **Dashboard** with KPIs, rings, a 6-month chart, spending pace, budgets, and spending by category and by payment method.
- **Bilingual** (BM / English), **light/dark** theme and **5 accent colours**.
- **Multi-user** with username + password. The first user becomes admin. Admin can create backups and choose the receipt reader.

---

## 2. Tech stack and ports

| Layer | Current choice | Notes |
|---|---|---|
| Frontend | React 18, Vite 5, react-router-dom 6, Recharts 2, vite-plugin-pwa | Plain CSS with CSS variables, no UI library |
| Backend | Node 22, Express 4, express-async-errors, pg, bcryptjs, jsonwebtoken, sharp, zod, @anthropic-ai/sdk | CommonJS |
| OCR | Tesseract (`eng` + `msa`) installed in the API image | Spawned as a child process |
| Database | PostgreSQL 17 | All tables in schema `POSTGRES_SCHEMA` (default `expenses_01`), never `public` |
| Web server | Express (`apps/backend/src/web.js`) | Serves the built SPA. On the server the shared Nginx is in front |
| Runtime | Docker + docker compose | 2 services: `app`, `postgres` |
| Exchange rates | Frankfurter **v2**, `https://api.frankfurter.dev/v2/rates` (free, no key) | Cached in memory per date+pair |

**Ports**

| Service | Container | Host |
|---|---|---|
| App (pages and API) | 4004 | 1001 (`WEB_PORT`), and 3003 (`API_PORT`) bound to 127.0.0.1 |
| Postgres | 5432 | 8001 (`DB_HOST_PORT`), bound to 127.0.0.1 |

---

## 3. Project rules (keep these)

These come from `CLAUDE.md`. Carry them over to the new app:

1. **Never commit secrets.** `.env` and `database/connection/*` are gitignored. Commit only `*.example` files.
2. **Git flow:** start from `main`. Every feature gets a `feature/<name>` branch, commits, then a push.
3. **Every feature adds a skill** in `.claude/skills/<feature-name>/SKILL.md`.
4. **UI must support BM and English** (switch at the top) and **theme switching** (light/dark + accent colours).
5. **SQL patches** go in `database/script/NNN_name.sql`, with a rollback `NNN_name.rollback.sql` where possible. **Backups** go in `database/migration/`.
6. **No automatic migrations.** The app never runs DDL, migrations or restores at startup or deploy. The user runs patches by hand.
7. **Named schema.** Tables live in `POSTGRES_SCHEMA`. The pool sets `search_path`, so SQL uses plain table names and never `public.`.
8. **Multi-currency:** each transaction stores its own currency, the rate, and the amount in base currency.
9. **Auth:** username + password only (no Google, no email).
10. **Dummy data** contains `(dummy)` in its name or note, and test users start with `zz_`, so the export script can drop them.
11. **Backup button** = `pg_dump` into `database/migration/`. CSV import/export is a separate feature.
12. **Unpaid transactions never count** in totals or budgets.
13. **Variable expenses** start each month at amount 0 and unpaid. They can only be paid with an amount.
14. **"How it works" notes** (`help.js`) are updated in both languages whenever behaviour changes.
15. **Receipt rules:** see [section 10](#10-receipt-scanning).
16. **`ANTHROPIC_API_KEY`** lives only in `.env`: never in the DB, code, logs or docs.

---

## 4. Folder layout

```
.
├── CLAUDE.md, README.md
├── .env.example                      WEB_PORT, DB_HOST_PORT, APP_TZ, ANTHROPIC_API_KEY, JWT_SECRET
├── docker-compose.yml
├── Dockerfile                        builds the SPA and the API into one image
├── ansible/  .github/workflows/      installation on the server, CI and CD
├── apps/
│   ├── backend/                      tests in test/, run with test.sh
│   │   ├── package.json
│   │   └── src/
│   │       ├── index.js                  express app, route mounting, 10-min timer
│   │       ├── db.js                     pg Pool with search_path
│   │       ├── auth.js                   register/login/me/password, requireAuth, requireAdmin
│   │       ├── seed.js                   default categories for a new user
│   │       ├── rates.js                  Frankfurter v2 with cache
│   │       ├── payments.js               payment method list + normaliser
│   │       ├── recurring.js              monthly "not paid yet" generator + date helpers
│   │       ├── receipts/  index.js, free.js, parse.js, claude.js, category.js
│   │       └── routes/  transactions, recurring, categories, budgets, dashboard,
│   │                    receipts, settings, backup, data (CSV)
│   └── frontend/
│       ├── index.html, vite.config.js, package.json, public/icon-192.png, icon-512.png
│       └── src/
│           ├── main.jsx, App.jsx, store.jsx, api.js, i18n.js, help.js, styles.css
│           ├── currencies.js             currency list, payment list, date helpers, DATA_CHANGED event
│           ├── receipt.js                photo → JPEG shrink, receipt blob cache
│           ├── components: Modal, Avatar, Help, InstallButton, install.js, SidePanel,
│           │               FixedStatus, PayControl, Installment, Receipt
│           └── pages/  Auth, Dashboard, Transactions, Fixed, Budgets, Categories, Settings, Profile
├── database/
│   ├── connection/  db.env.example   (db.env gitignored)
│   ├── script/      001_init.sql + rollback, apply.sh, migration/ (export scripts + remove_dummy.sql)
│   └── migration/   backup dumps (gitignored)
└── .claude/skills/<feature>/SKILL.md
```

---

## 5. Data model

All tables live in the app schema. This is the state after patches 001–010 **plus** the columns section 20 needs (marked **new**); a new app can create it in one `001_init.sql`.

**Every column is `NOT NULL`** except these four: `transactions.recurring_id`, `transactions.recurring_month`, `recurring.total_payments` and `receipts.transaction_id`.

### users
| Column | Type | Notes |
|---|---|---|
| id | SERIAL PK | |
| username | VARCHAR(50) UNIQUE NOT NULL | lowercase, `^[a-z0-9_.-]{3,30}$`, cannot be changed |
| password_hash | TEXT NOT NULL | bcrypt (cost 10) |
| is_admin | BOOLEAN NOT NULL DEFAULT FALSE | first registered user = admin |
| base_currency | CHAR(3) NOT NULL DEFAULT 'MYR' | |
| language | VARCHAR(5) DEFAULT 'en' | `en` / `ms` |
| theme_mode | VARCHAR(10) DEFAULT 'light' | `light` / `dark` |
| theme_accent | VARCHAR(10) DEFAULT 'blue' | `blue/green/purple/orange/red/custom` |
| custom_accent, custom_bg | VARCHAR(7) NOT NULL DEFAULT '' | custom theme colours, `#rrggbb` lowercase or `''` (patch `002_custom_theme.sql`) |
| avatar | TEXT NOT NULL DEFAULT '' | `''`, `emoji:🐱` or `data:image/jpeg;base64,...` (≤300 KB) |
| token_version | INT DEFAULT 0 | **new**: goes in the JWT; +1 on password change logs out other devices |
| created_at | TIMESTAMPTZ DEFAULT NOW() | |

### categories
| Column | Type | Notes |
|---|---|---|
| id | SERIAL PK | |
| user_id | INT FK users ON DELETE CASCADE | |
| name | VARCHAR(60) | |
| type | VARCHAR(10) CHECK in (expense, income) | |
| icon | VARCHAR(10) DEFAULT '📦' | emoji |
| color | VARCHAR(9) DEFAULT '#6b7280' | `#rrggbb` |
| | UNIQUE (user_id, name, type) | |

Default categories seeded on register:
- Expense: Food 🍔 `#ef4444`, Transport 🚗 `#f59e0b`, Bills 💡 `#3b82f6`, Shopping 🛍️ `#a855f7`, Health 💊 `#10b981`, Entertainment 🎬 `#ec4899`, Other 📦 `#6b7280`.
- Income: Salary 💰 `#22c55e`, Bonus 🎁 `#14b8a6`, Other income ➕ `#6b7280`.

### transactions
| Column | Type | Notes |
|---|---|---|
| id | SERIAL PK | |
| user_id | INT FK users ON DELETE CASCADE | |
| category_id | INT FK categories (no cascade → category "in use") | |
| type | VARCHAR(10) expense/income | copied from category |
| amount | NUMERIC(14,2) | CHECK `amount > 0 OR (NOT paid AND amount = 0)` |
| currency | CHAR(3) | the transaction's own currency |
| rate_to_base | NUMERIC(18,8) DEFAULT 1 | 1 unit of `currency` in base currency |
| amount_base | NUMERIC(14,2) | `round(amount × rate, 2)` |
| tx_date | DATE | |
| note | TEXT DEFAULT '' | ≤500 chars; shop name from scans; fixed item name |
| payment_method | VARCHAR(20) DEFAULT 'cash' | see list below |
| paid | BOOLEAN NOT NULL DEFAULT TRUE | unpaid never counts |
| recurring_id | INT FK recurring ON DELETE SET NULL | set for fixed/variable entries |
| recurring_month | CHAR(7) | `YYYY-MM` the entry is **for**; NULL for an early settlement |
| kind | VARCHAR(10) DEFAULT 'normal' CHECK in (normal, fixed, variable) | **new**: set when the entry is created and kept after the fixed item is deleted; the dashboard's fixed vs daily split uses it |
| covers | INT DEFAULT 1 CHECK ≥1 | number of instalments paid (more than 1 = settled early) |
| created_at | TIMESTAMPTZ | |
| | INDEX (user_id, tx_date DESC); UNIQUE (recurring_id, recurring_month) | |

### recurring (fixed and variable items, instalments)
| Column | Type | Notes |
|---|---|---|
| id | SERIAL PK | |
| user_id | INT FK users CASCADE | |
| category_id | INT FK categories | |
| name | VARCHAR(80) | becomes the note of each entry |
| type | expense/income | |
| amount | NUMERIC(14,2) | CHECK `amount > 0 OR (variable AND amount = 0)` |
| currency | CHAR(3) | |
| payment_method | VARCHAR(20) DEFAULT 'transfer' | |
| due_day | INT 1–31 DEFAULT 1 | day 31 → last day of shorter months |
| total_payments | INT 1–600 NULL | NULL = no end; set = instalment |
| paid_before | INT ≥0 DEFAULT 0 | payments made before it was added to the app |
| last_month | CHAR(7) NOT NULL | newest month already generated |
| active | BOOLEAN DEFAULT TRUE | paused = no new entries |
| variable | BOOLEAN DEFAULT FALSE | expense only; amount 0 |
| created_at | TIMESTAMPTZ | |
| | INDEX (user_id) | |

### budgets
| Column | Type | Notes |
|---|---|---|
| id | SERIAL PK | |
| user_id | INT FK CASCADE | |
| category_id | INT FK categories CASCADE | expense categories only |
| amount | NUMERIC(14,2) > 0 | monthly limit in base currency, the same every month |
| | UNIQUE (user_id, category_id) | |

### savings (patch `003_savings.sql`)
| Column | Type | Notes |
|---|---|---|
| id, user_id | | user_id → users ON DELETE CASCADE |
| name | VARCHAR(60) NOT NULL | unique per user |
| icon, color | VARCHAR(10), VARCHAR(9) | |
| target | NUMERIC(14,2) | base currency, > 0, NULL = no target |
| target_date | DATE | NULL = no date |
| closed | BOOLEAN DEFAULT FALSE | finished |

`transactions` also gets `saving_id` → savings and the types `saving` (put in) and `withdraw` (taken out). Those rows have no category and are always paid.

### receipts
| Column | Type | Notes |
|---|---|---|
| id | SERIAL PK | |
| user_id | INT FK CASCADE | |
| transaction_id | INT FK transactions CASCADE, NULL | NULL until the transaction is saved; unattached ones are deleted after 1 day |
| position | SMALLINT DEFAULT 0 | order of photos (long receipt) |
| mime | VARCHAR(20) DEFAULT 'image/jpeg' | |
| data | BYTEA | JPEG, ≤4 MB, ~300 KB typical; part of backups |
| created_at | TIMESTAMPTZ | |
| | INDEX (user_id); INDEX (transaction_id) | |

Max **5 photos per transaction**.

### app_settings
Columns: `key VARCHAR(50) PRIMARY KEY`, `value TEXT`.

| key | value |
|---|---|
| `receipt_reader` | `free` (default) or `claude` |

`001_init.sql` must insert the `receipt_reader` = `free` row, and saving a setting should be an upsert; with a plain `UPDATE` and no row, saving silently does nothing.

### Fixed lists
- **Payment methods** (in order): `cash`, `debit_card`, `credit_card`, `qr_pay`, `ewallet`, `shopeepay`, `tiktokpay`, `transfer`. The legacy value `card` maps to `debit_card`.
- **Currencies in the picker:** MYR, USD, SGD, EUR, GBP, JPY, AUD, CNY, IDR, THB, INR, SAR, BND, HKD, KRW, AED, NZD, CAD, PHP, VND.

---

## 6. Business rules

### Money and currency
- `amount_base = round(amount × rate_to_base, 2)`. All totals, charts and budgets use `amount_base`.
- Rate: the user can type it; if empty, it's fetched from Frankfurter v2 for `tx_date`: `GET /v2/rates?date=YYYY-MM-DD&base=USD&quotes=MYR` → `[{ date, base, quote, rate }]`. Don't use the old `api.frankfurter.app` API: it has no SAR, BND, AED or VND. A future date uses today, for every transaction (the old app did this only for fixed items). If the fetch fails, the API returns `rate_unavailable` and the user types the rate.
- When the currency is the base currency, the rate is 1 and the rate field is hidden.
- **The base currency is locked after the user's first transaction, fixed item, budget or saving**, because saved `amount_base` values and budgets are not converted. `PUT /auth/me` then returns `base_currency_locked` (409).

### Paid / unpaid
- Normal transactions are created **paid**.
- Fixed/variable entries are created **unpaid** on the 1st of the month, dated on the due day.
- **Mark paid** (`/pay`): sets `paid=true`, **tx_date = today**, and fetches the rate for today. The payment counts in **the month the money moved**, which gives the remark "For January · Paid with February salary".
- **Undo paid** (`/unpay`): back to unpaid, dated on the due day of its `recurring_month` (clamped to month end).
- Unpaid entries from **earlier months** show at the top of the current month's list ("late"), with an "Overdue" label.

### Fixed monthly items
- **Create:** `start=this` → `last_month = previous month`, so this month's entry is created now. `start=next` → `last_month = this month`.
- **Generator** (runs every 10 min and right after create/resume): for each active item with `last_month < current month`, inserts one entry per missing month up to now (`ON CONFLICT DO NOTHING`), then advances `last_month`. Instalments stop when `paid_before + SUM(covers) ≥ total_payments`.
- **Edit:** the new values apply to **this month's unpaid entry and later months**. Paid and older entries keep theirs. A variable item keeps any amount already typed.
- **Pause:** no new entries. **Resume:** starts from the current month (skipped months are not filled in).
- **Delete:** removes unpaid entries. Paid history stays in Transactions (`recurring_id` → NULL).
- **Settle now** (instalments only): deletes all unpaid entries and inserts **one paid expense today** with `covers = remaining count` and the amount typed (default `remaining × amount`, editable for discounts). `last_month` moves back to before the oldest removed entry, so deleting the settlement brings them back. The item then counts as **Completed**.
- **Instalment progress:** `paid_count = paid_before + SUM(covers WHERE paid)`; months left = `total − paid_count`; still owed = `left × amount`.
- **Payment number** on a row: `paid_before + SUM(covers for entries up to this month)`, shown as `3 / 10`.

### Variable expenses
- Expense only. `amount = 0`, no instalments.
- Each month's entry has amount 0 and is unpaid. **Paying needs an amount** (`PUT /transactions/:id/pay {amount}`); otherwise the API returns `amount_needed`.
- Can be created from the **Variable** tab of the Add form or on the Fixed page.

### Savings
- A user can have several savings. The amount in one = SUM(put in) − SUM(taken out), and can never go below zero.
- **Balance = income − expenses − net savings of the month.** Putting money in is not spending: it is not in the expense total, charts or budgets. Taking out returns it to the balance.
- Target and date are optional. With both: per month = left ÷ months until the date (this month included).
- An empty saving can be closed (hidden from the form and the dashboard) and opened again. One with transactions cannot be deleted.

### Budgets
- One limit per expense category, used for every month.
- Spent = SUM(`amount_base`) of **paid** expenses in that category and month.
- Status: under 80% → "On track" ✓; 80% or more → "Near limit" 🔔; over 100% → "Over budget" ⚠️.

### Categories
- Unique per user + name + type.
- The **type can't be changed** once the category is used by a transaction, fixed item or budget (`in_use`); otherwise those rows keep the old type.
- Deleting a category that only has a budget also deletes the budget.
- A category used by transactions or fixed items **can't be deleted** (FK error 23503 → `in_use`).

### Users
- First registered user = admin; everyone after that is a normal user. The setting `REGISTRATION` can close it (admin rights are checked again in the DB on every admin request).
- Username fixed; password at least 6 characters; JWT valid for 30 days.
- Theme, language and accent are saved on the user and follow them to any device. The login page choice is kept on register.

### Time
- "Today" and the month boundary use `APP_TZ` (default `Asia/Kuala_Lumpur`) on the server. The frontend uses the browser's local date.

### Dummy data
- Test data must contain `(dummy)` in its note/name; test usernames start with `zz_`.

---

## 7. Function list (every feature)

### Auth and account
| # | Function | Where |
|---|---|---|
| A1 | Register (username, password, confirm); the first account is the admin. Keeps the language/theme picked on the login page | Auth page |
| A2 | Login | Auth page |
| A3 | Auto-login from stored token (`/auth/me`), logout on 401 | store |
| A4 | Logout | Sidebar bottom (desktop), Profile (phone) |
| A5 | Change password (current, new, confirm) | Profile |
| A6 | Upload profile photo (centre-cropped to 256×256 JPEG in the browser) | Profile |
| A7 | Choose an emoji avatar (16 choices) / remove photo | Profile |
| A8 | Set base currency (locked after the first transaction, fixed item or budget) | Settings |
| A9 | First user = admin | backend |
| A10 | Admin adds users, resets passwords, deletes users | Settings |

### Preferences (available everywhere, including the login page)
| # | Function |
|---|---|
| P1 | Language switch EN / BM (segmented control in the top bar) |
| P2 | Light / dark toggle (🌙 / ☀️) |
| P3 | Accent colour: 5 swatches (top bar on desktop, Settings card on phone) |
| P3b | Custom theme: the last swatch opens a dialog to pick any accent and background, with a light and dark preview |
| P4 | Saved to the user (server) and to localStorage (before login) |

### Dashboard
| # | Function |
|---|---|
| D1 | Greeting "Hello, {username}" + month name |
| D2 | Month picker (‹ month input ›) |
| D3 | KPI cards: Balance (+ % of income saved), Income (Δ% vs last month), Expense (Δ% vs last month), Average spend per day |
| D4 | Δ% compares the **same days** of last month for the running month, or the whole month for a finished one |
| D5 | Three rings in one row: Spent vs Saved, By category (top 4 + Other), Fixed vs Daily |
| D6 | Income and expenses, last 6 months (bar chart, chart/table toggle) |
| D7 | Spending by category (ranked bars with %) |
| D8 | Spending pace: running total by day, this month vs last month (line chart, chart/table toggle) |
| D9 | Budget status (meters, link to Budgets / "Set a budget") |
| D10 | Spending by payment method (ranked bars) |
| D11 | Empty state "Add your first transaction" |
| D12 | Reloads when data changes elsewhere (`data-changed` event) |

### Transactions (labelled "History" in the phone bottom bar)
| # | Function |
|---|---|
| T1 | List by month (‹ month ›), filter by type, by category, and text search on note |
| T2 | Income / expense totals for the filtered list (paid only) |
| T3 | Current month also lists earlier unpaid fixed entries at the top |
| T4 | Row shows date, category chip, receipt 🧾 button (with photo count), remark ("3 / 10 · For January · Paid with February salary"), "Not paid yet" badge, amount (and ≈ base amount when foreign), Mark paid, ✏️ edit, 🗑️ delete |
| T5 | Add transaction modal with 3 tabs: **Expense / Variable / Income** (edit shows only Expense/Income) |
| T6 | Expense/Income fields: amount, currency, exchange rate (only when foreign; empty = automatic), category (filtered by type), date, payment method, note, Paid/Received checkbox (edit of fixed or unpaid entries) |
| T7 | Variable tab fields: name, category (expense), due day, currency, payment method, first month (this/next) |
| T8 | Receipt box: 📷 Take photo / 🖼️ Gallery, thumbnail strip with ✕ remove and page numbers, up to 5 photos |
| T9 | Scan result line: "Filled in from receipt · Free reader / AI reader (fallback reason)" + guessed-total warning |
| T10 | Receipt viewer modal (all photos top to bottom, scrolls to the one tapped) |
| T11 | Opening from the phone camera button: opens Add and scans immediately |
| T12 | Fixed & variable checklist (see FixedStatus) under the filters |
| T13 | Delete with confirm |

### Fixed monthly
| # | Function |
|---|---|
| F1 | Groups: Fixed income, Fixed expenses, Variable expenses, Instalments, Completed |
| F2 | Item card: icon, name, "Due on day N", Paused tag, amount "per month" (or "— amount varies"), instalment progress |
| F3 | Actions: Edit, Settle now (instalments), Pause/Resume, Delete (confirm explains what is kept) |
| F4 | Add/Edit modal: Expense/Income tabs, name, amount per month (hidden for variable), currency, category, due day, payment method, "How long?" (no end / instalment / variable), already paid + total months (instalment), first month (add only), edit hint |
| F5 | Settle modal: remaining N × amount = total; amount you are paying (editable); hint |

### Fixed & variable checklist (on History)
| # | Function |
|---|---|
| C1 | Collapsible card (starts closed): "📅 Fixed & variable expenses this month", ✓ count · paid sum, ⏳ unpaid count, progress meter |
| C2 | Two columns: **Not paid yet** (Last month / Fixed / Variable) and **Paid** (Fixed / Variable / From last month) |
| C3 | Click an unpaid item → mark paid; click a paid one → undo |
| C4 | Variable unpaid item shows an amount box + Mark paid; clicking the row focuses the box |

### Side panel (every page)
| # | Function |
|---|---|
| S1 | 📋 tab on the right edge with a badge showing how many items are due; drag it up or down (position saved per device) |
| S2 | Panel "This month at a glance": Upcoming this month (with Overdue/Due date + Mark paid / amount box), Instalments (progress), Recent transactions (6), each with "View all" |
| S3 | Closes on outside click, Esc, ✕ or page change |

### Savings
| # | Function |
|---|---|
| V1 | Total saved, and the share of all targets reached |
| V2 | Card per saving: amount / target, %, bar, how much a month to be on time |
| V3 | Add / edit: name, target, date, icon, colour |
| V4 | Put in / Take out (dialog, or the Saving tab of the transaction form) |
| V5 | Close when empty, open again; delete when unused |
| V6 | Dashboard: savings card, "put into savings" under the balance, savings part in the first ring |

### Budgets
| # | Function |
|---|---|
| B1 | Month picker, "+ Add" |
| B2 | Total card: spent / budget |
| B3 | Card per budget: colour dot, icon, name, ✏️, 🗑️, progress bar (red when over), "Spent X / Y", "Left Z" or "Over Z" |
| B4 | Modal: category (expense) + monthly amount (upsert) |

### Categories
| # | Function |
|---|---|
| G1 | Two cards: Expense, Income, each listing colour dot, icon, name, Edit, Delete |
| G2 | Modal: name, type, icon (text/emoji), colour picker |
| G3 | Errors: name already used; in use (can't delete) |

### Settings
| # | Function |
|---|---|
| X1 | Accent colour card (phone only) |
| X2 | Base currency (disabled with a hint once locked) |
| X3 | Receipt reader radio: Free / AI (Claude). Admin only; AI disabled with a hint when no API key |
| X4 | CSV export / import (hint shows the columns, result "Imported N rows (✗ failed lines)") |
| X5 | Backup (admin): Create backup, list (name, size), Download, Delete |

### Help
| # | Function |
|---|---|
| H1 | "How it works" note at the top of each page: open on first visit, "Got it" hides it, ℹ️ next to the title shows it again (stored per device) |
| H2 | One-line 💡 hints in the Add form tabs, checklist and side panel |

### PWA
| # | Function |
|---|---|
| W1 | Installable (manifest, icons, service worker with auto update) |
| W2 | "⬇ Install" button in the top bar on phones until installed: native prompt on Android/Chrome, step-by-step modal on iOS, HTTPS notice |
| W3 | Phone bottom bar with a raised round 📷 **Scan** button in the middle |

### Admin and operations
| # | Function |
|---|---|
| O1 | pg_dump backup into `database/migration/` |
| O2 | Export scripts for production without dummy data (`export_clean.sh`, `export_full_dump.sh`, `export_schema_dump.sh`) |
| O3 | Health checks `GET /api/health/live` (runs) and `/api/health/ready` (tables, SQL files, backup folder) |
| O4 | Clean-up of unattached receipt photos older than 1 day |

---

## 8. API reference

Base `/api`. JSON in and out. Auth is `Authorization: Bearer <jwt>` on everything except `/health`, `/auth/register` and `/auth/login`. Errors look like `{ "error": "<code>" }`; the frontend translates the code with `t(code)`.

### Auth
| Method | Path | Body / query | Returns |
|---|---|---|---|
| GET | `/auth/setup` | | `{ open }`: true only while there are no users |
| POST | `/auth/register` | `username, password, language?, theme_mode?, theme_accent?` | `{ token, user }`. At most 10 new accounts per hour per IP. Errors: `registration_closed` (403), `too_many_accounts` (429), `username_taken` (409), `invalid_username`, `weak_password` |
| POST | `/auth/login` | `username, password` | `{ token, user }`. Error: `invalid_credentials` |
| GET | `/auth/me` | | `user` |
| PUT | `/auth/me` | any of `language, theme_mode, theme_accent, custom_accent, custom_bg, base_currency, avatar` | `user`. Errors: `bad_image`, `base_currency_locked` (409), `theme_patch_needed` (409: run `002_custom_theme.sql`) |
| PUT | `/auth/password` | `current, next` | `{ ok, token }` (other devices are signed out). Errors: `wrong_password`, `weak_password` |

`user` = `{ id, username, is_admin, base_currency, language, theme_mode, theme_accent, avatar }`

### Categories
| Method | Path | Notes |
|---|---|---|
| GET | `/categories` | ordered by type, name |
| POST | `/categories` | `name, type, icon, color`. Error: `category_exists` |
| PUT | `/categories/:id` | same body. Errors: `category_exists`, `in_use` (type change) |
| DELETE | `/categories/:id` | Error: `in_use` |

### Transactions
| Method | Path | Notes |
|---|---|---|
| GET | `/transactions?month=YYYY-MM&type=&category_id=&q=` | max 1000 rows. Each row adds `category_name, category_icon, category_color, receipt_ids[], total_payments, variable, payment_no` |
| GET | `/transactions/fixed-status?month=` | checklist rows with `grp` = `fixed`, `variable`, `earlier_unpaid`, `earlier_paid` |
| POST | `/transactions` | `type?, category_id, amount, currency, rate?, tx_date, note, payment_method, receipt_ids[]` → `{ id }`. Error: `rate_unavailable` (502) |
| PUT | `/transactions/:id` | same + `paid?`; `receipt_ids` given = replace the set (missing photos deleted) |
| PUT | `/transactions/:id/pay` | `{ amount? }`, required for variable entries. Sets paid, today, today's rate. Errors: `amount_needed`, `rate_unavailable` |
| PUT | `/transactions/:id/unpay` | back to unpaid on its due date |
| DELETE | `/transactions/:id` | |

### Recurring (fixed items)
| Method | Path | Notes |
|---|---|---|
| GET | `/recurring` | adds `paid_count, last_paid, category_*` |
| POST | `/recurring` | `name, type, category_id, amount, currency, payment_method, due_day, total_payments?, paid_before?, variable?, start: this/next` |
| PUT | `/recurring/:id` | same; updates this month's unpaid entry. Error: `bad_installment` |
| POST | `/recurring/:id/settle` | `{ amount }`. Error: `already_settled` (409) |
| PUT | `/recurring/:id/active` | `{ active: bool }` |
| DELETE | `/recurring/:id` | removes unpaid entries + the item |

### Savings
| Method | Path | Notes |
|---|---|---|
| GET | `/savings` | `id, name, icon, color, target, target_date, closed, saved, entries` |
| POST, PUT `/:id` | `/savings` | `name, icon, color, target, target_date`. Error: `saving_exists` |
| PUT | `/savings/:id/closed` | `{ closed }`. Error: `saving_not_empty` |
| DELETE | `/savings/:id` | Error: `saving_in_use` |

Money moves use `/transactions` with `type: saving / withdraw` and `saving_id`. Errors: `saving_short`, `saving_closed`.

### Budgets
| Method | Path | Notes |
|---|---|---|
| GET | `/budgets?month=` | `id, category_id, amount, name, icon, color, spent` |
| PUT | `/budgets` | `category_id, amount` (upsert) |
| DELETE | `/budgets/:id` | |

### Dashboard
`GET /dashboard?month=YYYY-MM` returns:
```json
{
  "month": "2026-12",
  "income": 0, "expense": 0, "fixed_expense": 0, "saved": 0,   // saved = net put into savings
  "savings": [ /* open savings, as in GET /savings */ ],
  "by_category": [{ "name", "icon", "color", "total" }],
  "by_payment":  [{ "payment_method", "total" }],
  "series":      [{ "month": "YYYY-MM", "income", "expense" }],   // 6 months
  "daily":       [{ "month", "day", "income", "expense" }],       // selected + previous month
  "recent":      [ /* 6 latest paid transactions */ ],
  "pending":     [{ "id", "type", "amount", "currency", "tx_date", "note", "category_icon", "variable" }]
}
```
All numbers count **paid** rows only, except `pending`.

### Receipts
| Method | Path | Notes |
|---|---|---|
| POST | `/receipts` | `{ image: "data:image/jpeg;base64,...", scan: bool, with: [earlier ids] }` → `{ id, reader, fallback, not_receipt, total_guessed, fields: { amount, tx_date, note, currency, category_id } }` or `{ id, scan_failed }` |
| GET | `/receipts/:id` | the JPEG (owner only), cached privately for 1 day |

### Settings
| Method | Path | Notes |
|---|---|---|
| GET | `/settings` | `{ receipt_reader, claude_available }` |
| PUT | `/settings` | admin; `{ receipt_reader: free/claude }` |

### Users (admin)
| Method | Path | Notes |
|---|---|---|
| GET | `/users` | `{ id, username, is_admin, created_at }` |
| POST | `/users` | `username, password`. Errors: `username_taken`, `invalid_username`, `weak_password` |
| PUT | `/users/:id/password` | `{ password }`; signs that user out. Error: `own_account` |
| DELETE | `/users/:id` | removes the user and all their data. Error: `own_account` |

### Backup (admin)
| Method | Path | Notes |
|---|---|---|
| GET | `/backup` | list `{ name, size, created }` |
| POST | `/backup` | runs pg_dump of the app schema → `backup_YYYYMMDD_HHMMSS_xxxx.sql` |
| GET | `/backup/:name` | download |
| DELETE | `/backup/:name` | |

### Data (CSV)
| Method | Path | Notes |
|---|---|---|
| GET | `/data/export` | `date,type,category,amount,currency,rate,note,payment_method,paid` (UTF-8 BOM) |
| POST | `/data/import` | `Content-Type: text/csv`, ≤10 MB, `?skip_duplicates=1`; creates missing categories; `{ imported, skipped, failed: [line numbers] }` |

### Health
`GET /api/health/live` → `{ status: "ok" }`. `GET /api/health/ready` → the same, or 503 `{ status: "not_ready" }`.

---

## 9. Background jobs

One timer in the API process, run at startup and **every 10 minutes**:
1. `generateAll()`: creates missing monthly entries for active fixed items. One failing item (for example no exchange rate) doesn't stop the others; it's retried on the next run. The item must show a "rate unavailable" warning on the Fixed page until its entry is created (the old app only logged it).
2. Deletes receipts with `transaction_id IS NULL` older than 1 day.

---

## 10. Receipt scanning

### Flow
1. The browser shrinks the photo to a **JPEG of at most 1600 px, quality 0.82** (white background), as a data URL.
2. `POST /receipts {image, scan: true, with: [ids of earlier photos]}`. The photo is saved unattached and all photos are read **together as one receipt**.
3. The form is filled only where a field is **empty, still at its default, or was filled by an earlier scan**. **Never overwrite what the user typed.**
4. On save, `receipt_ids` attaches the photos in order. Editing an existing transaction uploads without scanning.

### Two readers (chosen app-wide by admin)
| | Free | AI (Claude) |
|---|---|---|
| Engine | sharp (rotate, 2× upscale if small, grayscale, CLAHE) + Tesseract `eng+msa`, run twice (`--psm 6` block and `--psm 11` sparse) | `@anthropic-ai/sdk`, model `claude-opus-5-5`, structured output (zod schema), low effort, server-side fallback beta |
| Output | merchant, date, total + `totalBy` (`total` / `subtotal` / `guess`), currency | `is_receipt, merchant, date, total, currency, category` |
| Cost | free | paid per receipt |

- **The AI reader must always fall back to the free reader** on any error, or when there's no key. The response says which reader was used and why: `fallback: no_key | ai_failed`.
- The UI shows "Free reader" / "AI reader" and the fallback reason.

### Parsing rules (free reader)
- **Total** comes from a line matching Total / Grand Total / Jumlah / Net Total / Amount Due / To Pay / Perlu Dibayar. Strong phrases win, and the **last** match wins (after rounding). Tax or rounding words **after** a total phrase don't disqualify it: "Total (Incl. SST)" and "Total after rounding" are totals (the old parser wrongly skipped them).
- These lines are **never** the total: subtotal, tax / SST / GST (including "Total SST" and "Total Tax"), service charge, discount, rounding, cash, tendered, change / baki, qty.
- No total line → use the subtotal, otherwise the largest amount (excluding payment lines) → `total_guessed: true`, and the form warns.
- **Date:** ISO first, then day-first (Malaysia: 05/12/2026 = 5 Dec), then month names (EN + BM: Mac, Mei, Ogos, Okt, Dis). Never in the future.
- **Shop:** scored from the top 10 lines, before the address/phone/first price; skips headings, addresses and contact lines; strips "Sdn Bhd"; title-cases ALL CAPS.
- **Currency:** RM / MYR / ringgit → MYR, S$ → SGD, US$ → USD, ฿ → THB, Rp → IDR; otherwise the base currency is kept.

### Category suggestion
1. The user's most-used category for past notes containing the shop's first word (4+ letters).
2. Otherwise a keyword table (Malaysian brands): Transport (Petronas, Shell, Touch 'n Go, toll, LRT…), Health (Guardian, Watsons, klinik…), Bills (TNB, Syabas, Unifi, Maxis…), Entertainment (GSC, TGV, Netflix…), Shopping (Mr DIY, Uniqlo, Shopee…), Food (restoran, mamak, KFC, Tealive, Lotus, AEON, 7-Eleven…).

### Re-testing
After changing a reader, test with **real receipt photos** (faded, curled, long, multi-photo), not only synthetic ones.

---

## 11. UI: app shell and layout

> **Look: "Modern wallet".** A large balance card in the accent colour, white rounded cards, line icons, big clear numbers and smooth animation (section 15). In the sketches below, emoji such as 📊 📷 ✏️ 🗑️ ℹ️ 📋 stand for **line icons** (`Icon.jsx`). Real emoji are only used for things the user picks: category icons and avatars.

### Desktop (wider than 860 px)
```
┌──────────────┬─────────────────────────────────────────────────────────────┐
│ 💰 Expenses  │  TOP BAR (sticky)                                            │
│   Tracker    │                    [avatar username] [⬇Install] [EN|BM] 🌙 ●●●●● │
│              ├─────────────────────────────────────────────────────────────┤
│ 📊 Dashboard │                                                         ┌──┐│
│ 💸 Transact. │   CONTENT (max-width 1240px, centred, padding 28px)     │📋││ ← side panel tab
│ 📅 Fixed     │                                                         │ 3││   (draggable, badge)
│ 🎯 Budgets   │   Page head: H1 + ℹ️ ............ [actions]               └──┘│
│ 🏷️ Categories│   How-it-works note (dismissable)                            │
│ ⚙️ Settings  │   Cards / grids                                              │
│              │                                                              │
│ 🚪 Logout    │                                                              │
└──────────────┴─────────────────────────────────────────────────────────────┘
  sidebar 236px, sticky, full height; an accent marker slides to the active item
```

### Phone (860 px or narrower)
```
┌─────────────────────────────────────┐
│ 💰 Expenses   [av] [⬇] [EN|BM] 🌙   │ ← top bar (no swatches, brand text hidden under 420px)
├─────────────────────────────────────┤
│  CONTENT (padding 16px, 128px bottom) │
│  single column grids               ┌┐│
│  table hides Note & Payment cols   │📋 ← tab stays above bottom bar
│                                    └┘│
├─────────────────────────────────────┤
│ 📊   💸    📅   ( 📷 )   🎯   🏷️   ⚙️  │ ← fixed bottom bar, safe-area padding
│ Home History Fixed  Scan Budgets Cat Settings │
└─────────────────────────────────────┘
  📷 Scan = raised 58px round accent button, overlaps the bar by 30px, 4px ring in the card colour; a soft marker slides to the active tab
```
- Sidebar is hidden; logout moves to Profile.
- Username text in the top bar is hidden; only the avatar shows.
- Accent swatches move to a card on Settings.

### Navigation
| Route | Sidebar label (EN/BM) | Bottom bar (EN/BM) | Icon |
|---|---|---|---|
| `/` | Dashboard / Papan pemuka | Home / Utama | house |
| `/transactions` | Transactions / Transaksi | History / Rekod | receipt |
| `/fixed` | Fixed / Tetap | Fixed / Tetap | calendar |
| (camera) | – | Scan / Imbas | camera |
| `/budgets` | Budgets / Bajet | Budgets / Bajet | target |
| `/savings` | Savings / Simpanan | Savings / Simpan | piggy bank |
| `/categories` | Categories / Kategori | – (opens from Settings) | tags |
| `/settings` | Settings / Tetapan | Settings / Tetapan | gear |
| `/profile` | via avatar in the top bar | via avatar | – |
| `*` | redirect to `/` | | |

### Login screen
```
┌ accent panel ───────────────┐          [EN|BM] 🌙 ●●●●●   ← same top controls
│ Expenses Tracker            │
│                             │   Expenses Tracker
│     (stack of cards)        │   Login
│                             │   Username [______________]
│ Know where your money goes. │   Password [______________]
│ Income, bills and receipts… │   (Confirm password – register)
└─────────────────────────────┘   [        Login         ]
                                  Need an account? Ask the admin
```
Phone: the accent panel is a shorter block on top, and the form is under it.

---

## 12. UI: pages, screen by screen

Every page starts with a **page head**: `H1 + ℹ️ help button`, a spacer, and the main action button on the right. Then the **How it works** note.

### 12.1 Dashboard
```
Hello, ali ℹ️                                   [‹] [2026-12 ▾] [›]
December 2026
[How it works note]

┌ Balance (hero) ┐┌ ● Income ─────┐┌ ● Expense ────┐┌ Avg spend/day ┐   4 KPI cards
│ RM 1,200.00    ││ RM 5,000.00   ││ RM 3,800.00   ││ RM 158.33     │   (2×2 under 1100px; see 15)
│ 24% saved      ││ ▲ 5% vs same  ││ ▼ 3% vs same  ││ over 24 days  │
└────────────────┘└───────────────┘└───────────────┘└───────────────┘

┌ Spent vs saved ┐┌ By category ──┐┌ Fixed vs daily ┐   3 rings, ALWAYS one row
│   ◯ 76%        ││   ◯ 32% Food  ││   ◯ 40% fixed  │   legend: colour, name, %, amount
│ of income      ││ legend top 4  ││ legend         │
└────────────────┘└───────────────┘└────────────────┘

┌ Income and expenses, last 6 months  [Show table] ┐┌ Spending by category ┐
│ legend ■ Income ■ Expense                        ││ 🍔 Food  RM800  32%  │
│ grouped bar chart                                ││ ████████████         │
└──────────────────────────────────────────────────┘└──────────────────────┘
┌ Spending so far  [Show table] ───────────────────┐┌ Budget status  View all ┐
│ line: this month (expense colour) vs last (grey) ││ 🍔 Food   🔔 Near limit │
│ x ticks 1,5,10,15,20,25,30                       ││ ▓▓▓▓▓▓▓▓░░ RM400/RM500  │
└──────────────────────────────────────────────────┘└─────────────────────────┘
┌ Spending by payment method (full width) ┐
│ ranked bars                             │
└─────────────────────────────────────────┘
```
- Empty state card: "Add your first transaction" + hint.
- While a new month loads, the old content stays dimmed (`refetching`).
- Ring parts have a 2 px gap; hovering shows "label: % · amount".

### 12.2 Transactions / History
```
Transactions ℹ️                                        [+ Add transaction]
[How it works note]
┌ filters card ─────────────────────────────────────────────────────────┐
│ [‹][2026-12][›] [All ▾] [Category: All ▾] [Search____]   +RM5,000 −RM3,800 │
└───────────────────────────────────────────────────────────────────────┘
┌ 📅 Fixed & variable expenses this month   ✓ 4 · RM1,200   ⏳ 2      ▼ ┐
│ ▓▓▓▓▓▓▓▓▓▓▓░░░░ progress                                              │
│ (open) Not paid yet (2)            │ Paid (4)                         │
│   Last month · 1                   │   Fixed · 3                      │
│   [☐ 🏠 Rent  Due 1 Dec  RM900]    │   [☑ 📱 Unifi ✓ Paid 3 Dec RM129]│
│   Variable · 1                     │   From last month · 1            │
│   [☐ 💡 TNB  Due 15 Dec] [RM __][Mark paid]                           │
└───────────────────────────────────────────────────────────────────────┘
┌ table ────────────────────────────────────────────────────────────────┐
│ Date       Category                       Note    Payment  Amount   ⋯  │
│ 2026-12-03 [🍔 Food] 🧾2                   KFC     Cash     −RM25.90 ✏️🗑️│
│ 2026-12-01 [🏠 Bills] 3 / 10 · For Nov ·  ...     Transfer −RM900 [Mark paid] ✏️🗑️ │
│            Not paid yet (amber badge)                     ≈ RM… if foreign│
└───────────────────────────────────────────────────────────────────────┘
```
Phone: the Note and Payment columns are hidden, and the note moves under the category.

**Add / Edit modal**
```
Add
┌ receipt box ─────────────────────────────────────────┐
│ [thumb1 ✕ ①][thumb2 ✕ ②]  Long receipt? Add a photo  │
│                           [📷 Take photo][🖼️ Gallery] │
└──────────────────────────────────────────────────────┘
✓ Filled in from receipt · AI reader (fallback: …)  ⚠️ total guessed
[ Expense | Variable | Income ]     ← segmented, full width
💡 tab hint
Amount [______]  Currency [MYR▾]
Exchange rate (USD → MYR) [auto]    ← only when not base currency
Category [▾]
Date [____]  Payment method [▾]
Note [______________]
☐ Paid / Received                   ← edit of fixed/unpaid only
error
[Save] [Cancel]
```
Variable tab: 💡 hint, Name, Category, Due day + Currency, Payment + First month. No receipt box.

### 12.3 Fixed monthly
```
Fixed monthly ℹ️                                              [+ Add]
[How it works note]
┌ Fixed income ───────────────┐┌ Fixed expenses ─────────────┐   2-column grid (g2e)
│ 💰 Salary   Due on day 25   ││ 🏠 Rent  Due on day 1        │
│             RM5,000 /month  ││          RM900 per month     │
│ [Edit][Pause][Delete]       ││ [Edit][Pause][Delete]        │
└─────────────────────────────┘└──────────────────────────────┘
┌ Variable expenses ──────────┐┌ Instalments ────────────────┐
│ 💡 TNB  Due on day 15       ││ 🚗 Car loan Due on day 5    │
│         — amount varies     ││   RM1,000 per month         │
│ [Edit][Pause][Delete]       ││   3 / 60 paid  ▓░░░░░░      │
└─────────────────────────────┘│   57 months left · RM57,000 still to pay │
┌ Completed ──────────────────┐│ [Edit][Settle now][Pause][Delete] │
└─────────────────────────────┘└──────────────────────────────┘
Paused items are dimmed and show "· Paused".
```
Add/Edit modal: `[Expense|Income]`, Name (placeholder "e.g. Salary, Insurance, ShopeePay"), Amount per month + Currency, Category, Due day + Payment method, **How long?** (Every month, no end date / Instalment, fixed number of months / Variable), Months already paid + Total months, First month to add (This month/Next month) or the edit hint.

Settle modal: "Remaining: 57 × RM1,000 = **RM57,000**", amount input, hint, `[Record as paid] [Cancel]`.

### 12.4 Budgets
```
Budgets ℹ️                                  [2026-12 ▾] [+ Add]
Budgets count expenses in your base currency.
┌ Total: Spent / Monthly budget ─┐
│ RM1,450 / RM2,000              │
└────────────────────────────────┘
┌ ● 🍔 Food            ✏️ 🗑️ ┐┌ ● 🚗 Transport       ✏️ 🗑️ ┐
│ ▓▓▓▓▓▓▓▓░░                  ││ ▓▓▓▓▓▓▓▓▓▓▓ (red, over)     │
│ Spent: RM400 / RM500  Left RM100 ││ Spent: RM350 / RM300 Over RM50 │
└─────────────────────────────┘└─────────────────────────────┘
```

### 12.5 Categories
Two cards side by side, **Expense** and **Income**. Each row: `● 🍔 Food ........ [Edit] [Delete]`.
Modal: Name, Type, Icon (text), Colour (colour picker).

### 12.6 Settings
2-column grid of cards:
- **Accent colour** (phone only): 5 large swatches.
- **Base currency**: select; disabled with a hint once locked.
- **Receipt reader**: two radio options with bold name and grey hint. AI is greyed out with "add ANTHROPIC_API_KEY" text when there's no key; non-admins see "Admin only".
- **Data (CSV)**: columns hint, `[⬇️ Export CSV] [⬆️ Import CSV]`.
- **Backup (server migration)**: admin only. Hint, `[💾 Create backup]`, then a list `name / size [Download] [🗑️]`.

A flash chip next to the title shows "Saved" or the import result for 4 seconds.

### 12.7 Profile
Two cards:
- **Avatar card**: 96 px avatar + username + "Your username cannot be changed.", `[Upload photo] [Remove]`, "Or choose an avatar" with a 16-emoji grid (8 columns, 6 on phone; the selected one is highlighted).
- **Change password**: current / new / confirm, status line, `[Change password]`, then `[🚪 Logout]`.

### 12.8 Side panel
```
                         ┌──────────────────────────────┐
     backdrop (click     │ This month at a glance    ✕ │  width 390px (88vw on phone)
     closes)             │ 💡 hint                      │  slides in from the right
                         │ Upcoming this month View all │
                         │ 🏠 Rent  Overdue 1 Dec −RM900 [Mark paid] │
                         │ 💡 TNB   Due 15 Dec  [RM__][Mark paid]   │
                         │ Instalments          View all │
                         │ 🚗 Car loan 3 / 60 paid ▓░░  │
                         │ Recent transactions View all │
                         │ 🍔 Food 3 Dec · KFC −RM25.90 │
                         └──────────────────────────────┘
```

---

## 13. UI: shared components

| Component | Purpose |
|---|---|
| `AppProvider` / `useApp()` | user, ready, lang, mode, accent, `t(key)`, `pref(patch)`, `login`, `logout`, `fmt(amount, currency)` (Intl currency, `ms-MY` / `en-MY`) |
| `api(path, {method, body, raw})` | fetch wrapper: JSON, Bearer token, clears the token and reloads on 401, throws `Error(code)` |
| `download(path, filename)` | authorised blob download |
| `Modal({title, onClose})` | dialog: centred on wide screens, slides up from the bottom on phones; click outside, ✕ or Esc closes |
| `Icon({n, size})` | every line icon, by meaning (`lucide-react`) |
| `Feedback`: `toast(text, error)`, `confirmBox(text)` | short message at the bottom; "Are you sure?" dialog before every delete (replaces the browser's own alert/confirm) |
| `motion.jsx`: `CountUp`, `Seg`, `Skeleton`, `reducedMotion()` | counting numbers, buttons with a sliding marker, loading placeholders, the "reduce motion" check |
| `TopControls` | Install button, EN/BM segment, theme toggle, swatches |
| `Swatches` | 5 accent buttons |
| `Avatar({user, size})` | photo, emoji, or first letter |
| `HelpButton` / `HelpNote({page})` | "How it works" toggle (localStorage `help_<page>`) |
| `SidePanel` | see 12.8 |
| `FixedStatus({month})` | checklist on History |
| `PayControl({row, compact, inputRef})` | Mark paid button, or amount box + button for variable entries |
| `Installment({p, showName})` | "3 / 10 paid", meter, months left, still owed |
| `ReceiptImage`, `ReceiptViewer`, `PhotoButtons` | blob-loaded receipt image, full viewer, camera/gallery inputs |
| `CameraButton` | phone bottom-bar scan; navigates to `/transactions` with `{state: {photo}}` |
| `InstallButton` | PWA install (see 16) |
| `currencies.js` | `CURRENCIES`, `PAYMENTS`, `today()`, `monthNow()`, `shiftMonth()`, `DATA_CHANGED` + `dataChanged()` |

**Refresh between pages:** after any change, call `dataChanged()`, which fires a `data-changed` window event. Dashboard, Transactions, FixedStatus and SidePanel listen for it and reload.

**Dashboard pieces:** `Donut`, `Donuts`, `ChartCard` (chart ⇄ table toggle with legend), `RankedBars`, `Delta`, `ChartTip`.

---

## 14. Language (BM / English)

- One dictionary `i18n.js`: `dict.en` and `dict.ms` hold the same keys. `t(k)` falls back to English, then to the key itself.
- **API error codes are dictionary keys** (`invalid_credentials`, `rate_unavailable`, `amount_needed`, `in_use`…), so errors are always translated.
- Placeholders inside strings: `{n}`, `{m}`, `{d}` replaced in code.
- `help.js` holds the "How it works" bullet lists per page, in `en` and `ms`.
- Number/date locale: `ms-MY` or `en-MY`.
- `document.documentElement.lang` follows the language.

Main terms:

| EN | BM |
|---|---|
| Dashboard / Home | Papan pemuka / Utama |
| History | Rekod |
| Fixed monthly | Bulanan tetap |
| Variable | Berubah |
| Budgets | Bajet |
| Categories | Kategori |
| Settings | Tetapan |
| Not paid yet | Belum dibayar |
| Mark paid | Tanda dibayar |
| Instalments | Ansuran |
| Settle now | Selesaikan sekarang |
| Scan | Imbas |
| This month at a glance | Ringkasan bulan ini |

---

## 15. Themes and design tokens

The theme is set with `data-theme` (`light`/`dark`) and `data-accent` on `<html>`.

All values are in `apps/frontend/src/styles.css` (tokens at the top). Main ones:

```css
:root {
  --bg:#f2f4f8; --card:#fff; --field:#f6f7fa; --text:#131a2a; --muted:#5d6880; --border:#e3e7ef;
  --accent; --accent-soft; --on-accent:#fff;   /* text on the accent: white (light), near black (dark) */
  --hero-a; --hero-b;                          /* gradient of the balance card, logo, scan button, login panel */
  --green:#15803d; --red:#dc2626; --radius:20px;
  /* charts: fixed, colour-blind safe, NOT tied to accent */
  --chart-income:#257de0; --chart-expense:#f47230; --chart-context:#94a3b8;
  --chart-grid:#e8ecf3; --chart-axis:#c3ccd9; --near:#d99000; --chart-fixed:#a8420e;
}
[data-theme=dark] {
  --bg:#0b101a; --card:#151c2a; --field:#1b2434; --text:#e8ecf5; --muted:#95a1b8; --border:#263145;
  --on-accent:#0b101a; --green:#4ade80; --red:#f87171;
}
```

| Accent | Light accent / soft | Dark accent / soft | Hero gradient (both) |
|---|---|---|---|
| blue | #2563eb / #e4ecfd | #6b9dff / #1b2a4d | #2563eb → #1e3a9e |
| green | #15803d / #dff5e6 | #34d399 / #143327 | #15803d → #0d4a2a |
| purple | #7c3aed / #eee8fd | #a78bfa / #2a2150 | #7c3aed → #47209b |
| orange | #c2410c / #fdebdf | #fb923c / #3a2415 | #c2410c → #7c2d12 |
| red | #e11d48 / #fde5ea | #fb7185 / #3d1a24 | #dc1c46 → #85122f |

- **Custom theme** (`theme_accent = 'custom'`): `theme.js` turns the picked accent and background into all the tokens above. The hue is kept; lightness changes until text is readable. The background is a soft tint, with its own light and dark version.
- Text contrast is at least 4.5:1 in every accent and in both modes. Check it again after changing a colour.
- Font: Figtree (bundled with the app through `@fontsource-variable/figtree`, no outside requests), then `system-ui`.

### Animation ("smooth")
| What | How |
|---|---|
| Page change | page head and cards rise in, one after another |
| Balance, income, expense, average | count up to the new value (0.75 s) |
| Rings, bars, lines, progress bars | draw in |
| Menu and segmented buttons | the marker slides to the chosen one |
| Dialogs, side panel, messages | glide in and out |
| Ticking a bill | the box pops and the tick draws |
| Deleting a transaction | the row slides away |
| Theme and accent | colours fade over |

When the device asks for **reduced motion**, all of it is off (CSS, counting numbers and charts).

### Layout
- Breakpoints: **1100 px** (KPIs 2×2), **860 px** (phone layout; first and last KPI cards full width, the other two side by side), **700 px** (side panel 88vw, checklist 1 column), **420 px** (hide brand text).
- Building blocks: `.card`, `.btn` (`primary`, `sm`, `danger`), `.seg` (segmented), `.chip`, `.meter` (`ok`/`near`/`over`), `.bar`, `.rank`, `.list-item`, `.grid g2 / g2e / g3`, `.row`, `.muted`, `.pos` (green), `.neg` (red), `.unpaid` (amber badge), `.warn`.

---

## 16. PWA and install

- `vite-plugin-pwa`, `registerType: 'autoUpdate'`. Manifest: name "Expenses Tracker", short name "Expenses", theme `#2563eb`, background `#fff`, `display: standalone`, icons 192 and 512 (maskable).
- Workbox `navigateFallbackDenylist: [/^\/api\//]`. Express serves `/sw.js` with `Cache-Control: no-cache`.
- `install.js` catches `beforeinstallprompt` early and remembers `appinstalled`.
- The Install button appears only on phones and only until the app is installed. On Android it shows the native prompt; on iOS (or with no prompt) it opens a modal with steps (Share → Add to Home Screen) and a note that **HTTPS is required** when the page isn't a secure context.
- The camera inputs use `accept="image/*" capture="environment"`.

---

## 17. Infrastructure (Docker, env)

**docker-compose.yml**
- `postgres` (postgres:17-alpine): volume `pgdata`, healthcheck `pg_isready`, env from `database/connection/db.env`.
- `app` (`./Dockerfile`), ports `${WEB_PORT:-1001}:4004` and `127.0.0.1:${API_PORT:-3003}:4004`: env from `.env` + `db.env`, volume `./database/migration:/app/migration`, waits for a healthy postgres.

**Image:** a first stage builds the SPA; then `node:22-alpine3.25` + `postgresql17-client` (match the server version; keep the Alpine version pinned, because each Alpine release only ships some client versions) + `tesseract-ocr`, `tesseract-ocr-data-eng`, `tesseract-ocr-data-msa`.

**Pages (`apps/backend/src/web.js`):** SPA fallback to `index.html`, 404 for missing `/assets/` files, security headers. The upload limit is 10 MB in Express and in the shared Nginx of the server.

**`.env.example`**
```
WEB_PORT=1001
API_PORT=3003
DB_HOST_PORT=8001
API_BIND=127.0.0.1
APP_UID=1000
APP_GID=1000
APP_TZ=Asia/Kuala_Lumpur
ANTHROPIC_API_KEY=
JWT_SECRET=change_me_long_random
```
**`database/connection/db.env.example`**
```
POSTGRES_USER=appuser
POSTGRES_PASSWORD=change_me
POSTGRES_DB=pdb
POSTGRES_HOST=postgres
POSTGRES_PORT=5432
POSTGRES_SCHEMA=expenses_01
```

**First run**
```bash
cp .env.example .env; cp database/connection/db.env.example database/connection/db.env   # edit values
docker compose up -d postgres
database/script/apply.sh         # creates the schema and runs the patches (never the rollbacks)
docker compose up -d --build     # open http://localhost:1001
```

---

## 18. Backup, CSV and moving to production

- **Backup button** (admin): `pg_dump --clean --if-exists --no-owner` → `database/migration/backup_YYYYMMDD_HHMMSS.sql`. List, download and delete in Settings. **Restoring is manual** (`psql -f file.sql`).
- **CSV** (per user): export all transactions; import files up to 10 MB (no row limit); missing categories are created; failed line numbers are reported. Duplicates can be skipped. **It is not a full backup:** receipts, links to fixed items and variable bills without an amount are not included.
- **Production without dummy data** (`database/script/migration/`):
  - `export_clean.sh`: copies the DB to a temporary database, runs `remove_dummy.sql` (deletes `zz_` users, `(dummy)` transactions and fixed items, all budgets, unattached receipts), checks that no dummy rows are left, then dumps.
  - `export_full_dump.sh`: a dump that also creates the user, database and schema.
  - `export_schema_dump.sh`: schema-only dumps.

---

## 19. CI/CD

- **CI** (on PR and push to `main`): the frontend runs `npm install` + build + Docker build; the backend runs install + `node --check` on every file + Docker build.
- **CD**: see `.claude/skills/deployment/SKILL.md`.
- One frontend Dockerfile and one nginx config for every environment.

---

## 20. Improvements to build in from day one

These come from the audit of the current app. Build them into the new one instead of fixing them later.

**Security**
1. Commit `package-lock.json` and use `npm ci` everywhere.
2. Publish Postgres as `127.0.0.1:8001:5432` (or not at all in production).
3. Rate-limit `/auth/login` and `/auth/register` (for example 10 per minute per IP). Set Express `trust proxy` to the number of proxies in front of it (1 for nginx alone); otherwise every user shares the nginx IP and one limit. Registration closes after the first user; the admin creates the others.
4. Accept the token **only** from the `Authorization` header (no `?token=`).
5. Use `users.token_version` (section 5): check it in `requireAuth` so a password change logs out other devices and deleted users are rejected.
6. Create the first admin atomically (in a transaction with a lock, or `INSERT ... SELECT NOT EXISTS`).
7. Security headers in nginx: CSP, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `frame-ancestors 'none'`. The CSP needs `img-src 'self' data: blob:` (avatars and receipt photos). An nginx `location` with its own `add_header` (such as `/sw.js`) drops the server-level headers, so repeat them there. Turn on gzip.
8. Run the API container as a non-root user.
9. Escape CSV cells starting with `= + - @` on export.
10. Cap unattached receipt photos per user and run at most 1–2 Tesseract jobs at a time (a queue).
11. In CD, pin the SSH host key in a secret instead of `ssh-keyscan`.

**Reliability and correctness**
1. Validate every id and query param (zod schemas per route) → 400, never a Postgres cast error → 500.
2. Error handler: pass through `err.status` (400 bad JSON, 413 too large).
3. Mount routes explicitly; don't swallow `MODULE_NOT_FOUND`.
4. Handle `'error'` on the backup write stream; use a unique backup name.
5. Use the same server "today/month" helper (`APP_TZ`) everywhere, including the dashboard and budget defaults.
6. Make transaction insert + receipt attach one DB transaction.
7. Fetch exchange rates **before** opening a DB transaction (no network calls while holding locks).
8. Start listening first, then run the first background tick.
9. Allow editing the note/category of an unpaid variable entry without an amount.
10. Use `transactions.kind` (section 5) so deleting a fixed item doesn't change past dashboard splits.
11. CSV import: optional duplicate detection (same date + amount + note). The `rate` column keeps exchange rates; amount-0 entries are left out; large files are saved in batches.
12. Graceful shutdown (close the pool on SIGTERM).

**Quality**
1. **Tests from the start:** unit tests for `parse.js` (real receipt text fixtures), the recurring generator, settle/pay/unpay, and the money maths; API tests against a throwaway Postgres in CI.
2. Lint + format (ESLint + Prettier) in CI.
3. One nginx config and one frontend Dockerfile for dev and prod.
4. Consider TypeScript for shared types (API responses, i18n keys).
5. Document the CI/CD flow in the README.

---

## 21. Build order checklist

Each step = one `feature/<name>` branch + a skill in `.claude/skills/<name>/SKILL.md` + updated help notes (EN + BM).

- [x] **project-setup**: repo, `.gitignore`, `.env.example`, `db.env.example`, compose (nginx/api/postgres), lockfiles, CI (lint, test, build)
- [x] **database-config**: `db.js` with `search_path`, `001_init.sql` (all tables in section 5) + rollback, README "first run"
- [x] **auth-ui-shell**: register/login/me/password, JWT, rate limiting, app shell (sidebar, top bar, bottom bar), i18n, light/dark + accents, Modal, Help notes
- [x] **categories**: CRUD + seeded defaults
- [x] **payment-methods**: list + normaliser shared by API and UI
- [x] **transactions**: CRUD, filters, multi-currency + rates, paid flag
- [x] **fixed-monthly**: recurring CRUD, generator timer, pay/unpay, instalments, settle, pause/resume
- [x] **variable-expenses**: variable items, pay-with-amount, Variable tab
- [x] **budgets**: upsert, spent, status meters
- [x] **dashboard**: KPIs, rings, charts (validated colours), table views
- [x] **side-panel**: 📋 panel, FixedStatus checklist, `data-changed` refresh (needs `/dashboard`)
- [x] **receipt-scan**: receipts table, upload, free reader + parser + tests, Claude reader with fallback, category suggestion, multi-photo, viewer
- [x] **camera-tab**: phone 📷 Scan button
- [x] **profile**: avatar upload/emoji, password change
- [x] **csv-import-export**
- [x] **backup-restore**: pg_dump (client version = server version), list/download/delete
- [x] **install-app**: PWA manifest, icons, Install button
- [x] **prod-migration**: export scripts, `remove_dummy.sql`, dummy-data convention
- [x] **docker-infra**: single image per service, security headers, non-root
- [x] **CD**: deploy pipeline
