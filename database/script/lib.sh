# shellcheck shell=bash disable=SC2034 # the values are used by the scripts that load this file
# Shared by create-database.sh and apply-sql.sh, which are only for the server. Not started on its own.
# On this computer, use apply.sh. The folder "deployment" on the server has database/connection/db.env.
SETTINGS=database/connection/db.env

fail() {
  echo "$1" >&2
  exit 1
}

[[ -e "$SETTINGS" ]] || fail "Not found: $PWD/$SETTINGS. This script is only for the server."
[[ -r "$SETTINGS" ]] || fail "Use sudo: the settings are private."

# setting NAME: from the settings file, which is read but never run.
setting() {
  local value
  value="$(sed -n "s/^$1=//p" "$SETTINGS" | tail -n 1)"
  printf '%s' "${value%$'\r'}"
}

DATABASE="$(setting POSTGRES_DB)"
SCHEMA="$(setting POSTGRES_SCHEMA)"
APP_USER="$(setting POSTGRES_USER)"
CONTAINER="$(setting POSTGRES_HOST)"
for name in "$DATABASE" "$SCHEMA" "$APP_USER"; do
  [[ "$name" =~ ^[a-z_][a-z0-9_]*$ ]] || fail "POSTGRES_DB, POSTGRES_SCHEMA or POSTGRES_USER is wrong in $SETTINGS"
done
# Never the administrator, and never the schema that everyone shares.
[[ "$APP_USER" != postgres && "$SCHEMA" != public ]] || fail "The app needs its own user and schema in $SETTINGS"

# pg [ARGUMENTS]: psql inside the shared PostgreSQL container, as its administrator. That needs no password.
pg() {
  docker exec -i -e PGUSER=postgres -e PGOPTIONS="-c search_path=$SCHEMA -c client_min_messages=warning" "$CONTAINER" \
    psql -X -v ON_ERROR_STOP=1 -v schema="$SCHEMA" -v app_user="$APP_USER" "$@"
}
