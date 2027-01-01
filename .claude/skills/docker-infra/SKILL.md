---
name: docker-infra
description: Docker infrastructure of expenses-management (app and postgres on this computer). Use when changing compose, nginx routing, ports, or the DB connection.
---

- `docker-compose.yml` (this computer only): `app` = pages and API (1001:4004 and 127.0.0.1:3003:4004, runs as `APP_UID`), postgres 17 (127.0.0.1:8001:5432, volume `pgdata`). The server: see the `deployment` skill.
- `apps/backend/src/web.js` sends the built pages, the security headers and the cache rules (`/assets` one year, `sw.js` always checked, unknown addresses get `index.html`).
- Credentials: `database/connection/db.env` (gitignored) + `.env`. Only `*.example` are committed. DB user/name/schema/password changes: see the `database-config` skill.
- SQL in `database/script/*.sql` is never run automatically (not mounted into any container). The user applies patches manually with `apply.sh`.
- `database/migration` is mounted at `/app/migration` (backup dumps; the image includes `pg_dump`).
- `TRUST_PROXY_HOPS`: 0 here (nothing in front), 1 on the server. Wrong value = login limits count the wrong visitor.
- Health check: `curl localhost:1001/api/health/ready`.
