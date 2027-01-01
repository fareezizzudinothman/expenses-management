# Expenses Management

Income and expense tracker: desktop dashboard and installable phone app (PWA), in English and Bahasa Melayu.
The full requirements are in [references.md](references.md). How CI/CD, the server and all settings work is in [PROJECT.md](PROJECT.md).

| Service | Open from this machine | Inside Docker |
|---|---|---|
| App (pages and API) | http://localhost:1001 | 4004 |
| The same, only for this machine | http://localhost:3003/api/health/ready | 4004 |
| PostgreSQL 17 | localhost:8001 | 5432 |

Port 3003 and the database port only accept connections from this machine. Other devices use the web port.

## Folders
```
database/connection/   connection settings (db.env is private, db.env.example is the template)
database/script/       SQL patches, run by hand with apply.sh
database/script/migration/   export tools for moving to another server
database/migration/    backups made in Settings (private)
apps/backend/  apps/frontend/   the app (one image: Dockerfile)
ansible/  .github/     installation on the server, CI and CD
e2e/                   browser tests
```

## First start
```bash
cp .env.example .env                                               # set JWT_SECRET, APP_UID, APP_GID
cp database/connection/db.env.example database/connection/db.env   # set user and password
docker compose up -d --wait postgres
database/script/apply.sh           # creates the schema and tables
docker compose up -d --build
```
Open http://localhost:1001 and create the first account: it becomes the **admin**. After that everyone can make their own account on the login page; each person sees only their own data.
The admin can add, help and remove people in **Settings > Users**. To stop new registrations: `REGISTRATION=closed` in `.env`.

## Daily use
- Start / stop: `docker compose up -d` / `docker compose down` (never add `-v`: it deletes the database)
- After changing code: `docker compose up -d --build`
- Logs: `docker compose logs -f app`

## Database changes
The app never changes the database structure by itself. Add `database/script/NNN_name.sql` (and `NNN_name.rollback.sql`), then run `database/script/apply.sh NNN_name.sql`.
Also make the change in `create-tables.sql`; the steps are in `.claude/skills/deployment/SKILL.md`.

**Updating a copy from before December 2026:** pages and API are now one container. Once:
```bash
docker compose up -d --wait postgres
database/script/apply.sh                      # safe to run again; adds what is missing
docker compose up -d --build --remove-orphans # removes the old nginx and api containers
```

## The server
Merging a pull request into `main` starts CI, then CD: it builds the image, stores it in GHCR and lets Ansible install it.
Settings for GitHub are at the top of `.github/workflows/cd.yml`. On the web server, in
`/opt/webstack/projects/expenses-management/deployment`:
```bash
# once, after the first deployment (it stops with "not ready", because there are no tables yet)
sudo bash database/scripts/create-database.sh
sudo bash database/scripts/apply-sql.sh --new
sudo docker exec -it expenses-management-app node src/cli/create-admin.js   # the first account, the admin; only then others can register

# for every new SQL file, BEFORE merging
sudo bash database/scripts/apply-sql.sh database/scripts/NNN_name.sql

# restore a backup made in Settings > Backup: REPLACES the current data
sudo docker compose stop
sudo bash database/scripts/apply-sql.sh ../storage/backup_....sql
sudo bash database/scripts/apply-sql.sh database/scripts/grant-rights.sql
sudo docker compose start
```
Backups are on the same disk as the server: download them in Settings and keep a copy somewhere else.

## Backup and restore
Settings > Backup writes a file to `database/migration/`. Restoring is manual and **replaces** the current data:
```bash
set -a; source database/connection/db.env; set +a
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" < database/migration/backup_....sql
```
To move real data without dummy data, see [database/script/migration](database/script/migration/README.md).

## Tests
```bash
apps/backend/test.sh    # API, rules, receipts, backup (throwaway database)
e2e/run.sh         # every screen in a real browser (throwaway copy of the app)
ansible/test.sh    # the real installation, on a throwaway server in Docker
```

## Good to know
- Installing on a phone and using it as an app needs HTTPS.
- The AI receipt reader is optional: put `ANTHROPIC_API_KEY` in `.env`. Without it the free reader is used.
