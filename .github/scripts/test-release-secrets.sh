#!/usr/bin/env bash
set -euo pipefail
umask 077

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
temporary=$(mktemp -d)
files=(jwt_secret bootstrap_admin_password encryption_key garage_rpc_secret garage_access_key \
  garage_secret_key garage_credentials openobserve_root_email openobserve_root_password openobserve_s3_access_key \
  openobserve_s3_secret_key discord_webhook_url store_information_initial_data smtp_password \
  mailpit_smtp_password mailpit_smtp_auth)
cleanup() {
  for file in "${files[@]}"; do rm -f "$temporary/da/secrets/$file"; done
  rm -f "$temporary/github-env" "$temporary/output" "$temporary/missing" \
    "$temporary/infra/compose.yaml" "$temporary/infra/compose.release.yaml" \
    "$temporary/infra/compose.observability.yaml" \
    "$temporary/infra/scripts/init-release-secrets.sh" "$temporary/da/.env"
  rmdir "$temporary/da/secrets" "$temporary/da" "$temporary/infra/scripts" \
    "$temporary/infra" "$temporary"
}
trap cleanup EXIT
mkdir -p "$temporary/infra/scripts" "$temporary/da/secrets"
cp "$ROOT/infra/compose.yaml" "$ROOT/infra/compose.release.yaml" \
  "$ROOT/infra/compose.observability.yaml" "$temporary/infra/"
cp "$ROOT/infra/scripts/init-release-secrets.sh" "$temporary/infra/scripts/"
export VPS_DIR="$temporary" RELEASE_DIR="$temporary"
export GITHUB_ENV="$temporary/github-env"
export JWT_SECRET=01234567890123456789012345678901
export BOOTSTRAP_ADMIN_PASSWORD=test-bootstrap-password
export ENCRYPTION_KEY=eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee
export GARAGE_RPC_SECRET=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
export GARAGE_DEFAULT_ACCESS_KEY=test-access
export GARAGE_DEFAULT_SECRET_KEY="spaces \$VAR 'quoted' \"double\" \\path"
export OPENOBSERVE_ROOT_EMAIL=admin@example.com
export OPENOBSERVE_ROOT_PASSWORD=Test-password-long1!
export OPENOBSERVE_S3_ACCESS_KEY=GK0123456789abcdef01234567
export OPENOBSERVE_S3_SECRET_KEY=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
export DISCORD_WEBHOOK_URL=https://discord.example/api/webhooks/test/fake-token
export SPA_API_URL=https://api.release.example.com
export CORS_ORIGIN=https://release.example.com
export STORE_INFORMATION_INITIAL_DATA="{\"name\":\"L'atelier \$HOME\",\"address\":\"line\\\\next\"}"

if env -u JWT_SECRET bash "$ROOT/.github/scripts/prepare-release-secrets.sh" \
  > "$temporary/missing" 2>&1; then
  echo "Missing-secret validation failed." >&2
  exit 1
fi
if env -u OPENOBSERVE_ROOT_EMAIL bash "$ROOT/.github/scripts/prepare-release-secrets.sh" \
  > "$temporary/missing" 2>&1; then
  echo "Missing OpenObserve root email was accepted." >&2
  exit 1
fi
bash "$ROOT/.github/scripts/prepare-release-secrets.sh" > "$temporary/output"
while IFS= read -r assignment; do export "$assignment"; done < "$GITHUB_ENV"

# Simulate an existing release env file, including Compose escaping.
for name in ENCRYPTION_KEY GARAGE_RPC_SECRET GARAGE_DEFAULT_ACCESS_KEY GARAGE_DEFAULT_SECRET_KEY; do
  value=$(printenv "$name")
  value=${value//\'/\\\'}
  printf "%s='%s'\n" "$name" "$value" >> "$temporary/da/.env"
done
unset BOOTSTRAP_ADMIN_PASSWORD JWT_SECRET ENCRYPTION_KEY GARAGE_RPC_SECRET GARAGE_DEFAULT_ACCESS_KEY \
  GARAGE_DEFAULT_SECRET_KEY OPENOBSERVE_ROOT_EMAIL OPENOBSERVE_ROOT_PASSWORD OPENOBSERVE_S3_ACCESS_KEY \
  OPENOBSERVE_S3_SECRET_KEY SPA_API_URL CORS_ORIGIN \
  STORE_INFORMATION_INITIAL_DATA DISCORD_WEBHOOK_URL
original=$(sha256sum "$temporary/da/.env")
saved_key=$ENCRYPTION_KEY_B64
ENCRYPTION_KEY_B64=$(printf '%064d' 0 | base64 -w 0)
export ENCRYPTION_KEY_B64
if bash "$temporary/infra/scripts/init-release-secrets.sh" >> "$temporary/output" 2>&1; then
  echo "Legacy protected-key mismatch was not rejected." >&2
  exit 1
fi
[[ $(sha256sum "$temporary/da/.env") == "$original" ]]
ENCRYPTION_KEY_B64=$saved_key
export ENCRYPTION_KEY_B64
bash "$temporary/infra/scripts/init-release-secrets.sh" >> "$temporary/output"
chmod 644 "$temporary/da/secrets/jwt_secret"
bash "$temporary/infra/scripts/init-release-secrets.sh" >> "$temporary/output"
[[ $(stat -c %a "$temporary/da/.env") == 600 ]]
[[ $(stat -c %a "$temporary/da/secrets") == 700 ]]
for file in "${files[@]}"; do
  [[ $(stat -c %a "$temporary/da/secrets/$file") == 644 ]]
done
[[ $(stat -c %u:%g "$temporary/da/secrets/jwt_secret") == "$(id -u):$(id -g)" ]]
[[ $(cat "$temporary/da/secrets/jwt_secret") == 01234567890123456789012345678901 ]]
[[ $(cat "$temporary/da/secrets/openobserve_root_email") == admin@example.com ]]
[[ $(cat "$temporary/da/secrets/openobserve_root_password") == Test-password-long1! ]]
[[ $(cat "$temporary/da/secrets/openobserve_s3_access_key") == GK0123456789abcdef01234567 ]]
[[ $(cat "$temporary/da/secrets/openobserve_s3_secret_key") == bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb ]]
original_root_password=$(sha256sum "$temporary/da/secrets/openobserve_root_password")
saved_root_password=$OPENOBSERVE_ROOT_PASSWORD_B64
OPENOBSERVE_ROOT_PASSWORD_B64=$(printf '%s' Rotated-openobserve-password1! | base64 -w 0)
export OPENOBSERVE_ROOT_PASSWORD_B64
if bash "$temporary/infra/scripts/init-release-secrets.sh" >> "$temporary/output" 2>&1; then
  echo "OpenObserve root password rotation was not rejected." >&2
  exit 1
fi
[[ $(sha256sum "$temporary/da/secrets/openobserve_root_password") == "$original_root_password" ]]
OPENOBSERVE_ROOT_PASSWORD_B64=$saved_root_password
export OPENOBSERVE_ROOT_PASSWORD_B64
[[ $(cat "$temporary/da/secrets/garage_secret_key") == "spaces \$VAR 'quoted' \"double\" \\path" ]]
[[ $(cat "$temporary/da/secrets/store_information_initial_data") == "{\"name\":\"L'atelier \$HOME\",\"address\":\"line\\\\next\"}" ]]
[[ $(cat "$temporary/da/secrets/discord_webhook_url") == https://discord.example/api/webhooks/test/fake-token ]]
smtp_password=$(cat "$temporary/da/secrets/smtp_password")
[[ $smtp_password =~ ^[[:xdigit:]]{64}$ ]]
[[ $(cat "$temporary/da/secrets/mailpit_smtp_auth") == "ocazbike:$smtp_password" ]]
DISCORD_WEBHOOK_URL_B64="" bash "$temporary/infra/scripts/init-release-secrets.sh" >> "$temporary/output"
[[ $(cat "$temporary/da/secrets/smtp_password") == "$smtp_password" ]]
[[ ! -s "$temporary/da/secrets/discord_webhook_url" ]]

export JWT_SECRET=01234567890123456789012345678901
export BOOTSTRAP_ADMIN_PASSWORD=test-bootstrap-password
export ENCRYPTION_KEY=eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee
export GARAGE_RPC_SECRET=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
export GARAGE_DEFAULT_ACCESS_KEY=test-access
export GARAGE_DEFAULT_SECRET_KEY="spaces \$VAR 'quoted' \"double\" \\path"
export OPENOBSERVE_ROOT_EMAIL=admin@example.com OPENOBSERVE_ROOT_PASSWORD=Test-password-long1!
export OPENOBSERVE_S3_ACCESS_KEY=GK0123456789abcdef01234567
export OPENOBSERVE_S3_SECRET_KEY=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
export SPA_API_URL=https://api.release.example.com CORS_ORIGIN=https://release.example.com
if OPENOBSERVE_ROOT_PASSWORD=short bash "$ROOT/.github/scripts/prepare-release-secrets.sh" \
  > "$temporary/missing" 2>&1; then
  echo "Weak OpenObserve root password was accepted." >&2
  exit 1
fi
if OPENOBSERVE_ROOT_PASSWORD=weak-openobserve-password \
  bash "$ROOT/.github/scripts/prepare-release-secrets.sh" > "$temporary/missing" 2>&1; then
  echo "OpenObserve root password without all required character classes was accepted." >&2
  exit 1
fi
if OPENOBSERVE_S3_ACCESS_KEY=invalid bash "$ROOT/.github/scripts/prepare-release-secrets.sh" \
  > "$temporary/missing" 2>&1; then
  echo "Invalid OpenObserve S3 access key was accepted." >&2
  exit 1
fi
if SMTP_HOST=smtp.gmail.com \
  SMTP_PORT=465 \
  SMTP_SECURE=true \
  SMTP_TLS_REJECT_UNAUTHORIZED=true \
  SMTP_USER=sender@gmail.com \
  SMTP_PASSWORD= \
  SMTP_FROM="Ocazbike <sender@gmail.com>" \
  bash "$ROOT/.github/scripts/prepare-release-secrets.sh" > "$temporary/missing" 2>&1; then
  echo "Gmail configuration accepted a missing app password." >&2
  exit 1
fi
SMTP_HOST=smtp.gmail.com \
SMTP_PORT=465 \
SMTP_SECURE=true \
SMTP_TLS_REJECT_UNAUTHORIZED=true \
SMTP_USER=sender@gmail.com \
SMTP_PASSWORD=abcd-efgh-ijkl-mnop \
SMTP_FROM="Ocazbike <sender@gmail.com>" \
  bash "$ROOT/.github/scripts/prepare-release-secrets.sh" >> "$temporary/output"
while IFS= read -r assignment; do export "$assignment"; done < "$GITHUB_ENV"
bash "$temporary/infra/scripts/init-release-secrets.sh" >> "$temporary/output"
[[ $(cat "$temporary/da/secrets/smtp_password") == abcd-efgh-ijkl-mnop ]]
mailpit_password=$(cat "$temporary/da/secrets/mailpit_smtp_password")
[[ $mailpit_password != abcd-efgh-ijkl-mnop ]]
[[ $(cat "$temporary/da/secrets/mailpit_smtp_auth") == "ocazbike:$mailpit_password" ]]
grep -Fq "SMTP_HOST='smtp.gmail.com'" "$temporary/da/.env"
grep -Fq "SMTP_FROM='Ocazbike <sender@gmail.com>'" "$temporary/da/.env"
grep -Fq "OBSERVABILITY_ENVIRONMENT='release'" "$temporary/da/.env"
grep -Fq "OPENOBSERVE_RETENTION_DAYS='7'" "$temporary/da/.env"
if grep -Eq 'SMTP_PASSWORD|abcd-efgh-ijkl-mnop' "$temporary/da/.env"; then
  echo "SMTP password remained in the Compose environment file." >&2
  exit 1
fi

if grep -Eq 'JWT_SECRET|ENCRYPTION_KEY|GARAGE_|OPENOBSERVE_ROOT_|OPENOBSERVE_S3_|BOOTSTRAP_ADMIN_PASSWORD|DISCORD_WEBHOOK_URL|STORE_INFORMATION' "$temporary/da/.env"; then
  echo "Secret remained in the Compose environment file." >&2
  exit 1
fi
original=$(sha256sum "$temporary/da/.env" "$temporary/da/secrets/encryption_key")
ENCRYPTION_KEY_B64=$(printf '%064d' 0 | base64 -w 0)
export ENCRYPTION_KEY_B64
if bash "$temporary/infra/scripts/init-release-secrets.sh" >> "$temporary/output" 2>&1; then
  echo "Protected-key rotation was not rejected." >&2
  exit 1
fi
[[ $(sha256sum "$temporary/da/.env" "$temporary/da/secrets/encryption_key") == "$original" ]]
if grep -Eq 'Test-password-long1!|fake-token|abcd-efgh-ijkl-mnop' "$temporary/output"; then
  echo "A secret appeared in script output." >&2
  exit 1
fi
echo "Release secret tests passed: migration, permissions, reruns, rotation refusal, no plaintext logs."
