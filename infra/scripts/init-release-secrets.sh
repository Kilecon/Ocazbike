#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

: "${VPS_DIR:?Missing VPS_DIR}"
: "${RELEASE_DIR:?Missing RELEASE_DIR}"
SHARED_APP_DIR="$VPS_DIR/da"
COMPOSE_FILE="$RELEASE_DIR/infra/compose.release.yaml"

: "${RELEASE_ENV_B64:?Missing encoded release environment}"
for name in JWT_SECRET BOOTSTRAP_ADMIN_PASSWORD ENCRYPTION_KEY GARAGE_RPC_SECRET \
  GARAGE_DEFAULT_ACCESS_KEY GARAGE_DEFAULT_SECRET_KEY OPENOBSERVE_ROOT_EMAIL OPENOBSERVE_ROOT_PASSWORD \
  OPENOBSERVE_S3_ACCESS_KEY OPENOBSERVE_S3_SECRET_KEY; do
  encoded="${name}_B64"
  if ! value=$(printenv "$encoded") || [[ -z "$value" ]]; then
    echo "Missing encoded release secret: $name" >&2
    exit 1
  fi
done

if [[ -L "$SHARED_APP_DIR/.env" || -L "$SHARED_APP_DIR/secrets" ]]; then
  echo "Refusing symlinked secret paths." >&2
  exit 1
fi
mkdir -p "$SHARED_APP_DIR/secrets"
chmod 700 "$SHARED_APP_DIR/secrets"
temporary=$(mktemp -d "$SHARED_APP_DIR/secrets/.release.XXXXXX")
files=(.env jwt_secret bootstrap_admin_password encryption_key garage_rpc_secret garage_access_key \
  garage_secret_key garage_credentials openobserve_root_email openobserve_root_password openobserve_s3_access_key \
  openobserve_s3_secret_key discord_webhook_url store_information_initial_data smtp_password \
  mailpit_smtp_password mailpit_smtp_auth)
cleanup() {
  for file in "${files[@]}"; do rm -f "$temporary/$file"; done
  rmdir "$temporary"
}
trap cleanup EXIT

printf '%s' "$RELEASE_ENV_B64" | base64 --decode > "$temporary/.env"
decode() {
  local variable=$1 file=$2 value
  if ! value=$(printenv "$variable"); then value=""; fi
  printf '%s' "$value" | base64 --decode > "$temporary/$file"
}
decode JWT_SECRET_B64 jwt_secret
decode BOOTSTRAP_ADMIN_PASSWORD_B64 bootstrap_admin_password
decode ENCRYPTION_KEY_B64 encryption_key
decode GARAGE_RPC_SECRET_B64 garage_rpc_secret
decode GARAGE_DEFAULT_ACCESS_KEY_B64 garage_access_key
decode GARAGE_DEFAULT_SECRET_KEY_B64 garage_secret_key
decode OPENOBSERVE_ROOT_EMAIL_B64 openobserve_root_email
decode OPENOBSERVE_ROOT_PASSWORD_B64 openobserve_root_password
decode OPENOBSERVE_S3_ACCESS_KEY_B64 openobserve_s3_access_key
decode OPENOBSERVE_S3_SECRET_KEY_B64 openobserve_s3_secret_key
decode DISCORD_WEBHOOK_URL_B64 discord_webhook_url
decode STORE_INFORMATION_INITIAL_DATA_B64 store_information_initial_data
decode SMTP_PASSWORD_B64 smtp_password
for file in .env jwt_secret bootstrap_admin_password encryption_key garage_rpc_secret \
  garage_access_key garage_secret_key openobserve_root_email openobserve_root_password \
  openobserve_s3_access_key openobserve_s3_secret_key; do
  [[ -s "$temporary/$file" ]] || { echo "Empty release secret file: $file" >&2; exit 1; }
done

for file in "${files[@]}"; do
  [[ "$file" == .env ]] && continue
  if [[ -L "$SHARED_APP_DIR/secrets/$file" ]]; then
    echo "Refusing symlinked secret: $file" >&2
    exit 1
  fi
done

for file in encryption_key garage_rpc_secret garage_access_key garage_secret_key \
  openobserve_root_email openobserve_root_password openobserve_s3_access_key openobserve_s3_secret_key; do
  if [[ -f "$SHARED_APP_DIR/secrets/$file" ]] &&
    ! cmp -s "$SHARED_APP_DIR/secrets/$file" "$temporary/$file"; then
    echo "$file differs from the VPS; a separate rotation is required." >&2
    exit 1
  fi
done

# Preserve the existing keys when migrating from the old Compose env file.
if [[ -f "$SHARED_APP_DIR/.env" ]]; then
  for pair in ENCRYPTION_KEY:encryption_key GARAGE_RPC_SECRET:garage_rpc_secret \
    GARAGE_DEFAULT_ACCESS_KEY:garage_access_key GARAGE_DEFAULT_SECRET_KEY:garage_secret_key; do
    name=${pair%%:*}
    file=${pair#*:}
    if grep -Eq "^[[:space:]]*(export[[:space:]]+)?${name}[[:space:]]*=" "$SHARED_APP_DIR/.env"; then
      previous=$(env -u "$name" docker compose --env-file "$SHARED_APP_DIR/.env" \
        -f "$COMPOSE_FILE" --project-directory "$RELEASE_DIR/infra" config --environment |
        sed -n "s/^${name}=//p")
      if [[ -z "$previous" || "$previous" != "$(cat "$temporary/$file")" ]]; then
        echo "$name differs from the VPS; a separate rotation is required." >&2
        exit 1
      fi
    fi
  done
fi

# Keep Mailpit's internal credential separate from the external SMTP secret.
if [[ -s "$SHARED_APP_DIR/secrets/mailpit_smtp_password" ]]; then
  cp "$SHARED_APP_DIR/secrets/mailpit_smtp_password" "$temporary/mailpit_smtp_password"
elif [[ -s "$SHARED_APP_DIR/secrets/smtp_password" ]]; then
  cp "$SHARED_APP_DIR/secrets/smtp_password" "$temporary/mailpit_smtp_password"
else
  head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n' > "$temporary/mailpit_smtp_password"
fi
smtp_host=$(docker compose --env-file "$temporary/.env" -f "$COMPOSE_FILE" \
  --project-directory "$RELEASE_DIR/infra" config --environment |
  sed -n 's/^SMTP_HOST=//p')
if [[ "$smtp_host" == "mailpit" ]]; then
  if [[ -s "$temporary/smtp_password" ]]; then
    cp "$temporary/smtp_password" "$temporary/mailpit_smtp_password"
  else
    cp "$temporary/mailpit_smtp_password" "$temporary/smtp_password"
  fi
fi
printf 'ocazbike:%s\n' "$(cat "$temporary/mailpit_smtp_password")" > "$temporary/mailpit_smtp_auth"

printf '[default]\naws_access_key_id = %s\naws_secret_access_key = %s\n' \
  "$(cat "$temporary/garage_access_key")" "$(cat "$temporary/garage_secret_key")" > "$temporary/garage_credentials"
docker compose --env-file "$temporary/.env" -f "$COMPOSE_FILE" \
  --project-directory "$RELEASE_DIR/infra" config --quiet
chmod 600 "$temporary/.env"
chmod 644 "$temporary/garage_rpc_secret"
chmod 644 "$temporary/garage_access_key"
chmod 644 "$temporary/garage_secret_key"
chmod 644 "$temporary/garage_credentials"
chmod 644 "$temporary/encryption_key"
chmod 644 "$temporary/bootstrap_admin_password"
chmod 644 "$temporary/openobserve_root_email"
chmod 644 "$temporary/openobserve_root_password"
chmod 644 "$temporary/openobserve_s3_access_key"
chmod 644 "$temporary/openobserve_s3_secret_key"
chmod 644 "$temporary/discord_webhook_url"
chmod 644 "$temporary/store_information_initial_data"
chmod 644 "$temporary/jwt_secret"
chmod 644 "$temporary/smtp_password"
chmod 644 "$temporary/mailpit_smtp_password"
chmod 644 "$temporary/mailpit_smtp_auth"
for file in "${files[@]}"; do
  if [[ "$file" == .env ]]; then mv "$temporary/$file" "$SHARED_APP_DIR/.env"
  else mv "$temporary/$file" "$SHARED_APP_DIR/secrets/$file"
  fi
done
echo "Release secrets installed without displaying their values."
