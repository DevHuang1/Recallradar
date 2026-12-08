#!/usr/bin/env bash
# Upload this repo from your computer to the VPS.
#
# Usage:
#   bash scripts/upload-to-vps.sh root@203.0.113.10
#   SSH_PORT=2222 bash scripts/upload-to-vps.sh deploy@vps.example.com /opt/ai4sdg
#
# Safety rules:
#   - .env is never uploaded or overwritten.
#   - data/admin_state.json, data/record_reports.json and data/sync_status.json
#     are kept on the server (ops state and scraper state).
#   - Active snapshots, audit events, passports and regulator sign-offs are
#     server-side state and are never overwritten by a deploy.
#   - target/, .git/, node_modules/ and .expo/ are not uploaded.
#   - A missing server-side .env is seeded from deploy/env.production.example.
set -euo pipefail

REMOTE="${1:-}"
REMOTE_DIR="${2:-/opt/ai4sdg}"

if [ -z "$REMOTE" ]; then
  cat >&2 <<'USAGE'
Usage: bash scripts/upload-to-vps.sh user@vps-host [remote-dir]

Examples:
  bash scripts/upload-to-vps.sh root@203.0.113.10
  SSH_PORT=2222 bash scripts/upload-to-vps.sh deploy@vps.example.com /opt/ai4sdg

Requires SSH access to the VPS and rsync locally (macOS ships rsync).
USAGE
  exit 1
fi

if ! command -v rsync >/dev/null 2>&1; then
  echo "rsync is required locally." >&2
  exit 1
fi

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SSH_ARGS=""
RSYNC_SSH="ssh"
if [ -n "${SSH_PORT:-}" ]; then
  SSH_ARGS="-p $SSH_PORT"
  RSYNC_SSH="ssh -p $SSH_PORT"
fi

echo "==> Preparing $REMOTE:$REMOTE_DIR"
ssh $SSH_ARGS "$REMOTE" "mkdir -p '$REMOTE_DIR' 2>/dev/null && [ -w '$REMOTE_DIR' ] || { sudo mkdir -p '$REMOTE_DIR' && sudo chown \"\$(id -u):\$(id -g)\" '$REMOTE_DIR'; }"

echo "==> Uploading from $ROOT"
rsync -azh --progress \
  -e "$RSYNC_SSH" \
  --exclude '.git/' \
  --exclude 'target/' \
  --exclude 'node_modules/' \
  --exclude '.expo/' \
  --exclude '.env' \
  --exclude '*.log' \
  --exclude '.DS_Store' \
  --exclude 'data/live_recalls.json' \
  --exclude 'submission/' \
  --exclude 'data/admin_state.json' \
  --exclude 'data/record_reports.json' \
  --exclude 'data/sync_status.json' \
  --exclude 'data/passports.json' \
  --exclude 'data/regulator_signoffs.json' \
  --exclude 'data/correction_proposals.json' \
  --exclude 'data/audit_events.jsonl' \
  --exclude 'data/live/' \
  --exclude 'data/snapshots/' \
  --exclude 'data/manifests/' \
  "$ROOT/" "$REMOTE:$REMOTE_DIR/"

echo "==> Preparing server-side .env"
ssh $SSH_ARGS "$REMOTE" "cd '$REMOTE_DIR' && if [ ! -f .env ]; then cp deploy/env.production.example .env && chmod 600 .env && echo '    created .env from deploy/env.production.example'; else echo '    .env already exists (left untouched)'; fi; chmod +x scripts/*.sh 2>/dev/null || true"

echo
echo "Upload complete."
echo
echo "Next, on the VPS:"
echo "  ssh ${SSH_PORT:+-p $SSH_PORT }$REMOTE"
echo "  cd $REMOTE_DIR"
echo "  bash scripts/vps-preflight.sh"
echo "  nano .env                       # ADMIN_TOKEN, PUBLIC_BASE_URL, APP_PORT"
echo "  docker compose -f docker-compose.prod.yml up -d --build"
echo "  curl -fsS http://127.0.0.1:\${APP_PORT:-8080}/api/health"
echo
echo "Then add the ai4sdg.huangbuilds.tech vhost to the proxy already running"
echo "on the VPS (see DEPLOY.md section 6)."
