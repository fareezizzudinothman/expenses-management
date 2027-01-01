#!/usr/bin/env bash
# Runs all backend tests in the real image against a throwaway Postgres 17. The app's own database is not used.
#   IMAGE=name apps/backend/test.sh   uses an image that is already built
set -euo pipefail
cd "$(dirname "$0")"
NET=expenses-test-$$
cleanup() { docker rm -f "$NET-db" >/dev/null 2>&1 || true; docker network rm "$NET" >/dev/null 2>&1 || true; }
trap cleanup EXIT
if [ -z "${IMAGE:-}" ]; then IMAGE=expenses-management:test; docker build -q -t "$IMAGE" ../.. >/dev/null; fi
docker network create "$NET" >/dev/null
docker run -d --name "$NET-db" --network "$NET" --tmpfs /var/lib/postgresql/data -e POSTGRES_USER=owner -e POSTGRES_PASSWORD=test -e POSTGRES_DB=expenses_test postgres:17-alpine >/dev/null
for _ in $(seq 60); do docker exec "$NET-db" psql -h 127.0.0.1 -U owner -d expenses_test -c 'SELECT 1' >/dev/null 2>&1 && break; sleep 0.5; done
# sql DATABASE: the same variables and search_path as database/script/lib.sh gives on the server
sql() {
  docker exec -i -e PGOPTIONS='-c search_path=test_schema -c client_min_messages=warning' "$NET-db" \
    psql -X -q -v ON_ERROR_STOP=1 -v schema=test_schema -v app_user=limited -U owner -d "$1"
}

# The app logs in as a user with only the rights of the server, so a missing right is found here.
echo "CREATE ROLE limited LOGIN PASSWORD 'test'; CREATE DATABASE from_patches;" | sql expenses_test
cat ../../database/script/{create-tables,grant-rights}.sql | sql expenses_test

# An old installation with every change must have the same tables as a new one.
echo 'CREATE SCHEMA test_schema' | sql from_patches
for f in ../../database/script/[0-9]*.sql; do [[ "$f" == *.rollback.sql ]] || sql from_patches < "$f"; done
sql from_patches < ../../database/script/004_schema_patches.sql # must be safe to run again
schema() {
  docker exec "$NET-db" pg_dump -U owner --schema-only --no-privileges -n test_schema "$1" | grep -vE '^\\(un)?restrict '
  docker exec "$NET-db" psql -U owner -d "$1" -At -c 'SELECT name FROM test_schema.schema_patches ORDER BY 1' -c 'SELECT * FROM test_schema.app_settings'
}
diff <(schema from_patches) <(schema expenses_test) || { echo "create-tables.sql and the numbered SQL files give different tables"; exit 1; }
echo "create-tables.sql and the numbered SQL files give the same tables."

# One file at a time: they share the database.
FONTS=(); [ -d /usr/share/fonts/truetype ] && FONTS=(-v /usr/share/fonts:/usr/share/fonts:ro) # to draw a test receipt
docker run --rm --network "$NET" "${FONTS[@]}" -v "$PWD/test:/app/test:ro" -v "$PWD/../../database/script:/sql:ro" -e SQL_DIR=/sql \
  -e POSTGRES_HOST="$NET-db" -e POSTGRES_USER=limited -e POSTGRES_PASSWORD=test -e POSTGRES_DB=expenses_test -e POSTGRES_SCHEMA=test_schema \
  "$IMAGE" sh -c 'node --test --test-concurrency=1 --test-timeout=120000 test/*.test.js'
