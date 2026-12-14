#!/bin/sh
set -eu
if [ -f /run/secrets/garage_access_key ]; then
  GARAGE_DEFAULT_ACCESS_KEY=$(cat /run/secrets/garage_access_key)
  GARAGE_DEFAULT_SECRET_KEY=$(cat /run/secrets/garage_secret_key)
fi
test -n "$GARAGE_DEFAULT_ACCESS_KEY"
test -n "$GARAGE_DEFAULT_SECRET_KEY"
export GARAGE_DEFAULT_ACCESS_KEY GARAGE_DEFAULT_SECRET_KEY
"$@" &
server=$!
trap 'kill -TERM "$server"; wait "$server"' TERM INT
attempt=0
until /garage health >/dev/null 2>&1; do
  if ! kill -0 "$server" 2>/dev/null || [ "$attempt" -ge 60 ]; then
    echo "Garage did not become ready for OpenObserve bucket initialization." >&2
    kill -TERM "$server" 2>/dev/null || true
    wait "$server" || true
    exit 1
  fi
  attempt=$((attempt + 1))
  sleep 1
done
provision() {
  access_key=$(cat /run/secrets/openobserve_s3_access_key) || return 1
  secret_key=$(cat /run/secrets/openobserve_s3_secret_key) || return 1
  test -n "$access_key" && test -n "$secret_key" || return 1
  keys=$(/garage key list) || return 1
  if printf '%s\n' "$keys" | grep -Fq "$access_key"; then
    test "$(/garage key info --secret-key "$access_key")" = "$secret_key" || {
      echo "OpenObserve S3 key differs from Garage; explicit rotation is required." >&2
      return 1
    }
  else
    /garage key import --yes -n openobserve "$access_key" "$secret_key" >/dev/null || return 1
  fi
  buckets=$(/garage bucket list) || return 1
  if ! printf '%s\n' "$buckets" | grep -Eq '(^|[[:space:],])openobserve([[:space:],]|$)'; then
    /garage bucket create openobserve >/dev/null || return 1
  fi
  /garage bucket allow --read --write --key "$access_key" openobserve >/dev/null
}
if ! provision; then
  echo "OpenObserve bucket provisioning failed." >&2
  kill -TERM "$server"
  wait "$server" || true
  exit 1
fi
wait "$server"
