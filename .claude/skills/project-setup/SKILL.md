---
name: project-setup
description: Run, rebuild and reset the expenses-management Docker stack (web 1001, API 3003, postgres 8001). Use when starting/stopping the app or setting up env files.
---

1. Ensure `.env` and `database/connection/db.env` exist (copy from the `*.example` files).
2. First time only: `docker compose up -d postgres`, then `database/script/apply.sh`
   Start: `docker compose up -d --build`
3. Stop: `docker compose down` (add `-v` only to wipe the database).
4. App: http://localhost:1001 — Postgres from host: port 8001.
5. Tests: `apps/backend/test.sh` (API, throwaway database), `e2e/run.sh` (browser, throwaway copy of the app on 1101) and `ansible/test.sh` (installation on a throwaway server).
