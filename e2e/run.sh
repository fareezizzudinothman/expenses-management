#!/usr/bin/env bash
# Browser tests on a separate, throwaway copy of the whole app (ports 1101/3103/8101). Your own data is not used.
#   e2e/run.sh          run and clean up
#   KEEP=1 e2e/run.sh   leave the test app running at http://localhost:1101
set -euo pipefail
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME=expenses-e2e WEB_PORT=1101 API_PORT=3103 DB_HOST_PORT=8101 DB_ENV=e2e/test.db.env
OUT="${OUT:-$(mktemp -d)}"; export BACKUP_DIR="$OUT/backups" APP_ENV="$OUT/app.env"; mkdir -p "$BACKUP_DIR" "$OUT/shots"; chmod -R 777 "$OUT"
echo "JWT_SECRET=$(openssl rand -hex 32)" > "$APP_ENV" # its own settings, so your .env is not used
cleanup() {
  [ $? = 0 ] || docker compose logs --tail 60 || true
  [ -n "${KEEP:-}" ] || docker compose down -v --remove-orphans >/dev/null 2>&1
}
trap cleanup EXIT
docker compose down -v >/dev/null 2>&1 || true
docker compose up -d --wait postgres
database/script/apply.sh
docker compose up -d --build --wait
docker run --rm --network host --ipc=host -v "$PWD/e2e:/e2e:ro" -v "$OUT:/out" -v expenses-e2e-npm:/work \
  -e BASE_URL=http://localhost:1101 -e OUT=/out/results -e SHOTS=/out/shots mcr.microsoft.com/playwright:v1.56.0-noble \
  sh -c 'cp /e2e/*.js /e2e/package.json /work/ && cd /work && { [ -d node_modules ] || npm install --silent --no-audit --no-fund; } && npx playwright test'
echo "Screenshots: $OUT/shots"
