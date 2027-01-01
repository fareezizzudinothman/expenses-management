# CLAUDE.md

Expenses management: React (Vite) PWA + Node.js API in one container, and PostgreSQL. On the server it runs behind the shared Nginx.

Requirements: `references.md`. Process, CI/CD, server and every setting: `PROJECT.md`.

Folders: `apps/backend`, `apps/frontend`; `docker-compose.yml`, `Dockerfile` and `database/` stay in the main folder.

## Ports
- app (pages and API): 4004 in container; 1001 on host, and 3003 on host (127.0.0.1)
- postgres 17: 8001 on host (127.0.0.1), 5432 in container

## Rules
- Never commit secrets. `.env` and `database/connection/*` are gitignored; commit only `*.example` files.
- Start from `main`; every feature uses a branch `feature/<name>`, commits, then push.
- Every feature adds a skill in `.claude/skills/<feature-name>/SKILL.md`.
- UI must support BM and English (language switch at top) and theme switching (light/dark + accent colours).
- SQL patches go in `database/script/`; backup dumps go in `database/migration/`.
- Database schema changes are managed manually through SQL patches. The application does not perform automatic database migrations or restores. Never add code that runs DDL, migrations or restores at startup or deploy. A feature needing a DB change must provide `database/script/NNN_name.sql`, a rollback `NNN_name.rollback.sql` where possible, and an explanation of the impact; the user runs it manually.
- Tables live in the Postgres schema named by `POSTGRES_SCHEMA` (default `expenses_01`), not `public`. The pool sets `search_path`, so SQL uses plain table names; never write `public.` in queries or patches.
- Look: "Modern wallet" with smooth animation (`.claude/skills/wallet-design/SKILL.md`). Icons come from `Icon.jsx`, never emoji (emoji only for categories and avatars); use `toast` / `confirmBox`, never `alert` / `confirm`; all animation must stop with "reduce motion".
- The app is live. Merging into `main` starts CI, then CD, which updates the live app by itself (`DEPLOY_ENABLED=true`). Only the user merges; ask before every push; never connect to the servers or run Ansible on them.
- The repository and its logs are public: never write the real address of the app, server addresses, keys or personal data in files, commits, pull requests or logs. Use `expenses.example.com`.
- The playbook never changes an existing `db.env`, `compose.yaml` (except the image) or Nginx file. If one of those templates changes, tell the user what to change on the server by hand.
- When the look of a screen or how to use it changes, update `README.md` and run `e2e/screenshots.sh` (pictures in `docs/images`, invented data only).
- When CI, CD, the playbook, a setting or a server command changes, update `PROJECT.md` too.
- Deployment: see `.claude/skills/deployment/SKILL.md`. A new SQL file also goes into `create-tables.sql`, `schema_patches` and `PATCHES` in `apps/backend/src/routes/health.js`, and must work with the version that runs now. The user runs it on the server before merging.
- Multi-currency: each transaction stores its own currency.
- Auth: username + password only (no Google, no email). Everyone can register on the login page; only the very first account is the admin. On the server (`REGISTRATION=after_admin`) the owner first makes the admin with `apps/backend/src/cli/create-admin.js`, so a stranger can never become it.
- Dummy/test data must contain "(dummy)" in its name/note (test users start with `zz_`), so `database/script/migration/export_clean.sh` can leave it out when moving to production.
- Backup button = pg_dump into `database/migration/` (for server migration). Import/export of data (CSV) is a separate feature.
- Transactions have a `paid` flag. Unpaid ones must never count in totals or budgets.
- Savings: `transactions.type` can also be `saving` (put in) or `withdraw` (taken out), with `saving_id` and no category. They change the balance (income − expense − net savings) but must never count as income, expense or budget; a saving can never go below zero (`apps/backend/src/savings.js`).
- Variable expenses (`recurring.variable`): each month's entry starts with amount 0 and not paid; it can only be marked paid with an amount (`PUT /api/transactions/:id/pay {amount}`).
- When a feature changes how something works, update its "How it works" note in `apps/frontend/src/help.js` (both languages).
- Do not put sensitive data in this file.

## Receipt scan (see `.claude/skills/receipt-scan/SKILL.md`)
- Photos live in the `receipts` table (BYTEA, part of backups); a transaction has up to 5, ordered by `position`. The API takes and returns `receipt_ids`.
- Two readers, chosen app-wide by an admin (`app_settings.receipt_reader`): `free` (Tesseract + sharp, `apps/backend/src/receipts/free.js` + `parse.js`) and `claude` (`apps/backend/src/receipts/claude.js`, official Anthropic SDK, model `claude-opus-5-5`).
- The AI reader must always fall back to the free reader on any error, and the UI must say which reader was used.
- `ANTHROPIC_API_KEY` lives only in `.env` (never in the DB, code, logs or this file). Never ask the user to paste it into chat.
- The amount must come from a Total / Grand Total / Jumlah line; cash given, change, tax and rounding lines are never the total. When only a guess is possible, return `total_guessed` so the form warns.
- A scan never overwrites what the user typed; a later photo may only improve fields an earlier scan filled.
- After changing the readers, re-test with real receipt photos (see the skill), not only synthetic ones.

## Tests (run before every commit)
- `apps/backend/test.sh`: API and rules, against a throwaway Postgres, as a database user with few rights.
- `ansible/test.sh`: the real playbook on a throwaway server in Docker (after changes to the image, settings, SQL or `ansible/`).
- `e2e/run.sh`: every screen in a real browser, on a throwaway copy of the app. Never test on the live database.
- Lint and format: `npm run lint` in `apps/backend/` and `apps/frontend/`.
- `npm test` in `apps/frontend/`: custom theme colours stay readable.
