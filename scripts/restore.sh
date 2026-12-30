#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT"

DUMP=${1:-}
if [ -z "$DUMP" ]; then
  echo "Usage: CONFIRM_RESTORE=yes scripts/restore.sh backups/firstround-YYYYMMDD-HHMMSS.sql"
  exit 1
fi
if [ "${CONFIRM_RESTORE:-}" != "yes" ]; then
  echo "Refusing to restore. Set CONFIRM_RESTORE=yes after checking the dump with scripts/restore-check.sh."
  exit 1
fi
if [ ! -f "$DUMP" ]; then
  echo "Dump file not found: $DUMP"
  exit 1
fi

if [ -f .env ]; then
  POSTGRES_USER=$(grep -E '^POSTGRES_USER=' .env | cut -d= -f2- || true)
  POSTGRES_DB=$(grep -E '^POSTGRES_DB=' .env | cut -d= -f2- || true)
  APP_URL=$(grep -E '^APP_URL=' .env | cut -d= -f2- || true)
fi
USER_NAME=${POSTGRES_USER:-firstround}
DB_NAME=${POSTGRES_DB:-firstround}
COMPOSE_FILE=${COMPOSE_FILE:-docker-compose.yml}

case "${APP_URL:-}" in
  *webdock*|*https://*)
    if [ "${CONFIRM_LIVE_RESTORE:-}" != "yes" ]; then
      echo "Refusing live restore. Set CONFIRM_LIVE_RESTORE=yes only if you intend to replace the live database."
      exit 1
    fi
    ;;
esac

scripts/backup.sh
docker compose -f "$COMPOSE_FILE" cp "$DUMP" "db:/tmp/firstround-restore.sql"
docker compose -f "$COMPOSE_FILE" exec -T db psql -U "$USER_NAME" -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${DB_NAME}' AND pid <> pg_backend_pid();"
docker compose -f "$COMPOSE_FILE" exec -T db psql -U "$USER_NAME" -d postgres -c "DROP DATABASE IF EXISTS ${DB_NAME};"
docker compose -f "$COMPOSE_FILE" exec -T db psql -U "$USER_NAME" -d postgres -c "CREATE DATABASE ${DB_NAME};"
docker compose -f "$COMPOSE_FILE" exec -T db psql -U "$USER_NAME" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /tmp/firstround-restore.sql >/dev/null
docker compose -f "$COMPOSE_FILE" exec -T db rm -f /tmp/firstround-restore.sql
echo "Restored $DUMP into $DB_NAME"
