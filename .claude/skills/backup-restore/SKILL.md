---
name: backup-restore
description: Admin DB backup (pg_dump into database/migration) and restore for server migration. Use when changing backup or moving the app to another server.
---

- Settings > Backup (admin = first registered user): `POST /api/backup` writes `database/migration/backup_YYYYMMDD_HHMMSS_xxxx.sql` (the image has `pg_dump`). List/download/delete via `/api/backup`.
- Dumps are gitignored (contain personal data). Copy the file to the new server.
- Migrate: restore the dump manually with psql on the new server (dump uses `--clean --if-exists`), then start the app. The app has no restore script or endpoint.
- On the web server the files are in `/opt/webstack/projects/expenses-management/storage`. Restore with `apply-sql.sh <file>`, then `apply-sql.sh database/scripts/grant-rights.sql`, because a dump has no rights in it. `ansible/test.sh` tests this.
