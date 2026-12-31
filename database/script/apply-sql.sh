#!/usr/bin/env bash
# Only for the server. Runs SQL in the schema of this app. Always asks first. On this computer: apply.sh
# In the folder deployment:
#   sudo bash database/scripts/apply-sql.sh --new                            all tables, only for a new installation
#   sudo bash database/scripts/apply-sql.sh database/scripts/NNN_name.sql    one change
#   sudo bash database/scripts/apply-sql.sh database/scripts/grant-rights.sql   after restoring a backup
# Nothing in the application or a deployment calls this script.
set -euo pipefail
scripts="$(cd "$(dirname "$0")" && pwd)"
cd "$scripts/../.."
# shellcheck source=database/script/lib.sh
source "$scripts/lib.sh"

(($# == 1)) || fail "Usage: sudo bash database/scripts/apply-sql.sh --new, or with one SQL file"
echo "Database: $DATABASE in $CONTAINER, schema $SCHEMA"
if [[ "$1" == "--new" ]]; then
  files=("$scripts/create-tables.sql" "$scripts/grant-rights.sql")
  found="$(pg -At -d "$DATABASE" -c "SELECT 1 FROM pg_namespace WHERE nspname = '$SCHEMA'" < /dev/null)"
  [[ -z "$found" ]] || fail "The schema $SCHEMA exists already. Nothing was changed."
else
  files=("$1")
fi
for file in "${files[@]}"; do
  [[ -f "$file" ]] || fail "Not found: $file"
  echo "File:     $file"
done

read -r -p "Type the name of the database to run it: " answer
[[ "$answer" == "$DATABASE" ]] || fail "Cancelled. Nothing was changed."
cat "${files[@]}" | pg -q -d "$DATABASE"
echo "Done."
