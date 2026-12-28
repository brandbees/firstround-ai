#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT"

if [ -f .env ]; then
  POSTGRES_USER=$(grep -E '^POSTGRES_USER=' .env | cut -d= -f2- || true)
  POSTGRES_DB=$(grep -E '^POSTGRES_DB=' .env | cut -d= -f2- || true)
fi

USER_NAME=${POSTGRES_USER:-firstround}
DB_NAME=${POSTGRES_DB:-firstround}
mkdir -p backups
stamp=$(date +%Y%m%d-%H%M%S)
out="backups/firstround-${stamp}.sql"

docker compose exec -T db pg_dump -U "$USER_NAME" -d "$DB_NAME" --no-owner --format=plain -f /tmp/firstround-backup.sql
docker compose cp "db:/tmp/firstround-backup.sql" "$out"
docker compose exec -T db rm -f /tmp/firstround-backup.sql
files="backups/firstround-files-${stamp}.tgz"
if [ -d data ]; then
  tar -czf "$files" data/audio data/cv 2>/dev/null || tar -czf "$files" data
fi
find backups -name 'firstround-*.sql' -mtime +7 -delete
find backups -name 'firstround-files-*.tgz' -mtime +7 -delete
echo "Wrote $out"
