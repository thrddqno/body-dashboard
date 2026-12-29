#!/usr/bin/env bash
# Prepares phone sync and shows the pairing code. Run it yourself: the code contains your sync token.
# Usage: deploy/pair-phone.sh [server-address]     show the code, creating the token and certificate once
#        deploy/pair-phone.sh --new [address]      replace both, which unpairs the phone
set -euo pipefail
umask 077

data="${BODY_DASHBOARD_DATA:-$HOME/.local/share/body-dashboard}"
env_file="$data/backend.env"
sync="$data/sync"

renew=0
if [[ ${1:-} == --new ]]; then renew=1; shift; fi
# The address this PC uses on the home network. Nothing is sent; this only asks the routing table.
address=${1:-$(ip -4 route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p')}
if [[ ! $address =~ ^[A-Za-z0-9.-]+$ ]]; then
  echo "Could not find this PC's address. Pass it: deploy/pair-phone.sh 192.0.2.10" >&2
  exit 1
fi

mkdir -p "$sync"
touch "$env_file"
chmod 600 "$env_file"

changed=0
token=$(sed -n 's/^SYNC_TOKEN=//p' "$env_file" | tail -1)
if [[ -z $token || $renew == 1 ]]; then
  token=$(openssl rand -hex 32)
  next=$(mktemp "$data/.backend.env.XXXXXX")
  grep -v '^SYNC_TOKEN=' "$env_file" >"$next" || true
  # A last line without a newline would otherwise swallow the token.
  [[ ! -s $next || -z $(tail -c1 "$next") ]] || echo >>"$next"
  echo "SYNC_TOKEN=$token" >>"$next"
  mv "$next" "$env_file"
  changed=1
fi

if [[ ! -s $sync/sync.crt || ! -s $sync/sync.key || $renew == 1 ]]; then
  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 3650 \
    -subj "/CN=body-dashboard-sync" -keyout "$sync/sync.key" -out "$sync/sync.crt" 2>/dev/null
  changed=1
fi

fingerprint=$(openssl x509 -in "$sync/sync.crt" -outform der | openssl dgst -sha256 -r | cut -d' ' -f1)
code=$(printf '{"url":"https://%s:4175","token":"%s","certificate":"%s"}' "$address" "$token" "$fingerprint" |
  base64 -w0 | tr '+/' '-_' | tr -d '=')

if command -v qrencode >/dev/null; then qrencode -t ansiutf8 "$code"; fi
echo "Pairing code for $address. Keep it private, and clear the terminal when done:"
echo
echo "$code"
if ((changed)); then
  echo
  echo "New token or certificate. Restart the backend and the gateway so they use it."
fi
