#!/usr/bin/env bash
set -euo pipefail
umask 077

fail() { printf 'Release: %s\n' "$*" >&2; exit 1; }

: "${VPS_DIR:?Missing VPS_DIR}"
[[ "$VPS_DIR" == /* ]] || fail "VPS_DIR must be an absolute path."
SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
RELEASE_DIR=${RELEASE_DIR:-$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd)}
state="$VPS_DIR/data/release"
mkdir -p "$state"
chmod 700 "$state"
exec 9>"$state/lock"
flock -n 9 || fail "Another deployment or rollback is running."

current=-
previous=-
pending=no
if [[ -f "$state/status" ]]; then
  mapfile -t status < "$state/status"
  [[ "${#status[@]}" == 3 && "${status[0]}" =~ ^(-|release\.[[:alnum:]]+)$ &&
     "${status[1]}" =~ ^(-|release\.[[:alnum:]]+)$ &&
     "${status[2]}" =~ ^(yes|no)$ ]] || fail "Invalid release state."
  current=${status[0]} previous=${status[1]} pending=${status[2]}
fi

work=$(mktemp -d "$state/work.XXXXXXXX")
env_file=
cleanup() {
  if [[ -n "$env_file" ]]; then rm -f -- "$env_file"; fi
  rm -f -- "$work/status" "$work/manage-release.sh"
  rmdir -- "$work"
}
trap cleanup EXIT

save_status() {
  printf '%s\n' "$@" > "$work/status"
  mv -f -- "$work/status" "$state/status"
}

validate_target() {
  [[ "$DEPLOY_SHA" =~ ^[0-9a-f]{40}$ ]] || fail "Invalid release commit."
  [[ -f "$RELEASE_DIR/infra/compose.release.yaml" ]] ||
    fail "Release bundle is missing its Compose file."
  chmod a+r "$RELEASE_DIR/infra/docker/otel-collector.yaml"
  local image
  for image in "$RELEASE_API_IMAGE" "$RELEASE_SPA_IMAGE" "$RELEASE_GARAGE_IMAGE"; do
    [[ "$image" =~ ^ghcr\.io/[a-z0-9._/-]+@sha256:[0-9a-f]{64}$ ]] ||
      fail "All application images must be GHCR digests."
  done
  export RELEASE_API_IMAGE RELEASE_SPA_IMAGE RELEASE_GARAGE_IMAGE VPS_DIR
  export VPS_SECRETS_DIR="$VPS_DIR/secrets"
}

compose() {
  docker compose -p infra --env-file "$VPS_DIR/da/.env" \
    -f "$RELEASE_DIR/infra/compose.release.yaml" \
    --project-directory "$RELEASE_DIR/infra" "$@"
}

pull_target() {
  docker compose -p infra --project-directory "$RELEASE_DIR/infra" \
    --env-file /dev/null -f "$RELEASE_DIR/infra/compose.release.yaml" \
    pull --policy missing
  docker image inspect "$RELEASE_API_IMAGE" "$RELEASE_SPA_IMAGE" "$RELEASE_GARAGE_IMAGE" >/dev/null
}

schema_fingerprint() {
  docker volume inspect infra_sqlite-data >/dev/null
  docker run --rm --network none --read-only --cap-drop ALL \
    --security-opt no-new-privileges --user 10001:10001 \
    --mount type=volume,source=infra_sqlite-data,target=/data,readonly \
    --entrypoint bun "$RELEASE_API_IMAGE" -e '
      const { Database } = require("bun:sqlite");
      const { createHash } = require("node:crypto");
      const db = new Database("/data/elysia.sqlite", { readonly: true });
      db.exec("PRAGMA busy_timeout = 5000; BEGIN");
      const schema = db.query("SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY type, name").all();
      const migrations = db.query("SELECT hash, created_at FROM __drizzle_migrations ORDER BY id").all();
      if (!migrations.length) throw new Error("Missing applied migrations");
      console.log(createHash("sha256").update(JSON.stringify([schema, migrations])).digest("hex"));
      db.close();
    '
}

up_target() {
  compose config --quiet
  compose up --no-build --pull never -d --force-recreate --remove-orphans --wait --wait-timeout 180
  if [[ -f "$RELEASE_DIR/infra/compose.observability.yaml" ]]; then
    compose exec -T api bun -e '
    for (const url of ["http://openobserve:5080/healthz", "http://otel-collector:13133/"]) {
      let ready = false;
      for (let attempt = 0; attempt < 60; attempt++) {
        try {
          if ((await fetch(url, { signal: AbortSignal.timeout(2000) })).ok) { ready = true; break; }
        } catch (error) {
          if (attempt === 59) throw error;
        }
        await Bun.sleep(1000);
      }
      if (!ready) throw new Error(`Observability service not ready: ${url}`);
    }
    '
  fi
  compose ps
}

case "${1:-}" in
  deploy)
    validate_target
    [[ "$RELEASE_DIR" == "$VPS_DIR/releases/$DEPLOY_SHA" ]] ||
      fail "Release bundle path does not match DEPLOY_SHA."
    mkdir -p "$VPS_DIR/secrets"
    pull_target

    install -m 700 -- "$0" "$work/manage-release.sh"
    mv -f -- "$work/manage-release.sh" "$state/manage-release.sh"
    save_status "$current" "$previous" yes
    RELEASE_DIR="$VPS_DIR/releases/$DEPLOY_SHA" \
      bash "$RELEASE_DIR/infra/scripts/init-release-secrets.sh"
    bash "$RELEASE_DIR/infra/docker/init-observability-secrets.sh" "$VPS_DIR/secrets"
    mkdir -p "$VPS_DIR/da/logs"
    up_target

    fingerprint=$(schema_fingerprint)
    [[ "$fingerprint" =~ ^[0-9a-f]{64}$ ]] || fail "Invalid SQLite fingerprint."
    snapshot=$(mktemp -d "$state/release.XXXXXXXX")
    printf '%s\n' "$DEPLOY_SHA" "$RELEASE_API_IMAGE" "$RELEASE_SPA_IMAGE" \
      "$RELEASE_GARAGE_IMAGE" "$fingerprint" > "$snapshot/manifest"
    cp -- "$VPS_DIR/da/.env" "$snapshot/env"
    save_status "${snapshot##*/}" "$current" no

    if [[ "${DEPLOY_FALCO:-false}" == true ]]; then
      VPS_DIR="$VPS_DIR" bash "$RELEASE_DIR/infra/scripts/start-falco.sh" ||
        fail "The application is deployed, but Falco failed to start."
    else
      echo "Falco deployment skipped for this release."
    fi
    echo "Deployment completed."
    ;;
  rollback)
    target=$previous
    [[ "$pending" == yes ]] && target=$current
    [[ "$target" != - ]] || fail "No verified release available for rollback."
    mapfile -t manifest < "$state/$target/manifest"
    [[ "${#manifest[@]}" == 5 && "${manifest[4]}" =~ ^[0-9a-f]{64}$ ]] ||
      fail "Invalid rollback manifest."
    DEPLOY_SHA=${manifest[0]} RELEASE_API_IMAGE=${manifest[1]}
    RELEASE_SPA_IMAGE=${manifest[2]} RELEASE_GARAGE_IMAGE=${manifest[3]}
    RELEASE_DIR="$VPS_DIR/releases/$DEPLOY_SHA"
    validate_target
    pull_target
    fingerprint=$(schema_fingerprint) ||
      fail "Cannot verify the live SQLite database; nothing was restored."
    [[ "$fingerprint" == "${manifest[4]}" ]] ||
      fail "SQLite schema or migration history changed; rollback refused to preserve data."

    env_file=$(mktemp "$VPS_DIR/da/.env.rollback.XXXXXXXX")
    cp -- "$state/$target/env" "$env_file"
    save_status "$current" "$previous" yes
    mv -f -- "$env_file" "$VPS_DIR/da/.env"
    env_file=
    up_target
    [[ "$(schema_fingerprint)" == "${manifest[4]}" ]] ||
      fail "Could not confirm that SQLite stayed compatible after rollback."
    if [[ "$target" == "$current" ]]; then
      save_status "$current" "$previous" no
    else
      save_status "$target" "$current" no
    fi
    echo "Rollback completed without overwriting SQLite or release secrets."
    ;;
  *) fail "Usage: $0 deploy|rollback" ;;
esac
