#!/usr/bin/env bash
set -euo pipefail
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
directory=$(mktemp -d)
files=(openobserve_root_email openobserve_root_password openobserve_s3_access_key \
  openobserve_s3_secret_key openobserve.env openobserve_authorization)
cleanup() {
  for file in "${files[@]}"; do rm -f "$directory/$file"; done
  rmdir "$directory"
}
trap cleanup EXIT
bash "$ROOT/infra/docker/init-observability-secrets.sh" "$directory" --generate
before=$(sha256sum "$directory"/*)
bash "$ROOT/infra/docker/init-observability-secrets.sh" "$directory" --generate
[[ "$(sha256sum "$directory"/*)" == "$before" ]]
[[ $(stat -c %a "$directory") == 700 ]]
[[ $(cat "$directory/openobserve_s3_access_key") =~ ^GK[[:xdigit:]]{24}$ ]]
[[ $(stat -c %a "$directory/openobserve_s3_secret_key") == 644 ]]
[[ $(cat "$directory/openobserve_authorization") == "Basic $(printf '%s:%s' \
  "$(cat "$directory/openobserve_root_email")" "$(cat "$directory/openobserve_root_password")" | base64 -w 0)" ]]
printf weak > "$directory/openobserve_root_password"
if bash "$ROOT/infra/docker/init-observability-secrets.sh" "$directory"; then
  echo "Weak OpenObserve bootstrap password was accepted." >&2
  exit 1
fi
echo "OpenObserve credential tests passed: generated once, mounted files, password validation."
