#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="${ROOT_DIR:-/opt/ai4sdg}"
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

python3 - "$ROOT_DIR/data/record_reports.json" "$ROOT_DIR/data/outcome_reports.json" <<'PY' \
| docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T db psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"
import json
import pathlib
import sys

record_path, outcome_path = map(pathlib.Path, sys.argv[1:])

def text(value):
    if value is None:
        return "NULL"
    return "'" + str(value).replace("'", "''") + "'"

def number(value):
    if value is None:
        return "NULL"
    return str(int(value))

print("BEGIN;")
if record_path.exists():
    for row in json.loads(record_path.read_text()):
        print("INSERT INTO record_reports (id, record_id, category, message, created_at_unix, status, reviewed_at_unix) VALUES (%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (id) DO NOTHING;" % (
            text(row["id"]), text(row["record_id"]), text(row["category"]), text(row["message"]),
            number(row["created_at_unix"]), text(row.get("status", "new")), number(row.get("reviewed_at_unix"))))
if outcome_path.exists():
    for row in json.loads(outcome_path.read_text()):
        print("INSERT INTO outcome_reports (id, idempotency_key, context, outcome, action, usefulness, language, mode, country_code, region_code, source_record_id, created_at_unix, received_at_unix, status, reviewed_at_unix) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (id) DO NOTHING;" % (
            text(row["id"]), text(row.get("idempotency_key")), text(row["context"]), text(row["outcome"]),
            text(row["action"]), text(row.get("usefulness")), text(row["language"]), text(row["mode"]),
            text(row.get("country_code")), text(row.get("region_code")), text(row.get("source_record_id")),
            number(row["created_at_unix"]), number(row["received_at_unix"]), text(row.get("status", "new")),
            number(row.get("reviewed_at_unix"))))
print("INSERT INTO audit_events (event_type, entity_type, actor_type, metadata) VALUES ('migration_completed', 'report_store', 'migration', '{\"source\":\"json\"}'::jsonb);")
print("COMMIT;")
PY

echo "JSON report import completed. Existing rows were preserved with ON CONFLICT DO NOTHING."
