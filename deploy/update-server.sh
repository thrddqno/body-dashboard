#!/usr/bin/env bash
# Updates this PC's Body Dashboard: backend service, website and phone sync gateway.
# Backs up the database and tries the new version on a copy first. Nothing running changes until that passes,
# and the previous version comes back if the update itself fails. Migrations are not undone.
# Usage: deploy/update-server.sh
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."

data="$HOME/.local/share/body-dashboard"
env_file="$data/backend.env"
service=body-dashboard-backend.service
database=body-dashboard-postgres
image=body-dashboard-frontend
live=http://127.0.0.1:8080
trial=body-dashboard-trial
trial_url=http://127.0.0.1:18080
new_jar=backend/target/backend-0.0.1-SNAPSHOT.jar
compose=(docker compose -f docker-compose.yml -f docker-compose.host.yml)
tmp=$(mktemp -d)
built=0
swapped=0

say() { printf '\n== %s\n' "$*"; }
die() { echo "STOPPED: $*" >&2; exit 1; }

wait_for() {
  for _ in {1..90}; do
    if curl -sf -o /dev/null "$1/api/dashboard"; then return 0; fi
    sleep 1
  done
  return 1
}

finish() {
  code=$?
  trap - EXIT
  set +e
  systemctl --user stop "$trial" 2>/dev/null
  docker rm -f "$trial" >/dev/null 2>&1
  rm -rf "$tmp"
  if ((code && built)); then docker tag "$image:prev" "$image:latest"; fi
  if ((code && swapped)); then
    echo "The update failed. Putting the previous version back." >&2
    cp "$data/backend.jar.prev" "$data/backend.jar"
    systemctl --user restart "$service"
    "${compose[@]}" stop sync-gateway
    "${compose[@]}" up -d --no-deps --no-build --force-recreate frontend
    if wait_for "$live"; then echo "The previous version is running again." >&2
    else echo "The previous version did not start. See: journalctl --user -u $service -n 80" >&2; fi
  elif ((code)); then
    echo "Your running server was not changed." >&2
  fi
  exit "$code"
}
trap finish EXIT

start_trial() {
  systemd-run --user --quiet --collect --unit="$trial" -p "EnvironmentFile=$env_file" \
    -p "EnvironmentFile=$tmp/goals.env" -p "EnvironmentFile=$tmp/trial.env" /usr/bin/java -jar "$1"
  wait_for "$trial_url" || {
    journalctl --user -u "$trial" -n 25 --no-pager -o cat >&2
    die "$2"
  }
}

dump() { docker exec "$1" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"'; }

say "1/5 Checking"
grep -q '^SYNC_TOKEN=.' "$env_file" && [[ -s $data/sync/sync.crt && -s $data/sync/sync.key ]] ||
  die "Run deploy/pair-phone.sh first."
[[ -d frontend/public/exercises/repdb ]] || die "Run scripts/fetch-exercises.py first."
curl -sf -o "$tmp/dashboard.json" "$live/api/dashboard" || die "The running server does not answer."
if curl -s -o /dev/null "$trial_url"; then die "Port 18080 is in use."; fi
: >"$tmp/goals.env"
if ! grep -q '^GOAL_BASELINE_DATE=.' "$env_file"; then
  # Older versions had the goals built in. Carry them over without showing them.
  python3 - "$tmp/dashboard.json" >"$tmp/goals.env" <<'PY' || die "Add the GOAL_ values from .env.example to $env_file."
import json, sys
goal = json.load(open(sys.argv[1]))["body"]["goal"]
names = {"BASELINE_DATE": "baselineDate", "BASELINE_WEIGHT_KG": "baselineWeightKg", "STAGE1_TARGET_KG": "stage1TargetKg",
         "STAGE2_MIN_KG": "stage2MinKg", "STAGE2_MAX_KG": "stage2MaxKg", "CALORIE_TARGET_KCAL": "calorieTargetKcal",
         "MAINTENANCE_MIN_KCAL": "estimatedMaintenanceMinKcal", "MAINTENANCE_MAX_KCAL": "estimatedMaintenanceMaxKcal",
         "MIN_WEIGHT_LOSS_KG_PER_WEEK": "minWeightLossKgPerWeek", "MAX_WEIGHT_LOSS_KG_PER_WEEK": "maxWeightLossKgPerWeek"}
for name, field in names.items():
    if goal[field] is None:
        sys.exit(1)
    print(f"GOAL_{name}={goal[field]}")
PY
fi

say "2/5 Building the new version"
for jdk in "$HOME"/.sdkman/candidates/java/21*; do if [[ -d $jdk ]]; then export JAVA_HOME=$jdk; fi; done
./backend/mvnw -q -f backend/pom.xml package -DskipTests >"$tmp/jar.log" 2>&1 & jar_build=$!
docker tag "$(docker inspect -f '{{.Image}}' "$image")" "$image:prev"
built=1
"${compose[@]}" build --quiet frontend || { wait "$jar_build" || true; die "The website did not build."; }
wait "$jar_build" || { tail -30 "$tmp/jar.log" >&2; die "The backend did not build."; }

say "3/5 Backing up and testing on a copy"
mkdir -p "$data/backups"
backup="$data/backups/before-update-$(date +%Y%m%d-%H%M%S).sql"
dump "$database" >"$backup"
docker run -d --name "$trial" -p 127.0.0.1::5432 -e POSTGRES_USER=body_dashboard -e POSTGRES_DB=body_dashboard \
  -e POSTGRES_PASSWORD=trial postgres:16-alpine >/dev/null
for _ in {1..60}; do
  if docker exec "$trial" pg_isready -q -h 127.0.0.1 -U body_dashboard; then break; fi
  sleep 1
done
docker exec -i "$trial" psql -q -v ON_ERROR_STOP=1 -U body_dashboard -d body_dashboard <"$backup" >/dev/null
# Two parts change by themselves: a random \restrict key, and how PostgreSQL words the same CHECK rules.
comparable() { grep -vE '^\\(un)?restrict|^ +CONSTRAINT .* CHECK '; }
cmp -s <(comparable <"$backup") <(dump "$trial" | comparable) ||
  die "The restored backup is not the same as the original."
echo "Backup restores exactly: $backup"

cat >"$tmp/trial.env" <<EOF
DB_URL=jdbc:postgresql://$(docker port "$trial" 5432/tcp | head -1)/body_dashboard
DB_USERNAME=body_dashboard
DB_PASSWORD=trial
SERVER_ADDRESS=127.0.0.1
SERVER_PORT=18080
MCP_ENABLED=false
AI_INTERPRETATION_PROVIDER=none
AI_CONNECTOR_SETTINGS_FILE=$tmp/connectors.json
EOF
start_trial "$PWD/$new_jar" "The new version does not start on the copy."
python3 - "$live" "$trial_url" <<'PY' || die "The new version does not show the same records."
import json, sys, urllib.request
def get(base, path): return json.load(urllib.request.urlopen(base + path, timeout=30))
def kept(old, new):
    if isinstance(old, dict): return all(k in new and kept(v, new[k]) for k, v in old.items())
    if isinstance(old, list): return len(old) == len(new) and all(map(kept, old, new))
    return old == new
for path in ("/api/workouts", "/api/body-metrics"):
    old, new = (get(base, path) for base in sys.argv[1:])
    if not kept(old, new): sys.exit(f"{path} differs")
    print(f"{path}: {len(old)} records, all the same")
PY
systemctl --user stop "$trial"
start_trial "$data/backend.jar" "The current version could not be put back after this update."
systemctl --user stop "$trial"
echo "The new version works on the copy, and the current one can be put back."

say "4/5 Updating"
cp "$data/backend.jar" "$data/backend.jar.prev"
if [[ -s $tmp/goals.env ]]; then
  [[ -z $(tail -c1 "$env_file") ]] || echo >>"$env_file"
  cat "$tmp/goals.env" >>"$env_file"
fi
swapped=1
cp "$new_jar" "$data/backend.jar.new"
mv "$data/backend.jar.new" "$data/backend.jar"
systemctl --user restart "$service"
wait_for "$live" || die "The new version did not start."
"${compose[@]}" up -d --no-deps --no-build --force-recreate frontend sync-gateway

say "5/5 Checking what is reachable"
status() { curl -sk -o /dev/null -w '%{http_code}' --retry 10 --retry-connrefused --retry-delay 1 "$@" || true; }
[[ $(status http://127.0.0.1:5173/api/dashboard) == 200 ]] || die "The website does not answer."
[[ $(status -X POST -H 'Authorization: Bearer wrong' -H 'Content-Type: application/json' -d '{}' https://127.0.0.1:4175/api/sync) == 401 ]] ||
  die "Phone sync did not refuse a wrong token."
[[ $(status https://127.0.0.1:4175/api/workouts) == 404 ]] || die "The phone gateway serves more than sync."
address=$(ip -4 route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p')
for port in 5173 8080 5433; do
  if (exec 3<>"/dev/tcp/$address/$port") 2>/dev/null; then die "Port $port is open to the network."; fi
done
echo "Only phone sync on port 4175 is open to the network."

say "Done. Now open the firewall if you have not, then run deploy/pair-phone.sh"
