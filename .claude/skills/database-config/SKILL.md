---
name: database-config
description: Postgres connection settings (user, password, database name, schema) and how to change them on a running install without losing data. Use when renaming the DB user/database/schema, rotating the password, or debugging connection errors.
---

## Settings (`database/connection/db.env`, gitignored; template `db.env.example`)
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_HOST` (postgres), `POSTGRES_PORT` (5432), `POSTGRES_SCHEMA` (default `expenses_01`).
- Never put the password in CLAUDE.md, README, skills, commits or chat. Generate one with `openssl rand -hex 16`.

## How the app uses them
- `apps/backend/src/db.js`: the pool connects with these values and sets `search_path` to `POSTGRES_SCHEMA` (name must match `^[a-z_][a-z0-9_]*$`). SQL uses plain table names.
- No automatic migrations: on a fresh install the user creates the schema and runs `database/script/NNN_*.sql` (or restores a schema dump) manually; see README "Getting started".
- Backup button (`pg_dump --no-owner`) reads the same env. Restores are manual (psql), outside the app.
- The postgres container only uses `POSTGRES_USER/PASSWORD/DB` when its data volume is first created. Changing `db.env` later does NOT rename anything: do it in SQL.

## Changing them on an existing install (keeps data)
1. Back up: `docker compose exec -T postgres sh -c 'pg_dump --no-owner -U $POSTGRES_USER -d $POSTGRES_DB' > database/migration/backup_before_change.sql`, then `docker compose stop app`.
2. The original user is the bootstrap superuser: it can be **renamed** but never dropped/reassigned. You cannot rename the role you are connected as, so: create a temporary superuser, connect as it, `ALTER ROLE old RENAME TO new; ALTER ROLE new PASSWORD '...'`, then as `new`: `REASSIGN OWNED BY tmp TO new` (in each database) and `DROP ROLE tmp`.
3. Rename the database from another database (`-d postgres`): `ALTER DATABASE old RENAME TO new` (no open connections).
4. Change schema: `CREATE SCHEMA s`, then `ALTER TABLE public.x SET SCHEMA s` for each table (owned sequences/indexes move with it; move any other sequences too), `ALTER DATABASE db SET search_path TO s`.
5. Update `db.env`, `docker compose up -d` (postgres restarts with new env; healthcheck uses it), check the app log and a login.
Pass the password into psql with `-v pw="$PW"` and `:'pw'`, so it never appears on a command line or in output.
