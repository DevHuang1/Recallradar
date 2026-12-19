#!/bin/sh
set -eu
case "${ADMIN_TOKEN:-}" in
  ''|dev-admin|change-me-to-a-long-random-token|replace-with-a-long-random-token)
    echo "Set a unique ADMIN_TOKEN in the server .env before starting the production service." >&2
    exit 1
    ;;
esac
if [ -f ./scripts/activate_bundled_snapshot.py ]; then
  python3 ./scripts/activate_bundled_snapshot.py
fi
exec recallradar-asean
