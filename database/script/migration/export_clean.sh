#!/usr/bin/env bash
# Step 1 - run on THIS (development) machine, from anywhere:
#   database/script/migration/export_clean.sh
# Writes database/migration/production_YYYYMMDD_HHMMSS.sql: your data WITHOUT dummy rows and budgets
# (rules in remove_dummy.sql). Works on a temporary copy; the live database is not changed.
set -euo pipefail
cd "$(dirname "$0")/../../.."
set -a; source "${DB_ENV:-database/connection/db.env}"; set +a
SCHEMA="${POSTGRES_SCHEMA:-expenses_01}"
TMP=export_clean_tmp
OUT="${BACKUP_DIR:-database/migration}/production_$(date +%Y%m%d_%H%M%S).sql"
sql() { docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" "$@"; }
# PGDUMP_EXTRA (optional) adds pg_dump options to the final file, e.g. --column-inserts
dump() { docker compose exec -T postgres pg_dump --no-owner --no-privileges -U "$POSTGRES_USER" -n "$SCHEMA" "$@"; }

sql -d postgres -c "DROP DATABASE IF EXISTS $TMP" -c "CREATE DATABASE $TMP"
trap 'sql -d postgres -c "DROP DATABASE IF EXISTS $TMP" >/dev/null 2>&1 || true' EXIT
echo "Copying live data to a temporary database..."
dump "$POSTGRES_DB" | sql -d "$TMP" >/dev/null
echo "Removing dummy data from the copy..."
{ echo "SET search_path TO $SCHEMA;"; cat database/script/migration/remove_dummy.sql; } | sql -d "$TMP"

LEFT=$(sql -d "$TMP" -At -c "SELECT (SELECT count(*) FROM $SCHEMA.transactions WHERE note ILIKE '%(dummy)%')
                              + (SELECT count(*) FROM $SCHEMA.recurring WHERE name ILIKE '%(dummy)%')
                              + (SELECT count(*) FROM $SCHEMA.savings WHERE name ILIKE '%(dummy)%')")
[ "$LEFT" = 0 ] || { echo "ERROR: $LEFT dummy rows left; nothing written."; exit 1; }

dump ${PGDUMP_EXTRA:-} "$TMP" > "$OUT"
echo
echo "What will be copied to production:"
sql -d "$TMP" -c "SELECT 'users' AS data, count(*) FROM $SCHEMA.users UNION ALL
  SELECT 'categories', count(*) FROM $SCHEMA.categories UNION ALL
  SELECT 'transactions', count(*) FROM $SCHEMA.transactions UNION ALL
  SELECT 'receipt photos', count(*) FROM $SCHEMA.receipts UNION ALL
  SELECT 'fixed items', count(*) FROM $SCHEMA.recurring UNION ALL
  SELECT 'savings', count(*) FROM $SCHEMA.savings UNION ALL
  SELECT 'budgets', count(*) FROM $SCHEMA.budgets UNION ALL
  SELECT 'settings', count(*) FROM $SCHEMA.app_settings"
echo "Written: $OUT ($(du -h "$OUT" | cut -f1)). It contains personal data: copy it to the server privately (e.g. scp)."
