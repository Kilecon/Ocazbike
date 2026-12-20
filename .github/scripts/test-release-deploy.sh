#!/usr/bin/env bash
set -euo pipefail

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
temporary=$(mktemp -d)
cleanup() {
  find "$temporary" -type f -delete
  find "$temporary" -depth -type d -empty -delete
}
trap cleanup EXIT
mkdir -p "$temporary/da" "$temporary/secrets"

sed -n '/^          script: |$/,$p' "$ROOT/.github/workflows/deploy-release.yml" |
  sed '1d;s/^            //' > "$temporary/deploy.sh"
[[ -s "$temporary/deploy.sh" ]]
sed -n '/^      - name: Publish release images to GHCR$/,/^      - name: Upload versioned deployment bundle$/p' \
  "$ROOT/.github/workflows/deploy-release.yml" |
  sed -n '/^        run: |$/,$s/^          //p' > "$temporary/publish.sh"
[[ -s "$temporary/publish.sh" ]]
! grep -Eq 'git (fetch|show|switch|status)' "$temporary/deploy.sh"

printf -v DEPLOY_SHA '%040d' 1
export VPS_DIR="$temporary" DEPLOY_SHA ROOT
export COMMAND_LOG="$temporary/commands"
export DEPLOY_FALCO=true
export GITHUB_REPOSITORY=Example/Ocazbike GITHUB_ACTOR=test-user GITHUB_SHA=test-commit \
  GITHUB_RUN_ID=123 GITHUB_RUN_ATTEMPT=2
export GHCR_TOKEN=test-token GITHUB_OUTPUT="$temporary/images"
printf -v TEST_DIGEST 'sha256:%064d' 1
export TEST_DIGEST

record_step() {
  local step=$1
  printf '%s\n' "$step" >> "$COMMAND_LOG"
  if [[ "$FAIL_STEP" == "$step" ]]; then
    printf 'Simulated failure: %s\n' "$step" >&2
    return 1
  fi
}

make_bundle() {
  tar -C "$ROOT" -czf "$VPS_DIR/release-bundle-$DEPLOY_SHA.tar.gz" -- \
    infra/compose.release.yaml infra/compose.observability.yaml infra/compose.falco.yaml infra/docker \
    infra/scripts/manage-release.sh infra/scripts/init-release-secrets.sh \
    infra/scripts/start-falco.sh
}

id() { printf '1002\n'; }

bash() {
  local script=${1##*/}
  case "$script" in
    init-release-secrets.sh)
      record_step secrets || return 1
      printf 'SPA_APP_ID=%s\n' "$DEPLOY_SHA" > "$VPS_DIR/da/.env" ;;
    init-observability-secrets.sh) record_step observability-secrets ;;
    start-falco.sh) record_step falco ;;
    *) /bin/bash "$@" ;;
  esac
}

docker() {
  local command=$1 subcommand=$2
  case "$command $subcommand" in
    'login ghcr.io')
      local token user_flag=$3 username=$4 password_flag=$5
      read -r token
      [[ "$token" == test-token && "$user_flag $username $password_flag" == '-u test-user --password-stdin' ]] || return 2
      record_step login ;;
    'logout ghcr.io') record_step logout ;;
    'image inspect')
      local api_image=$3 spa_image=$4 garage_image=$5
      [[ "$api_image $spa_image $garage_image" == "$RELEASE_API_IMAGE $RELEASE_SPA_IMAGE $RELEASE_GARAGE_IMAGE" ]] || return 2
      record_step inspect ;;
    'image tag')
      local source_image=$3 tagged_image=$4
      local service=${source_image#ocazbike-}
      service=${service%:release}
      [[ "$source_image" == "ocazbike-$service:release" &&
        ( "$tagged_image" == "ghcr.io/example/ocazbike-$service:sha-test-commit-123-2" ||
          "$tagged_image" == "ghcr.io/example/ocazbike-$service:release" ) ]] || return 2
      case "$tagged_image" in
        *:sha-test-commit-123-2) record_step "tag-$service" ;;
        *:release) record_step "tag-release-$service" ;;
        *) return 2 ;;
      esac ;;
    'image push')
      local tagged_image=$3
      local service=${tagged_image#ghcr.io/example/ocazbike-}
      service=${service%%:*}
      case "$tagged_image" in
        *:sha-test-commit-123-2)
          record_step "push-$service" || return 1
          if [[ ${BAD_DIGEST:-} == "$service" ]]; then
            printf 'sha-test-commit-123-2: digest: invalid size: 1\n'
          else
            printf 'sha-test-commit-123-2: digest: %s size: 1\n' "$TEST_DIGEST"
          fi ;;
        *:release)
          record_step "push-release-$service" ;;
        *) return 2 ;;
      esac ;;
    'compose -p')
      local args=" $* "
      case "$args" in
        *" pull --policy missing "*)
          [[ "$args" == *"$VPS_DIR/releases/"* ]] || return 2
          record_step pull ;;
        *" config --quiet "*)
          record_step config ;;
        *" up --no-build --pull never -d --force-recreate --remove-orphans --wait --wait-timeout 180 "*)
          local collector_mode
          collector_mode=$(stat -c %a "$RELEASE_DIR/infra/docker/otel-collector.yaml")
          [[ ( "$collector_mode" == 644 || "$collector_mode" == 755 ) &&
             "$(stat -c %a "$VPS_DIR/data/release/status")" == 600 ]] || return 2
          record_step up ;;
        *" ps "*)
          record_step ps ;;
        *" exec -T api bun -e "*)
          record_step observability-ready ;;
        *) printf 'Unmatched Compose command: %s\n' "$args" >&2; return 2 ;;
      esac ;;
    'volume inspect')
      local volume=$3
      [[ "$volume" == infra_sqlite-data ]] ;;
    'run --rm')
      [[ " $* " == *' type=volume,source=infra_sqlite-data,target=/data,readonly '* ]] || return 2
      record_step schema || return 1
      printf '%064d\n' "${SCHEMA_VERSION:-1}" ;;
    *) return 2 ;;
  esac
}
export -f record_step id bash docker

: > "$COMMAND_LOG"
/bin/bash -eo pipefail "$temporary/publish.sh" > "$temporary/output" 2>&1
[[ "$(cat "$COMMAND_LOG")" == $'login\ntag-api\npush-api\ntag-spa\npush-spa\ntag-garage\npush-garage\ntag-release-api\npush-release-api\ntag-release-spa\npush-release-spa\ntag-release-garage\npush-release-garage\nlogout' ]]
diff -u <(printf '%s=ghcr.io/example/ocazbike-%s@%s\n' \
  api api "$TEST_DIGEST" spa spa "$TEST_DIGEST" garage garage "$TEST_DIGEST") "$GITHUB_OUTPUT"

IFS= read -r api < "$GITHUB_OUTPUT"
spa=$(sed -n '2p' "$GITHUB_OUTPUT")
garage=$(sed -n '3p' "$GITHUB_OUTPUT")
export RELEASE_API_IMAGE=${api#api=} RELEASE_SPA_IMAGE=${spa#spa=}
export RELEASE_GARAGE_IMAGE=${garage#garage=}

: > "$COMMAND_LOG"
: > "$GITHUB_OUTPUT"
if BAD_DIGEST=api /bin/bash -eo pipefail "$temporary/publish.sh" > "$temporary/output" 2>&1; then
  echo "Publication accepted an invalid image digest." >&2
  exit 1
fi
[[ ! -s "$GITHUB_OUTPUT" ]]
[[ "$(cat "$COMMAND_LOG")" == $'login\ntag-api\npush-api\nlogout' ]]

: > "$COMMAND_LOG"
if RELEASE_GARAGE_IMAGE= /bin/bash "$temporary/deploy.sh" > "$temporary/output" 2>&1; then
  echo "Deployment accepted missing image references." >&2
  exit 1
fi
[[ ! -s "$COMMAND_LOG" ]]

steps=(pull inspect secrets observability-secrets config up observability-ready ps schema falco)
expected=""
for step in "${steps[@]}"; do
  expected+="${step}"$'\n'
  export FAIL_STEP="$step"
  make_bundle
  : > "$COMMAND_LOG"
  if /bin/bash "$temporary/deploy.sh" > "$temporary/output" 2>&1; then
    echo "Deployment incorrectly succeeded after failure at $step." >&2
    exit 1
  fi
  [[ "$(cat "$COMMAND_LOG")" == "${expected%$'\n'}" ]] || {
    cat "$temporary/output" >&2
    exit 1
  }
  if grep -Fq 'Deployment completed.' "$temporary/output"; then
    echo "Deployment reported success after failure at $step." >&2
    exit 1
  fi
done
grep -Fq 'The application is deployed, but Falco failed to start.' "$temporary/output"

export FAIL_STEP=""
make_bundle
: > "$COMMAND_LOG"
/bin/bash "$temporary/deploy.sh" > "$temporary/output" 2>&1
[[ "$(cat "$COMMAND_LOG")" == "${expected%$'\n'}" ]]
grep -Fxq 'Deployment completed.' "$temporary/output"

old_sha=$DEPLOY_SHA
printf -v DEPLOY_SHA '%040d' 2
export DEPLOY_SHA
make_bundle
: > "$COMMAND_LOG"
DEPLOY_FALCO=false FAIL_STEP=falco /bin/bash "$temporary/deploy.sh" > "$temporary/output" 2>&1
[[ "$(cat "$COMMAND_LOG")" == "${expected%$'\n'falco$'\n'}" ]]
grep -Fxq 'Falco deployment skipped for this release.' "$temporary/output"
grep -Fxq 'Deployment completed.' "$temporary/output"

: > "$COMMAND_LOG"
if SCHEMA_VERSION=2 /bin/bash "$temporary/data/release/manage-release.sh" rollback > "$temporary/output" 2>&1; then
  echo "Rollback accepted a changed SQLite schema." >&2
  exit 1
fi
[[ "$(cat "$COMMAND_LOG")" == $'pull\ninspect\nschema' ]]
grep -Fq 'SQLite schema or migration history changed' "$temporary/output"

: > "$COMMAND_LOG"
chmod 600 "$temporary/releases/$old_sha/infra/docker/otel-collector.yaml"
/bin/bash "$temporary/data/release/manage-release.sh" rollback > "$temporary/output" 2>&1
[[ "$(cat "$COMMAND_LOG")" == $'pull\ninspect\nschema\nconfig\nup\nobservability-ready\nps\nschema' ]]
[[ "$(cat "$temporary/da/.env")" == "SPA_APP_ID=$old_sha" ]]
grep -Fxq 'Rollback completed without overwriting SQLite or release secrets.' "$temporary/output"

: > "$COMMAND_LOG"
make_bundle
if FAIL_STEP=up /bin/bash "$temporary/deploy.sh" > "$temporary/output" 2>&1; then
  echo "Deployment ignored a failed Compose startup." >&2
  exit 1
fi
/bin/bash "$temporary/data/release/manage-release.sh" rollback > "$temporary/output" 2>&1
[[ "$(cat "$temporary/da/.env")" == "SPA_APP_ID=$old_sha" ]]
echo "Release deployment tests passed: GHCR digests, bundle deployment, and schema-safe rollback."
