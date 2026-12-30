#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT"

DUMP=${1:-}
if [ -z "$DUMP" ]; then
  echo "Usage: scripts/restore-check.sh backups/firstround-YYYYMMDD-HHMMSS.sql"
  exit 1
fi
if [ ! -f "$DUMP" ]; then
  echo "Dump file not found: $DUMP"
  exit 1
fi

if [ -f .env ]; then
  POSTGRES_USER=$(grep -E '^POSTGRES_USER=' .env | cut -d= -f2- || true)
fi
USER_NAME=${POSTGRES_USER:-firstround}
COMPOSE_FILE=${COMPOSE_FILE:-docker-compose.yml}
CHECK_DB=firstround_restore_check

cleanup() {
  docker compose -f "$COMPOSE_FILE" exec -T db psql -U "$USER_NAME" -d postgres -c "DROP DATABASE IF EXISTS ${CHECK_DB};" >/dev/null
  docker compose -f "$COMPOSE_FILE" exec -T db rm -f /tmp/firstround-restore-check.sql /tmp/firstround-restore-check-verify.sql >/dev/null || true
}
trap cleanup EXIT

docker compose -f "$COMPOSE_FILE" exec -T db psql -U "$USER_NAME" -d postgres -c "DROP DATABASE IF EXISTS ${CHECK_DB};"
docker compose -f "$COMPOSE_FILE" exec -T db psql -U "$USER_NAME" -d postgres -c "CREATE DATABASE ${CHECK_DB};"
docker compose -f "$COMPOSE_FILE" cp "$DUMP" "db:/tmp/firstround-restore-check.sql"
docker compose -f "$COMPOSE_FILE" exec -T db psql -U "$USER_NAME" -d "$CHECK_DB" -v ON_ERROR_STOP=1 -f /tmp/firstround-restore-check.sql >/dev/null

docker compose -f "$COMPOSE_FILE" cp scripts/restore-check-verify.sql db:/tmp/firstround-restore-check-verify.sql
COUNTS=$(docker compose -f "$COMPOSE_FILE" exec -T db psql -U "$USER_NAME" -d "$CHECK_DB" -tA -f /tmp/firstround-restore-check-verify.sql)
TABLES=$(printf '%s\n' "$COUNTS" | sed -n '1p')
ROLES=$(printf '%s\n' "$COUNTS" | sed -n '2p')
SESSIONS=$(printf '%s\n' "$COUNTS" | sed -n '3p')

echo "Restore check passed."
echo "Tables: $TABLES"
echo "Roles: $ROLES"
echo "Interview sessions: $SESSIONS"
echo "Live database was not changed."
