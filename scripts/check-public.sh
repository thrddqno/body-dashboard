#!/usr/bin/env bash
# Scans every unpushed commit for things that must never reach the public repository.
# Usage: scripts/check-public.sh [range]   (default: everything on HEAD that origin does not have)
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
range=${1:-}
if [[ -n $range ]]; then revs=("$range"); else revs=(HEAD --not --remotes=origin); fi
failed=0

report() {
  echo "BLOCKED: $1"
  sed 's/^/  /' <<<"$2"
  failed=1
}

commits=$(git rev-list "${revs[@]}")
if [[ -z $commits ]]; then
  echo "Nothing to scan."
  exit 0
fi

# Each commit is checked, not only the final tree: a file added and later deleted is still published.
added=$(git log -m --diff-filter=d --name-only --format= "${revs[@]}" | sort -u)
blocked_files=$(grep -iE '\.(jks|keystore|p12|pfx|pem|key|crt|cer|der|db|sqlite3?|dump|bak|csv|xlsx?|apk|aab|zip|gz)$|(^|/)\.env($|\.)|(^|/)(backend\.env|ai-connectors\.json|local\.properties|google-services\.json)$' <<<"$added" |
  grep -vE '(^|/)\.env\.example$' || true)
[[ -z $blocked_files ]] || report "private or generated file types" "$blocked_files"

sql=$(grep -iE '\.sql$' <<<"$added" | grep -vE '^backend/src/main/resources/db/migration/' || true)
[[ -z $sql ]] || report "SQL outside the migrations folder" "$sql"

images=$(git log -m --diff-filter=d --name-only --format= "${revs[@]}" |
  grep -iE '\.(png|jpe?g|webp|gif|heic|pdf|mp4|webm)$' | sort -u |
  grep -vE '^frontend/android/app/src/main/res/|^frontend/public/exercises/' || true)
[[ -z $images ]] || report "images that could show real data" "$images"

private='(^|[^0-9.])(10\.[0-9]{1,3}|192\.168|172\.(1[6-9]|2[0-9]|3[01])|100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7]))\.[0-9]{1,3}\.[0-9]{1,3}([^0-9.]|$)|/home/[a-z][a-z0-9_-]+/|[a-z0-9-]+\.ts\.net'
# 10.0.2.2 is the Android emulator's fixed name for its host.
lines=$(git log -m -p --no-ext-diff --no-color --format='commit %h' "${revs[@]}" -- . ':!*package-lock.json' ':!scripts/check-public*' |
  awk '/^commit /{c=$2} /^\+\+\+ /{f=substr($0,7);next} /^\+/{print c" "f": "substr($0,2)}' |
  sed 's/10\.0\.2\.2//g' | grep -iE "$private" | cut -c1-160 || true)
[[ -z $lines ]] || report "private addresses or home folder paths" "$lines"

if ! docker run --rm --network none --user "$(id -u):$(id -g)" -v "$PWD:/repo:ro" \
  ghcr.io/gitleaks/gitleaks:v8.30.1 git --no-banner --redact --log-opts="${revs[*]}" /repo; then
  report "Gitleaks found a secret or could not run" "See its output above."
fi

if ((failed)); then
  echo "Do not push."
  exit 1
fi
echo "Clean: $(wc -l <<<"$commits") commits scanned."
