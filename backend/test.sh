#!/usr/bin/env bash
# Runs all backend tests in the real API image against a throwaway Postgres 17. The app's own database is not used.
set -euo pipefail
cd "$(dirname "$0")"
NET=expenses-test-$$
cleanup() { docker rm -f "$NET-db" >/dev/null 2>&1 || true; docker network rm "$NET" >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker build -q -t expenses-api:test . >/dev/null
docker network create "$NET" >/dev/null
docker run -d --name "$NET-db" --network "$NET" --tmpfs /var/lib/postgresql/data -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=expenses_test postgres:17-alpine >/dev/null
for _ in $(seq 60); do docker exec "$NET-db" psql -h 127.0.0.1 -U test -d expenses_test -c 'SELECT 1' >/dev/null 2>&1 && break; sleep 0.5; done
docker exec "$NET-db" psql -q -U test -d expenses_test -c 'CREATE SCHEMA test_schema'
sql() { docker exec -i -e PGOPTIONS='-c search_path=test_schema -c client_min_messages=warning' "$NET-db" psql -q -v ON_ERROR_STOP=1 -U test -d expenses_test; }
for f in ../database/script/[0-9]*.sql; do [[ "$f" == *.rollback.sql ]] || sql < "$f"; done
FONTS=(); [ -d /usr/share/fonts/truetype ] && FONTS=(-v /usr/share/fonts:/usr/share/fonts:ro) # to draw a test receipt
docker run --rm --network "$NET" "${FONTS[@]}" -v "$PWD/test:/app/test:ro" \
  -e POSTGRES_HOST="$NET-db" -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=expenses_test -e POSTGRES_SCHEMA=test_schema \
  expenses-api:test node --test test/*.test.js
