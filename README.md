# Expenses Management

Income and expense tracker: desktop dashboard and installable phone app (PWA), in English and Bahasa Melayu.
The full requirements are in [references.md](references.md).

| Service | Open from this machine | Inside Docker |
|---|---|---|
| Web (nginx) | http://localhost:1001 | 2002 |
| API (Node.js) | http://localhost:3003/api/health | 4004 |
| PostgreSQL 17 | localhost:8001 | 5432 |

The API and database ports only accept connections from this machine. Other devices use the web port.

## Folders
```
database/connection/   connection settings (db.env is private, db.env.example is the template)
database/script/       SQL patches, run by hand with apply.sh
database/script/migration/   export tools for moving to another server
database/migration/    backups made in Settings (private)
backend/  frontend/  nginx/   the app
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
Open http://localhost:1001 and create the first account: it becomes the **admin**, then registration closes. The admin adds other people in **Settings > Users**.

## Daily use
- Start / stop: `docker compose up -d` / `docker compose down` (never add `-v`: it deletes the database)
- After changing code: `docker compose up -d --build`
- Logs: `docker compose logs -f api`

## Database changes
The app never changes the database structure by itself. Add `database/script/002_name.sql` (and `002_name.rollback.sql`), then run `database/script/apply.sh 002_name.sql`.

## Backup and restore
Settings > Backup writes a file to `database/migration/`. Restoring is manual and **replaces** the current data:
```bash
set -a; source database/connection/db.env; set +a
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" < database/migration/backup_....sql
```
To move real data without dummy data, see [database/script/migration](database/script/migration/README.md).

## Tests
```bash
backend/test.sh    # API, rules, receipts, backup (throwaway database)
e2e/run.sh         # every screen in a real browser (throwaway copy of the app)
```

## Good to know
- Installing on a phone and using it as an app needs HTTPS.
- The AI receipt reader is optional: put `ANTHROPIC_API_KEY` in `.env`. Without it the free reader is used.
