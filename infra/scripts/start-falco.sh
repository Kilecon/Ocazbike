#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
RELEASE_DIR=$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd)
: "${VPS_DIR:?Missing VPS_DIR}"
webhook_file="$VPS_DIR/da/secrets/discord_webhook_url"

if [[ ! -s "$webhook_file" ]]; then
  echo "Configure da/secrets/discord_webhook_url before starting Falco." >&2
  exit 1
fi

DISCORD_WEBHOOK_URL=$(<"$webhook_file")
export DISCORD_WEBHOOK_URL

docker compose -p ocazbike-falco -f "$RELEASE_DIR/infra/compose.falco.yaml" \
  --project-directory "$RELEASE_DIR/infra" \
  up -d --wait --wait-timeout 60
