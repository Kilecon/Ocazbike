#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077
export DISCORD_WEBHOOK_URL=${DISCORD_WEBHOOK_URL:-}
export BOOTSTRAP_ADMIN_PASSWORD=${BOOTSTRAP_ADMIN_PASSWORD:-}
export BOOTSTRAP_ADMIN_EMAIL=${BOOTSTRAP_ADMIN_EMAIL:-admin@example.com}
export STORE_INFORMATION_INITIAL_DATA=${STORE_INFORMATION_INITIAL_DATA:-}
export SPA_APP_ID=${SPA_APP_ID:-my-spa}
export MAILPIT_UI_PORT=${MAILPIT_UI_PORT:-8025}
export COOKIE_SECURE=${COOKIE_SECURE:-true}
export OBSERVABILITY_ENVIRONMENT=release
export OPENOBSERVE_RETENTION_DAYS=${OPENOBSERVE_RETENTION_DAYS:-7}
export SMTP_HOST=${SMTP_HOST:-mailpit}
export SMTP_PORT=${SMTP_PORT:-1025}
export SMTP_SECURE=${SMTP_SECURE:-true}
export SMTP_TLS_REJECT_UNAUTHORIZED=${SMTP_TLS_REJECT_UNAUTHORIZED:-false}
export SMTP_USER=${SMTP_USER:-ocazbike}
export SMTP_PASSWORD=${SMTP_PASSWORD:-}
export SMTP_FROM=${SMTP_FROM:-Ocazbike <noreply@ocazbike.local>}

for name in JWT_SECRET BOOTSTRAP_ADMIN_PASSWORD ENCRYPTION_KEY GARAGE_RPC_SECRET GARAGE_DEFAULT_ACCESS_KEY \
  GARAGE_DEFAULT_SECRET_KEY OPENOBSERVE_ROOT_EMAIL OPENOBSERVE_ROOT_PASSWORD OPENOBSERVE_S3_ACCESS_KEY \
  OPENOBSERVE_S3_SECRET_KEY SPA_API_URL CORS_ORIGIN; do
  if ! value=$(printenv "$name") || [[ -z "$value" ]]; then
    echo "::error::Missing release setting: $name" >&2
    exit 1
  fi
done
if [[ ${#JWT_SECRET} -lt 32 || ${#OPENOBSERVE_ROOT_PASSWORD} -lt 16 ||
  ${#OPENOBSERVE_ROOT_PASSWORD} -gt 128 || ${#BOOTSTRAP_ADMIN_PASSWORD} -lt 12 ||
  ! $OPENOBSERVE_ROOT_PASSWORD =~ [[:lower:]] ||
  ! $OPENOBSERVE_ROOT_PASSWORD =~ [[:upper:]] ||
  ! $OPENOBSERVE_ROOT_PASSWORD =~ [[:digit:]] ||
  ! $OPENOBSERVE_ROOT_PASSWORD =~ [^[:alnum:]] ]]; then
  echo "::error::JWT_SECRET requires 32 characters, OPENOBSERVE_ROOT_PASSWORD 16-128 characters with lowercase, uppercase, digit, and special characters, and BOOTSTRAP_ADMIN_PASSWORD 12." >&2
  exit 1
fi
if [[ ! $OPENOBSERVE_S3_ACCESS_KEY =~ ^GK[[:xdigit:]]{24}$ ]]; then
  echo "::error::OPENOBSERVE_S3_ACCESS_KEY must be GK followed by 24 hexadecimal characters." >&2
  exit 1
fi
if [[ ! $OPENOBSERVE_S3_SECRET_KEY =~ ^[[:xdigit:]]{64}$ ]]; then
  echo "::error::OPENOBSERVE_S3_SECRET_KEY must contain 64 hexadecimal characters." >&2
  exit 1
fi
if [[ "$SMTP_HOST" == "smtp.gmail.com" && -z "$SMTP_PASSWORD" ]]; then
  echo "::error::Set the SMTP_PASSWORD secret to a Google app password for smtp.gmail.com." >&2
  exit 1
fi
if [[ "$SMTP_HOST" == "smtp.gmail.com" ]]; then
  if [[ "$SMTP_USER" != *@* || "$SMTP_FROM" == "Ocazbike <noreply@ocazbike.local>" ||
    "$SMTP_TLS_REJECT_UNAUTHORIZED" != "true" ]]; then
    echo "::error::Gmail requires SMTP_USER, SMTP_FROM, and verified TLS settings." >&2
    exit 1
  fi
  case "$SMTP_PORT:$SMTP_SECURE" in
    465:true|587:false) ;;
    *)
      echo "::error::Gmail must use port 465 with SMTP_SECURE=true or port 587 with SMTP_SECURE=false." >&2
      exit 1
      ;;
  esac
fi
if [[ "$SMTP_HOST" != "mailpit" && ( -n "$SMTP_USER" && -z "$SMTP_PASSWORD" || -z "$SMTP_USER" && -n "$SMTP_PASSWORD" ) ]]; then
  echo "::error::SMTP_USER and SMTP_PASSWORD must be set together for external SMTP." >&2
  exit 1
fi
for name in ENCRYPTION_KEY GARAGE_RPC_SECRET; do
  value=$(printenv "$name")
  if [[ ! $value =~ ^[[:xdigit:]]{64}$ ]]; then
    echo "::error::$name must contain 64 hexadecimal characters." >&2
    exit 1
  fi
done
for name in JWT_SECRET BOOTSTRAP_ADMIN_PASSWORD ENCRYPTION_KEY GARAGE_RPC_SECRET \
  GARAGE_DEFAULT_ACCESS_KEY GARAGE_DEFAULT_SECRET_KEY OPENOBSERVE_ROOT_EMAIL OPENOBSERVE_ROOT_PASSWORD \
  OPENOBSERVE_S3_ACCESS_KEY OPENOBSERVE_S3_SECRET_KEY \
  DISCORD_WEBHOOK_URL STORE_INFORMATION_INITIAL_DATA SPA_API_URL CORS_ORIGIN SPA_APP_ID MAILPIT_UI_PORT COOKIE_SECURE \
  BOOTSTRAP_ADMIN_EMAIL OPENOBSERVE_RETENTION_DAYS SMTP_HOST SMTP_PORT SMTP_SECURE SMTP_TLS_REJECT_UNAUTHORIZED \
  SMTP_USER SMTP_PASSWORD SMTP_FROM; do
  value=$(printenv "$name")
  if [[ "$value" == *$'\n'* || "$value" == *$'\r'* ]]; then
    echo "::error::$name must be a single line." >&2
    exit 1
  fi
done

temporary=$(mktemp)
trap 'rm -f "$temporary"' EXIT
for name in SPA_API_URL CORS_ORIGIN SPA_APP_ID MAILPIT_UI_PORT COOKIE_SECURE BOOTSTRAP_ADMIN_EMAIL \
  OBSERVABILITY_ENVIRONMENT OPENOBSERVE_RETENTION_DAYS \
  SMTP_HOST SMTP_PORT SMTP_SECURE SMTP_TLS_REJECT_UNAUTHORIZED SMTP_USER SMTP_FROM; do
  value=$(printenv "$name")
  value=${value//\'/\\\'}
  printf "%s='%s'\n" "$name" "$value" >> "$temporary"
done
export_masked() {
  local name=$1 value=$2
  if [[ -n "$value" ]]; then printf '::add-mask::%s\n' "$value"; fi
  printf '%s=%s\n' "$name" "$value" >> "$GITHUB_ENV"
}
export_masked RELEASE_ENV_B64 "$(base64 -w 0 "$temporary")"
for name in JWT_SECRET BOOTSTRAP_ADMIN_PASSWORD ENCRYPTION_KEY GARAGE_RPC_SECRET \
  GARAGE_DEFAULT_ACCESS_KEY GARAGE_DEFAULT_SECRET_KEY OPENOBSERVE_ROOT_EMAIL OPENOBSERVE_ROOT_PASSWORD \
  OPENOBSERVE_S3_ACCESS_KEY OPENOBSERVE_S3_SECRET_KEY \
  DISCORD_WEBHOOK_URL STORE_INFORMATION_INITIAL_DATA SMTP_PASSWORD; do
  value=$(printenv "$name")
  export_masked "${name}_B64" "$(printf '%s' "$value" | base64 -w 0)"
done
