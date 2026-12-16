---
name: host-backend
description: Run, rebuild, deploy, or restart the Body Dashboard backend as the host systemd user service that the Claude Code and Codex AI connectors need. Use when AI analysis reports "The CLI is not installed or could not start", when switching between Docker and host backend modes, when deploying backend or frontend changes, or before any `docker compose up` / `--build` that touches the backend or frontend.
---

# Host backend (CLI AI connectors)

The Claude Code and Codex connectors only work when the backend runs as the **host systemd user service** `body-dashboard-backend.service`. The CLIs and their sign-ins live on the host. The Docker backend container has neither, so it reports every CLI as `NOT_INSTALLED`. Use the Docker backend only as a fallback, for the `OPENAI_COMPATIBLE` or `NONE` providers.

Long-form reference: `deploy/README.md`. Unit template: `deploy/body-dashboard-backend.service`. Frontend override: `docker-compose.host.yml`.

How host mode is set up:
- **Service:** the backend runs as your desktop user. Its PATH includes `~/.local/state/omarchy/agent-accounts/bin`, where the `claude` and `codex` wrappers live.
- **Jar:** `~/.local/share/body-dashboard/backend.jar`, with the previous version kept as `backend.jar.prev`.
- **Environment overrides:** `~/.local/share/body-dashboard/backend.env`, mode `0600`. Never commit or print it.
- **Connector settings:** `~/.local/share/body-dashboard/ai-connectors.json`.
- **Containers:** PostgreSQL and the frontend stay in Docker. The frontend uses host networking and proxies to `127.0.0.1:8080`.

## 1. Detect the current mode

```bash
systemctl --user status body-dashboard-backend.service --no-pager | head -5
docker ps --filter name=body-dashboard --format '{{.Names}} {{.Status}}'
ss -ltnp | grep 8080
docker inspect body-dashboard-frontend --format '{{.HostConfig.NetworkMode}}'
```

| Mode | What you see |
| --- | --- |
| **Host mode (healthy)** | Service `active (running)`; no `body-dashboard-backend` container; frontend network mode `host`. |
| **Broken** | Service `activating (auto-restart)` and the journal shows `Port 8080 was already in use`. The Docker backend has taken the port. |

## 2. Switch to or restore host mode

```bash
docker compose stop backend          # frees 8080; unless-stopped keeps it stopped
systemctl --user restart body-dashboard-backend.service
docker compose -f docker-compose.yml -f docker-compose.host.yml up -d --no-deps --force-recreate frontend
```

Add `--build` to the frontend command only when frontend source changed. That build includes any uncommitted frontend edits in the working tree, so tell the user first.

## 3. Deploy backend code changes

```bash
cd backend && ./mvnw test && cd ..
./backend/mvnw -f backend/pom.xml package -DskipTests
cp ~/.local/share/body-dashboard/backend.jar ~/.local/share/body-dashboard/backend.jar.prev
cp backend/target/backend-0.0.1-SNAPSHOT.jar ~/.local/share/body-dashboard/backend.jar
systemctl --user restart body-dashboard-backend.service
```

Flyway migrations run on startup against the existing PostgreSQL volume. To roll back the jar, copy `backend.jar.prev` back and restart. That rollback does not undo applied migrations.

## 4. Deploy frontend changes

```bash
docker compose -f docker-compose.yml -f docker-compose.host.yml up -d --build --no-deps --force-recreate frontend
```

## 5. Verify

```bash
systemctl --user status body-dashboard-backend.service --no-pager | head -5
curl --fail -s http://localhost:8080/api/settings/ai/status    # selected CLI should be READY
curl --fail -s -o /dev/null -w '%{http_code}\n' http://localhost:5173/api/dashboard
journalctl --user -u body-dashboard-backend.service -n 80 --no-pager   # on failure
```

If a CLI reports `NOT_INSTALLED` while the host service is running, check `command -v claude codex` on the host. Also check that any `CLAUDE_EXECUTABLE` / `CODEX_EXECUTABLE` override in `backend.env` points to a trusted absolute path. Don't use shell commands there.

If a CLI reports that it isn't signed in, the user must run `claude auth login` or `codex login` themselves on the host, for example as `! claude auth login`.

## Do not

- In host mode, run plain `docker compose up`, `docker compose up --build`, or `docker compose up ... backend`. These start the Docker backend, which takes port 8080 and puts the host service into a crash loop.
- Recreate the frontend without `-f docker-compose.host.yml`. It would then proxy to the Docker network instead of the host backend.
- Run `docker compose down -v`. It deletes the PostgreSQL volume.
- Copy or mount CLI credential files into containers.
- Commit `backend.env`, `ai-connectors.json`, or API keys.

## Roll back to Docker mode

Only for the `OPENAI_COMPATIBLE` or `NONE` providers. Follow "Roll back" in `deploy/README.md`:

```bash
systemctl --user disable --now body-dashboard-backend.service
docker compose up -d backend
docker compose up -d --no-deps --force-recreate frontend
```

The Docker backend keeps its own connector settings in the `backend-data` volume (`/app/data/ai-connectors.json`). These are separate from the host settings file.
