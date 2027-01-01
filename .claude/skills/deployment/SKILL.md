---
name: deployment
description: CI, CD and the installation on the homelab web server (GitHub Actions, GHCR, Ansible playbook, server Compose and Nginx files, database scripts for the server, health checks, first admin). Use when changing any of these, adding a setting or an SQL file, or when a deployment fails.
---

Way of a change: pull request -> CI -> the owner merges -> CI on `main` -> CD builds the image -> GHCR -> Ansible -> web server.

The explanation for the owner, with every setting and known problem, is `PROJECT.md`. Keep it up to date.

## Files
- `Dockerfile`, `.dockerignore` (blocks everything, then allows): one image with API and pages, user 1000.
- `.github/workflows/ci.yml` (check, test) and `cd.yml` (publish, deploy). CD only runs from the default branch, which must be `main`; job deploy only if the variable `DEPLOY_ENABLED` is `true`.
- `ansible/playbooks/`: makes `db.env`, `compose.yaml` and the Nginx file only if they do not exist. A later change in those templates does NOT reach the server: tell the owner what to change by hand.
- `ansible/test.sh`: runs the real playbook on a throwaway server in Docker, then login, limits, rights, backup and restore. Run it after changing anything here.
- `database/script/{lib,create-database,apply-sql}.sh`: only for the server. `apply.sh`: only for this computer.

## Rules
- The repository is public, so its logs are too: Ansible output goes only to `~/expenses-management-deploy.log` on the Ansible server.
- Never connect to the servers, deploy, push or merge without being asked. Never run SQL from the app, CI/CD or Ansible.
- The app logs in as `iprexpenses_management`, which can change rows but not tables. `postgres` owns the tables. New tables get the same rights by default (`grant-rights.sql`).

## New SQL file `NNN_name.sql`
1. One transaction; must work with the version that runs now, because it is run before the merge. Add a rollback if possible.
2. At the end: `INSERT INTO schema_patches(name) VALUES ('NNN_name') ON CONFLICT DO NOTHING;` (rollback: `DELETE`).
3. The same change in `create-tables.sql` (new columns last), and its name in the list there.
4. Its name in `PATCHES` in `apps/backend/src/routes/health.js`, so "ready" fails if it was not run. New tables in `TABLES`.
`apps/backend/test.sh` fails if 3 or 4 is forgotten.

## New setting
`apps/backend/src/config.js` (check), `.env.example`, `ansible/playbooks/templates/db.env.j2`; on the server the owner adds it to `db.env` and runs `sudo docker compose up -d`.

## Health
- `/api/health/live`: the program runs (Docker). `/api/health/ready`: tables, SQL files and backup folder (CD). The reason of "not ready" is only in the log of the container.
- First deployment: "not ready" is expected until the tables exist.
- Server settings: `REGISTRATION=after_admin` (everyone can register, after the owner made the admin with `src/cli/create-admin.js`) and `TRUST_PROXY_HOPS=1`.
