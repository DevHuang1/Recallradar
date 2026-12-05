#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="${ROOT_DIR:-/opt/ai4sdg}"
BACKUP_DIR="${BACKUP_DIR:-/opt/backups/ai4sdg}"
COMPOSE_FILE="${COMPOSE_FILE:-$ROOT_DIR/docker-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/.env}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE" >&2
  exit 1
fi
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"

echo "Creating PostgreSQL backup..."
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T db \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom \
  > "$BACKUP_DIR/postgres-$stamp.dump"

if [[ -d "$ROOT_DIR/data" ]]; then
  tar -C "$ROOT_DIR" -czf "$BACKUP_DIR/data-$stamp.tar.gz" data
fi

find "$BACKUP_DIR" -type f \( -name 'postgres-*.dump' -o -name 'data-*.tar.gz' \) -mtime +14 -delete
chmod 600 "$BACKUP_DIR"/* 2>/dev/null || true
printf 'Backups written to %s\n' "$BACKUP_DIR"
