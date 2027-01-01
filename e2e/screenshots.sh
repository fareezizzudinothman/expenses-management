#!/usr/bin/env bash
# Makes the pictures for README.md again (docs/images), after the look of the app has changed.
# Uses a throwaway database with invented data, on its own network. Your own data is not used.
#   e2e/screenshots.sh               builds the image first
#   IMAGE=name e2e/screenshots.sh    uses an image that is already built
set -euo pipefail
cd "$(dirname "$0")/.."
NAME=expenses-pictures-$$
TMP="$(mktemp -d)"; chmod 777 "$TMP"
export DEMO_DATE=2026-12-18T20:30:00+08:00
cleanup() {
  [ $? = 0 ] || docker logs --tail 20 "$NAME-app" 2>&1 || true
  docker rm -f "$NAME-app" "$NAME-db" >/dev/null 2>&1 || true
  docker network rm "$NAME" >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT
if [ -z "${IMAGE:-}" ]; then IMAGE=expenses-management:test; docker build -q -t "$IMAGE" . >/dev/null; fi
docker network create "$NAME" >/dev/null
docker run -d --name "$NAME-db" --network "$NAME" --tmpfs /var/lib/postgresql/data -e POSTGRES_USER=demo -e POSTGRES_PASSWORD=demo -e POSTGRES_DB=demo postgres:17-alpine >/dev/null
for _ in $(seq 60); do docker exec "$NAME-db" psql -h 127.0.0.1 -U demo -d demo -c 'SELECT 1' >/dev/null 2>&1 && break; sleep 0.5; done
docker exec -i -e PGOPTIONS='-c search_path=demo' "$NAME-db" psql -q -v ON_ERROR_STOP=1 -v schema=demo -U demo -d demo < database/script/create-tables.sql
docker run -d --name "$NAME-app" --network "$NAME" --tmpfs /app/migration:mode=1777 -v "$PWD/e2e/fake-date.js:/fake-date.js:ro" \
  -e NODE_OPTIONS='--require /fake-date.js' -e DEMO_DATE -e JWT_SECRET="$(openssl rand -hex 32)" \
  -e POSTGRES_HOST="$NAME-db" -e POSTGRES_USER=demo -e POSTGRES_PASSWORD=demo -e POSTGRES_DB=demo -e POSTGRES_SCHEMA=demo "$IMAGE" >/dev/null
docker run --rm --network "container:$NAME-app" --ipc=host -v "$PWD/e2e:/e2e:ro" -v "$TMP:/out" -v expenses-e2e-npm:/work -e DEMO_DATE \
  mcr.microsoft.com/playwright:v1.56.0-noble \
  sh -c 'cp /e2e/screenshots.js /e2e/package.json /work/ && cd /work && { [ -d node_modules ] || npm install --silent --no-audit --no-fund; } && node screenshots.js'
# WebP: much smaller than PNG
docker run --rm -u "$(id -u):$(id -g)" -v "$TMP:/in:ro" -v "$PWD/docs/images:/out" "$IMAGE" node -e '
  const sharp = require("sharp");
  for (const f of require("fs").readdirSync("/in")) sharp("/in/" + f).webp({ quality: 82 }).toFile("/out/" + f.replace(".png", ".webp"));'
ls -l docs/images
