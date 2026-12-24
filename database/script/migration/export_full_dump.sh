#!/usr/bin/env bash
# Makes ONE file to restore into an EXISTING Postgres server (not this app's container):
#   database/script/migration/export_full_dump.sh
#   -> database/migration/expenses_full_YYYYMMDD_HHMMSS.sql
# The file creates the login user, the database, the schema, all tables and your data (no dummy data:
# rules in remove_dummy.sql). It holds NO password: you give it when restoring. Restore as a superuser:
#   psql -h <server> -U postgres -v pw='<new strong password>' -f expenses_full_....sql
#   optional: -v user=<login name> -v db=<database name>   (default iprexpenses / pdb)
set -euo pipefail
cd "$(dirname "$0")/../../.."
set -a; source "${DB_ENV:-database/connection/db.env}"; set +a
SCHEMA="${POSTGRES_SCHEMA:-expenses_01}"

database/script/migration/export_clean.sh | grep -v '^Written:'
CLEAN=$(ls -t "${BACKUP_DIR:-database/migration}"/production_*.sql | head -1)
OUT="${BACKUP_DIR:-database/migration}/expenses_full_$(date +%Y%m%d_%H%M%S).sql"

{
cat <<SQL
-- Expenses: full database (no dummy data). Made $(date '+%Y-%m-%d %H:%M').
-- Creates the login user, the database, schema "$SCHEMA", all tables and the data. Needs Postgres 12+.
-- Restore with psql as a superuser (e.g. postgres):
--   psql -h <server> -U postgres -v pw='<new strong password>' -f $(basename "$OUT")
--   optional: -v user=<login name> -v db=<database name>     (default: iprexpenses / pdb)
-- If the user/database already exist they are kept (the password is updated) and
-- the "$SCHEMA" schema in that database is REPLACED with this data.
-- App settings afterwards (database/connection/db.env): POSTGRES_USER=<user> POSTGRES_PASSWORD=<pw>
--   POSTGRES_DB=<db> POSTGRES_SCHEMA=$SCHEMA POSTGRES_HOST=<server> POSTGRES_PORT=5432
\\set ON_ERROR_STOP on
\\if :{?pw}
\\else
  \\echo 'ERROR: give the new password:  psql ... -v pw=YOUR_PASSWORD -f this_file.sql'
  \\quit
\\endif
\\if :{?user}
\\else
  \\set user iprexpenses
\\endif
\\if :{?db}
\\else
  \\set db pdb
\\endif
SELECT format('CREATE ROLE %I LOGIN', :'user') WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'user') \\gexec
SELECT format('ALTER ROLE %I WITH LOGIN PASSWORD %L', :'user', :'pw') \\gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'db', :'user') WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'db') \\gexec
\\connect :"db"
DROP SCHEMA IF EXISTS $SCHEMA CASCADE;

SQL
# pg_dump body; \restrict lines need a very new psql, so drop them
grep -vE '^\\(un)?restrict ' "$CLEAN"
cat <<SQL

-- Give everything to the app's login user
\\set ON_ERROR_STOP on
SELECT format('ALTER DATABASE %I OWNER TO %I', :'db', :'user') \\gexec
SELECT format('ALTER SCHEMA $SCHEMA OWNER TO %I', :'user') \\gexec
SELECT format('ALTER TABLE $SCHEMA.%I OWNER TO %I', tablename, :'user') FROM pg_tables WHERE schemaname = '$SCHEMA' \\gexec
SELECT format('ALTER SEQUENCE $SCHEMA.%I OWNER TO %I', sequencename, :'user') FROM pg_sequences WHERE schemaname = '$SCHEMA' \\gexec
SELECT format('ALTER DATABASE %I SET search_path TO $SCHEMA', :'db') \\gexec
\\echo 'Done. Restored into database' :"db" 'for user' :"user"
SELECT 'users' AS data, count(*) FROM $SCHEMA.users UNION ALL SELECT 'transactions', count(*) FROM $SCHEMA.transactions
 UNION ALL SELECT 'receipt photos', count(*) FROM $SCHEMA.receipts UNION ALL SELECT 'categories', count(*) FROM $SCHEMA.categories;
SQL
} > "$OUT"
rm -f "$CLEAN"
echo "Written: $OUT ($(du -h "$OUT" | cut -f1)). It contains personal data: copy it to the server privately."
echo "Restore: psql -h <server> -U postgres -v pw='<new password>' -f $(basename "$OUT")"
