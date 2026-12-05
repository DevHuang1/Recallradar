#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="${ROOT_DIR:-/opt/ai4sdg}"
COMPOSE_FILE="${COMPOSE_FILE:-$ROOT_DIR/docker-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/.env}"
DUMP_FILE="${1:?Usage: $0 /path/to/postgres-YYYY...dump}"

if [[ ! -f "$ENV_FILE" || ! -f "$DUMP_FILE" ]]; then
  echo "Environment file or dump file is missing" >&2
  exit 1
fi
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

read -r -p "This replaces all data in $POSTGRES_DB. Type RESTORE to continue: " answer
[[ "$answer" == "RESTORE" ]] || { echo "Cancelled"; exit 1; }

docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d db

docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T db \
  pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  --clean --if-exists --no-owner --no-privileges < "$DUMP_FILE"

echo "PostgreSQL restore completed. Restart the app if required."
