#!/usr/bin/env bash
# Runs the real playbook on a throwaway web server: a container with its own Docker, PostgreSQL 17 and Nginx, set up
# like the homelab. Your servers and the containers on this computer are not used. Needs Ansible.
#   ansible/test.sh               builds the image, tests, cleans up
#   IMAGE=name ansible/test.sh    uses an image that is already built
#   KEEP=1 ansible/test.sh        leaves the server running: docker exec -it <name> bash
set -euo pipefail
cd "$(dirname "$0")/.."
SERVER=expenses-server-test-$$
TMP="$(mktemp -d)"
cleanup() {
  code=$?
  if [ "$code" != 0 ]; then
    tail -n 40 "$TMP"/*.log 2>/dev/null || true
    docker exec "$SERVER" docker logs --tail 40 expenses-management-app 2>&1 || true
  fi
  rm -rf "$TMP"
  if [ -n "${KEEP:-}" ]; then echo "Still running: $SERVER"; else docker rm -f -v "$SERVER" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT
say() { printf '\n== %s\n' "$*"; }
die() { echo "FAILED: $*" >&2; exit 1; }
on() { docker exec -i "$SERVER" "$@"; }
in_deployment() { docker exec -i -w /opt/webstack/projects/expenses-management/deployment "$SERVER" "$@"; }

say "Make the server"
if [ -z "${IMAGE:-}" ]; then IMAGE=expenses-management:test; docker build -q -t "$IMAGE" . >/dev/null; fi
docker run -d --privileged --name "$SERVER" -e DOCKER_TLS_CERTDIR= docker:28-dind >/dev/null
on apk add --no-cache -q bash curl python3 sudo
on adduser -D ubuntu
for _ in $(seq 60); do on docker info >/dev/null 2>&1 && break; sleep 0.5; done
for i in postgres:17-alpine nginx:stable-alpine; do docker image inspect "$i" >/dev/null 2>&1 || docker pull -q "$i" >/dev/null; done
docker save "$IMAGE" postgres:17-alpine nginx:stable-alpine | on docker load -q
APP_IMAGE=ghcr.io/fareezizzudinothman/expenses-management
on docker tag "$IMAGE" "$APP_IMAGE:sha-one"
on docker tag "$IMAGE" "$APP_IMAGE:sha-two"
# The image is not in GHCR yet, so "docker pull" only checks that it is here. All other commands are real.
on sh -c 'cat > /usr/local/sbin/docker && chmod +x /usr/local/sbin/docker' <<'SH'
#!/bin/sh
if [ "$1" = pull ]; then exec /usr/local/bin/docker image inspect --format ok "$2"; fi
exec /usr/local/bin/docker "$@"
SH
on bash -e <<'SH'
docker network create proxy_network >/dev/null
docker network create database_network >/dev/null
mkdir -p /opt/webstack/infrastructure/nginx/conf.d
docker run -d --name postgres-db --network database_network -e POSTGRES_PASSWORD=test postgres:17-alpine >/dev/null
docker run -d --name nginx-proxy --network proxy_network -p 80:80 \
  -v /opt/webstack/infrastructure/nginx/conf.d:/etc/nginx/conf.d:ro nginx:stable-alpine >/dev/null
SH

printf '[webserver]\nweb ansible_connection=community.docker.docker ansible_host=%s ansible_python_interpreter=/usr/bin/python3\n' "$SERVER" > "$TMP/inventory.ini"
play() {
  ANSIBLE_NOCOLOR=1 ansible-playbook -i "$TMP/inventory.ini" ansible/playbooks/playbook-expenses-management-deploy.yaml \
    -e app_url=https://expenses.example.com "$@"
}
HOST='Host: expenses.example.com'
# code ARGUMENTS: the answer of the app through Nginx, as a number
code() { on curl -s -o /dev/null -w '%{http_code}' -H "$HOST" "$@"; }
expect() {
  local want="$1" got; shift
  got="$(code "$@")"
  [ "$got" = "$want" ] || die "expected $want, got $got: ${*: -1}"
  echo "$got ${*: -1}"
}
A=http://127.0.0.1

say "First deployment: must stop with 'not ready', because there are no tables"
if play -e app_version=sha-one > "$TMP/first.log" 2>&1; then die "the playbook did not notice the missing tables"; fi
grep -q 'the app is not ready' "$TMP/first.log" || die "stopped for another reason"
if grep -q "$(in_deployment sed -n 's/^POSTGRES_PASSWORD=//p' database/connection/db.env)" "$TMP/first.log"; then die "the password is in the output"; fi
expect 200 "$A/api/health/live"
expect 503 "$A/api/health/ready"

say "Database, tables and first account"
echo wrong | in_deployment bash database/scripts/create-database.sh >/dev/null 2>&1 && die "did not ask for the name"
echo pdb | in_deployment bash database/scripts/create-database.sh
echo pdb | in_deployment bash database/scripts/apply-sql.sh --new
echo pdb | in_deployment bash database/scripts/apply-sql.sh --new >/dev/null 2>&1 && die "--new ran twice"
expect 200 "$A/api/health/ready"
expect 403 --json '{"username":"zz_stranger","password":"secret1"}' "$A/api/auth/register"
PASSWORD="$(openssl rand -hex 16)"
admin() { printf '%s\n' zz_admin "$PASSWORD" "$PASSWORD" | on docker exec -i expenses-management-app node src/cli/create-admin.js; }
admin
admin >/dev/null 2>&1 && die "a second admin was made"
# Now everyone can register, but not as an admin.
on curl -s -H "$HOST" --json '{"username":"zz_visitor","password":"secret1"}' "$A/api/auth/register" | grep -q '"is_admin":false' || die "registration"

say "Second deployment: a new version, private files stay the same"
sums() { in_deployment sha256sum database/connection/db.env /opt/webstack/infrastructure/nginx/conf.d/expenses-management.conf; }
before="$(sums)"
play -e app_version=sha-two > "$TMP/second.log" 2>&1
[ "$before" = "$(sums)" ] || die "db.env or the Nginx file was changed"
in_deployment grep -q "image: $APP_IMAGE:sha-two" compose.yaml || die "compose.yaml does not name the new version"
play -e app_version=sha-two > "$TMP/third.log" 2>&1
grep -Eq '^web .* changed=0 .* failed=0' "$TMP/third.log" || die "running it again changed something"

say "Use the app through Nginx"
expect 200 "$A/"
expect 401 "$A/api/transactions"
login="$(on curl -s -H "$HOST" --json "{\"username\":\"zz_admin\",\"password\":\"$PASSWORD\"}" "$A/api/auth/login")"
TOKEN="$(sed -n 's/.*"token":"\([^"]*\)".*/\1/p' <<< "$login")"
[ -n "$TOKEN" ] || die "no login"
api() { on curl -sS --fail -H "$HOST" -H "Authorization: Bearer $TOKEN" "$@"; }
api --json '{"name":"Saved (dummy)","type":"expense"}' "$A/api/categories" >/dev/null
api "$A/api/categories" | grep -q 'Saved (dummy)' || die "saving does not work"
on head -c 11000000 /dev/zero | code --data-binary @- "$A/api/data" | grep -q 413 || die "too large uploads are not refused"
# A visitor cannot get more tries by pretending to have other addresses; another visitor is not blocked.
wrong() { code -H "CF-Connecting-IP: $1" -H "X-Forwarded-For: $2" --json '{"username":"zz_admin","password":"wrong"}' "$A/api/auth/login"; }
for i in $(seq 10); do last="$(wrong 203.0.113.5 "198.51.100.$i")"; done
[ "$last" = 401 ] && [ "$(wrong 203.0.113.5 198.51.100.99)" = 429 ] && [ "$(wrong 203.0.113.6 198.51.100.99)" = 401 ] || die "login limit per visitor"

say "The container and its database user have few rights"
on docker exec expenses-management-app sh -c 'id -u; ! touch /app/x 2>/dev/null; touch /tmp/x /data/storage/x; rm /data/storage/x' | grep -qx 1000 || die "rights in the container"
[ -z "$(on docker port expenses-management-app)" ] || die "a port is open"
as_app() {
  on docker exec -i expenses-management-app sh -c \
    'PGPASSWORD=$POSTGRES_PASSWORD PGOPTIONS="-c search_path=$POSTGRES_SCHEMA" psql -X -h $POSTGRES_HOST -U $POSTGRES_USER -d $POSTGRES_DB -c "$1"' _ "$1"
}
as_app 'SELECT count(*) FROM users' >/dev/null
for sql in 'DROP TABLE budgets' 'CREATE TABLE x(i int)' 'ALTER TABLE users ADD x int' 'DELETE FROM schema_patches'; do
  as_app "$sql" >/dev/null 2>&1 && die "the app user may: $sql"
done

say "Make a backup and restore it"
api -X POST "$A/api/backup" >/dev/null
api -X POST --json '{"name":"After backup (dummy)","type":"expense"}' "$A/api/categories" >/dev/null
file="$(on sh -c 'ls /opt/webstack/projects/expenses-management/storage/backup_*.sql')"
echo pdb | in_deployment bash database/scripts/apply-sql.sh "$file" >/dev/null
echo pdb | in_deployment bash database/scripts/apply-sql.sh database/scripts/grant-rights.sql
expect 200 "$A/api/health/ready"
api "$A/api/categories" > "$TMP/categories.json"
grep -q 'Saved (dummy)' "$TMP/categories.json" || die "the backup misses data"
if grep -q 'After backup' "$TMP/categories.json"; then die "the restore did not replace the data"; fi

say "Nginx also starts while the app is down, and a bad file is removed again"
on docker stop expenses-management-app >/dev/null
on docker restart nginx-proxy >/dev/null
sleep 1
expect 502 "$A/"
on sh -c 'cd /opt/webstack/infrastructure/nginx/conf.d && rm expenses-management.conf && echo "broken" > other.conf'
if play -e app_version=sha-two > "$TMP/broken.log" 2>&1; then die "a broken Nginx was not noticed"; fi
on test ! -e /opt/webstack/infrastructure/nginx/conf.d/expenses-management.conf || die "the Nginx file was not removed"

echo; echo "Everything works."
