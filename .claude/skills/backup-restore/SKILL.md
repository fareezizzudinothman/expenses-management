---
name: backup-restore
description: Admin DB backup (pg_dump into database/migration) and restore for server migration. Use when changing backup or moving the app to another server.
---

- Settings > Backup (admin = first registered user): `POST /api/backup` writes `database/migration/backup_YYYYMMDD_HHMMSS_xxxx.sql` (api image has `pg_dump`). List/download/delete via `/api/backup`.
- Dumps are gitignored (contain personal data). Copy the file to the new server.
- Migrate: restore the dump manually with psql on the new server (dump uses `--clean --if-exists`), then start the app. The app has no restore script or endpoint.
