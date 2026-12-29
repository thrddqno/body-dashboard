# Host backend deployment

Use this mode for Claude Code and Codex connectors. The host Java service runs as your desktop user and uses the CLIs' native sign-ins. PostgreSQL stays in its existing Docker volume. No CLI credential files are copied or mounted.

## Build and start

From the repository root:

```bash
./backend/mvnw -f backend/pom.xml package
mkdir -p ~/.local/share/body-dashboard ~/.config/systemd/user
chmod 700 ~/.local/share/body-dashboard
cp backend/target/backend-0.0.1-SNAPSHOT.jar ~/.local/share/body-dashboard/backend.jar
cp deploy/body-dashboard-backend.service ~/.config/systemd/user/
docker compose up -d postgres
docker compose stop backend
systemctl --user daemon-reload
systemctl --user enable --now body-dashboard-backend.service
docker compose -f docker-compose.yml -f docker-compose.host.yml up -d --build --no-deps frontend
```

The frontend remains at `http://localhost:5173`. Its host-network override listens only on `127.0.0.1:5173` and proxies API/MCP requests to `127.0.0.1:8080`. The service uses the existing local PostgreSQL settings on port `5433`.

The service template assumes `~/Projects/body-dashboard`. Adjust its working directory if installed elsewhere. Environment overrides belong in `~/.local/share/body-dashboard/backend.env` with permissions `0600`. The `GOAL_*` values listed in `.env.example` are required there; the backend will not start without them. Other useful settings are `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `AI_CONNECTOR_SETTINGS_FILE`, `CODEX_EXECUTABLE`, and `CLAUDE_EXECUTABLE`. Set executable values to trusted paths, never shell commands. The default service PATH includes Omarchy's active-account CLI wrappers.

Sign in as the same user in a terminal:

```bash
codex login
claude auth login
```

Open **Settings → AI connectors**. Check sign-in, choose a connector, test it, and save. Models may be left blank for CLI defaults. A test uses a synthetic prompt and consumes provider allowance, but does not send fitness records or save analysis. Tests and generation are never automatically retried.

## Configuration and credentials

Connector settings are stored in `~/.local/share/body-dashboard/ai-connectors.json`. The directory is `0700`, and the file is `0600`. It contains the selected connector, per-connector models/timeouts, API URL, and optional API key. Settings reads return only a key-configured flag. A blank key input retains the existing key; explicit removal clears it. The saved file replaces environment defaults after the first save, including after restart. Keep this file out of version control and backups you share.

Until first save, existing `AI_INTERPRETATION_*` environment variables supply defaults. API URLs require HTTPS without embedded credentials, query strings, or fragments. Native Claude and Codex credentials remain managed by their CLIs. A provider change applies to the next request; in-progress requests retain their original settings. There is no automatic provider fallback.

CLI connectors target Linux and require `setsid` and `kill` from the host system. Each request runs in a dedicated process group so orphaned children are terminated as well. CLI requests use an isolated temporary directory and structured output. Codex disables shell execution, web search, project instruction loading, and inherited MCP configuration. Claude disables tools, inherited MCP configuration, customizations, and saved sessions. The app bounds combined CLI output to 1 MiB and terminates subprocesses on timeout. CLI timeout defaults to 180 seconds, configurable from 30 to 300. API timeout is configurable from 1 to 300 seconds.

## Verify and troubleshoot

```bash
systemctl --user status body-dashboard-backend.service
journalctl --user -u body-dashboard-backend.service -n 80
curl --fail http://localhost:8080/api/settings/ai
curl --fail http://localhost:8080/api/settings/ai/status
```

Use **Settings → MCP** to verify tool discovery and copy assistant setup instructions. The old `/integrations/mcp` address redirects there. MCP remains separate from the analysis connector: connecting an assistant to MCP does not select it as the analysis provider.

## Roll back

```bash
systemctl --user disable --now body-dashboard-backend.service
docker compose up -d backend
docker compose up -d --no-deps --force-recreate frontend
```

Rollback uses the same database volume. The settings file remains private on the host for a later switch back. Do not run `docker compose down -v`.

## Docker runtime budgets

Compose sets a CPU and memory ceiling for each container; memory is not reserved in advance:

| Service | CPUs | RAM limit | RAM + swap limit | PID limit |
| --- | --- | --- | --- | --- |
| Frontend | 1 | 64 MiB | 128 MiB | 64 |
| PostgreSQL | 1 | 512 MiB | 1 GiB | 128 |
| Docker backend fallback | 2 | 1 GiB | 2 GiB | 256 |

The frontend enables Nginx's CPU-quota-aware worker tuning, producing one worker under this budget. The Docker backend defaults to a 64 MiB initial heap, 512 MiB maximum heap, and two active processors through `JAVA_TOOL_OPTIONS`; an explicit environment override takes precedence. These Docker JVM settings do not affect the host Java service used for CLI connectors. Existing Docker log rotation remains enabled.

Database resource ceilings can be applied with `docker update` without restarting PostgreSQL. Applying frontend worker or JVM environment changes requires recreating the affected container with `--no-build --no-deps`, using its existing image. This avoids incorporating unrelated source edits during a runtime-only change. No cache, image, container, or volume cleanup is required.

## Phone sync

The phone reaches one endpoint, `/api/sync`, through a separate Nginx container on port `4175`. It uses HTTPS with its own certificate, which the phone pins, and a shared token. The website, API, MCP and database stay on `127.0.0.1`. With no `SYNC_TOKEN`, the endpoint answers 404.

1. Create the token and certificate, and show the pairing code:

   ```bash
   ./deploy/pair-phone.sh
   ```

   The token goes to `backend.env`, and the certificate and key to `~/.local/share/body-dashboard/sync/`. Never commit or share them or the code.
2. Restart the backend so it reads the token:

   ```bash
   systemctl --user restart body-dashboard-backend.service
   ```
3. Start the gateway:

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.host.yml up -d --no-deps sync-gateway
   ```
4. The gateway uses host networking, so a firewall that blocks incoming traffic also blocks it. Allow port `4175` from your home network only.

Run the script again to show the same code. If the PC's address changed, scan the new code; the token and certificate stay the same. `--new` replaces both and unpairs a lost phone; restart the backend and recreate the gateway afterwards.
