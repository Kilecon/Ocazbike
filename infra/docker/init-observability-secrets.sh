#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

directory=${1:?Usage: init-observability-secrets.sh SECRET_DIRECTORY [--generate]}
[[ ! -L "$directory" ]] || { echo "Refusing symlinked secret directory." >&2; exit 1; }
mkdir -p "$directory"
chmod 700 "$directory"
names=(openobserve_root_email openobserve_root_password openobserve_s3_access_key openobserve_s3_secret_key)
for name in "${names[@]}" openobserve.env openobserve_authorization; do
  [[ ! -L "$directory/$name" ]] || { echo "Refusing symlinked secret: $name" >&2; exit 1; }
done
if [[ "${2:-}" == --generate ]]; then
  [[ -s "$directory/openobserve_root_email" ]] ||
    printf '%s' "${OPENOBSERVE_ROOT_EMAIL:-ops@ocazbike.local}" > "$directory/openobserve_root_email"
  [[ -s "$directory/openobserve_root_password" ]] ||
    printf 'Aa1!%s' "$(openssl rand -hex 32)" > "$directory/openobserve_root_password"
  [[ -s "$directory/openobserve_s3_secret_key" ]] ||
    openssl rand -hex 32 > "$directory/openobserve_s3_secret_key"
  [[ -s "$directory/openobserve_s3_access_key" ]] ||
    printf 'GK%s' "$(openssl rand -hex 12)" > "$directory/openobserve_s3_access_key"
fi
for name in "${names[@]}"; do
  [[ -s "$directory/$name" ]] || { echo "Missing OpenObserve secret: $name" >&2; exit 1; }
  value=$(cat "$directory/$name")
  [[ "$value" != *$'\n'* && "$value" != *$'\r'* ]] ||
    { echo "OpenObserve secrets must be single-line: $name" >&2; exit 1; }
done
password=$(cat "$directory/openobserve_root_password")
[[ ${#password} -ge 16 && ${#password} -le 128 && "$password" =~ [a-z] &&
  "$password" =~ [A-Z] && "$password" =~ [0-9] && "$password" =~ [^[:alnum:]] ]] ||
  { echo "OpenObserve password requires 16-128 characters, upper/lowercase, digit and special character." >&2; exit 1; }
[[ $(cat "$directory/openobserve_root_email") == *@* &&
  $(cat "$directory/openobserve_s3_access_key") =~ ^GK[[:xdigit:]]{24}$ &&
  $(cat "$directory/openobserve_s3_secret_key") =~ ^[[:xdigit:]]{64}$ ]] ||
  { echo "Invalid OpenObserve email or Garage S3 key format." >&2; exit 1; }
temporary=$(mktemp -d "$directory/.openobserve.XXXXXXXX")
trap 'rm -f "$temporary/env" "$temporary/authorization"; rmdir "$temporary"' EXIT
for pair in ZO_ROOT_USER_EMAIL:openobserve_root_email ZO_ROOT_USER_PASSWORD:openobserve_root_password \
  ZO_S3_ACCESS_KEY:openobserve_s3_access_key ZO_S3_SECRET_KEY:openobserve_s3_secret_key; do
  name=${pair%%:*}
  value=$(cat "$directory/${pair#*:}")
  value=${value//\\/\\\\}
  value=${value//\"/\\\"}
  value=${value//\$/\\\$}
  printf '%s="%s"\n' "$name" "$value" >> "$temporary/env"
done
printf 'Basic %s' "$(printf '%s:%s' "$(cat "$directory/openobserve_root_email")" \
  "$(cat "$directory/openobserve_root_password")" | base64 -w 0)" > "$temporary/authorization"
# The parent directory is private; only the owning containers mount these files.
chmod 644 "$temporary/env" "$temporary/authorization"
mv "$temporary/env" "$directory/openobserve.env"
mv "$temporary/authorization" "$directory/openobserve_authorization"
chmod 644 "$directory/openobserve_s3_access_key" "$directory/openobserve_s3_secret_key"
echo "OpenObserve runtime credential files prepared."
