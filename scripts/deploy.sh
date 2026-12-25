#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

: "${APP_IMAGE:?APP_IMAGE is required}"

docker compose -f docker-compose.prod.yml pull app
docker compose -f docker-compose.prod.yml up -d --no-build --remove-orphans

for _ in $(seq 1 30); do
  if docker compose -f docker-compose.prod.yml exec -T app \
    node -e "fetch('http://127.0.0.1:3000/login').then((res) => process.exit(res.ok ? 0 : 1)).catch(() => process.exit(1))"; then
    docker image prune -f >/dev/null
    exit 0
  fi
  sleep 2
done

docker compose -f docker-compose.prod.yml logs app --tail 80
exit 1
