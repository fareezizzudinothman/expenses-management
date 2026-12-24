---
name: docker-infra
description: Docker infrastructure of expenses-management (nginx, api, postgres). Use when changing compose, nginx routing, ports, or the DB connection.
---

- `docker-compose.yml`: nginx (1001:2002), api (127.0.0.1:3003:4004, runs as `APP_UID`), postgres 17 (127.0.0.1:8001:5432, volume `pgdata`).
- nginx serves the built frontend; security headers are in `nginx/security-headers.conf` (include it in every location that has its own `add_header`) and proxies `/api/` to `api:4004` (`nginx/nginx.conf`).
- Credentials: `database/connection/db.env` (gitignored) + `.env`. Only `*.example` are committed. DB user/name/schema/password changes: see the `database-config` skill.
- SQL in `database/script/*.sql` is never run automatically (not mounted into any container). The user applies patches manually with psql.
- `database/migration` is mounted into the api at `/app/migration` (backup dumps; api image includes `pg_dump`).
- Health check: `curl localhost:1001/api/health`.
