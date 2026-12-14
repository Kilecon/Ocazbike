#!/usr/bin/env bash
set -euo pipefail

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
temporary=$(mktemp -d)
cleanup() {
  rm -f "$temporary/branch.sh" "$temporary/deploy.sh" "$temporary/commands" "$temporary/output"
  rmdir "$temporary/production" "$temporary"
}
trap cleanup EXIT
mkdir "$temporary/production"

awk '
  /^      - name: Require main or develop$/ { in_step=1; next }
  in_step && /^      - name:/ { exit }
  in_step && /^        run: \|$/ { in_run=1; next }
  in_run { sub(/^          /, ""); print }
' "$ROOT/.github/workflows/deploy-production.yml" > "$temporary/branch.sh"
[[ -s "$temporary/branch.sh" ]]
for ref in refs/heads/main refs/heads/develop; do
  DEPLOY_REF="$ref" bash "$temporary/branch.sh"
done
if DEPLOY_REF=refs/heads/feature /bin/bash "$temporary/branch.sh" > "$temporary/output" 2>&1; then
  echo "Production deployment accepted an unsupported branch." >&2
  exit 1
fi

sed -n '/^          script: |$/,$p' "$ROOT/.github/workflows/deploy-production.yml" |
  sed '1d;s/^            //' > "$temporary/deploy.sh"
[[ -s "$temporary/deploy.sh" ]]
export PRODUCTION_VPS_DIR="$temporary/production" COMMAND_LOG="$temporary/commands"

record_step() { printf '%s\n' "$1" >> "$COMMAND_LOG"; }
docker() {
  case "$*" in
    "compose config --quiet") record_step config ;;
    "compose config --images")
      record_step images
      [[ ${OMIT_IMAGE:-} == api ]] || printf '%s\n' ghcr.io/kilecon/ocazbike-api:release
      [[ ${OMIT_IMAGE:-} == spa ]] || printf '%s\n' ghcr.io/kilecon/ocazbike-spa:release
      [[ ${OMIT_IMAGE:-} == garage ]] || printf '%s\n' ghcr.io/kilecon/ocazbike-garage:release ;;
    "compose pull") record_step pull ;;
    "compose up -d --pull never --remove-orphans --wait --wait-timeout 180") record_step up ;;
    "compose exec -T api bun -e "*) record_step observability-ready ;;
    "compose ps") record_step ps ;;
    *) printf 'Unexpected Docker command: %s\n' "$*" >&2; return 2 ;;
  esac
}
export -f record_step docker

: > "$COMMAND_LOG"
/bin/bash "$temporary/deploy.sh" > "$temporary/output"
[[ "$(cat "$COMMAND_LOG")" == $'config\nimages\npull\nup\nobservability-ready\nps' ]]

: > "$COMMAND_LOG"
if OMIT_IMAGE=spa /bin/bash "$temporary/deploy.sh" > "$temporary/output" 2>&1; then
  echo "Production deployment accepted a Compose file without the latest SPA image." >&2
  exit 1
fi
[[ "$(cat "$COMMAND_LOG")" == $'config\nimages' ]]

: > "$COMMAND_LOG"
if PRODUCTION_VPS_DIR=relative /bin/bash "$temporary/deploy.sh" > "$temporary/output" 2>&1; then
  echo "Production deployment accepted a relative VPS directory." >&2
  exit 1
fi
[[ ! -s "$COMMAND_LOG" ]]
echo "Production deployment tests passed: Compose image checks, pull/up order, absolute target path."
