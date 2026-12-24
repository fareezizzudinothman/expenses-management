#!/usr/bin/env bash
# Runs SQL patches BY HAND against the postgres container. The app never runs this.
#   database/script/apply.sh                      all patches in order (rollbacks are never included)
#   database/script/apply.sh 002_name.sql         one patch
#   database/script/apply.sh 002_name.rollback.sql   undo one patch
set -euo pipefail
cd "$(dirname "$0")/../.."
set -a; source "${DB_ENV:-database/connection/db.env}"; set +a
[[ "$POSTGRES_SCHEMA" =~ ^[a-z_][a-z0-9_]*$ ]] || { echo "Bad POSTGRES_SCHEMA"; exit 1; }
if [ $# -gt 0 ]; then files=("$@"); else
  files=(); for f in database/script/[0-9]*.sql; do [[ "$f" == *.rollback.sql ]] || files+=("$(basename "$f")"); done
fi
psql() { docker compose exec -T -e PGOPTIONS="-c search_path=$POSTGRES_SCHEMA -c client_min_messages=warning" postgres psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"; }
psql -c "CREATE SCHEMA IF NOT EXISTS $POSTGRES_SCHEMA" < /dev/null
for f in "${files[@]}"; do echo "-> $f (schema $POSTGRES_SCHEMA)"; psql < "database/script/$(basename "$f")"; done
echo "Done."
