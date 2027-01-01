# Body Dashboard

Personal fitness tracking and analysis application.

## Frontend

The frontend is a React, TypeScript, Vite, and Tailwind CSS project in `frontend/`.

### Install dependencies

```bash
cd frontend
npm install
```

### Run the frontend

```bash
cd frontend
npm run dev
```

The Vite dev server proxies `/api` requests to `http://localhost:8080`. Use `VITE_API_BASE_URL` only when a different API base URL is required; do not place secrets in frontend environment variables.

### Build and lint

```bash
cd frontend
npm run build
npm run lint
```

## Android app

The app works offline and syncs with your home server over Wi-Fi. To install it and get updates, add this
repository's URL in [Obtainium](https://github.com/ImranR98/Obtainium).

### Release a version

Releases need a signing key, created once and used only for this app:

```bash
keytool -genkeypair -keystore ~/body-dashboard-release.jks -alias bodydashboard -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Body Dashboard"
```

Keep that file and its password somewhere safe, outside this repository. Android only installs updates signed with the
same key, and losing it means uninstalling the app along with its photos and any records not yet synced. Add both as
repository secrets:

```bash
base64 -w 0 ~/body-dashboard-release.jks | gh secret set ANDROID_KEYSTORE_BASE64
```

```bash
gh secret set ANDROID_KEYSTORE_PASSWORD
```

Pushing a tag such as `v0.1.0` then builds the APK and publishes it as a GitHub release.

### Build locally

Requires JDK 21 and the Android SDK:

```bash
cd frontend && npm run build:app && cd android && ./gradlew assembleDebug
```

## Backend

The backend is a Java 21 Spring Boot Maven project in `backend/`.

### Requirements

- Java 21
- Docker and Docker Compose for the local PostgreSQL database

### Start local PostgreSQL

```bash
docker compose up -d postgres
```

Default local development settings:

- Database: `body_dashboard`
- Username: `body_dashboard`
- Password: `body_dashboard`
- Host port: `5433`

The Spring Boot app can also be configured with environment variables:

```bash
DB_URL=jdbc:postgresql://localhost:5433/body_dashboard
DB_USERNAME=body_dashboard
DB_PASSWORD=body_dashboard
SERVER_PORT=8080
SERVER_ADDRESS=127.0.0.1
```

### Run tests

```bash
cd backend
./mvnw test
```

### Automatic workout status updates

The backend resolves past workout records on startup and every midnight in `Asia/Manila`:

- Past `PLANNED` training becomes `MISSED`.
- Past `PLANNED` or `MISSED` REST days become `COMPLETED`. REST matching ignores case and surrounding spaces.
- Today's and future records stay unchanged. Notes, exercises, and sets are preserved.

Startup catches up after downtime, including historical missed REST days. Backdated records are processed at the next run or restart. Failures roll back the entire update and are logged; the next scheduled run or restart retries it.

Automation is enabled by default. Disable it with `body-dashboard.workouts.auto-resolve.enabled=false` (environment variable `BODYDASHBOARD_WORKOUTS_AUTORESOLVE_ENABLED=false` for a directly launched backend, or pass it through the Docker Compose backend environment). The test profile disables automatic triggers. Logs report the cutoff date and separate training/rest update counts.

### Run the backend

```bash
cd backend
./mvnw spring-boot:run
```

### Run backend and PostgreSQL with Docker Compose

```bash
docker compose up --build
```

This starts PostgreSQL and the Spring Boot backend on `http://localhost:8080`.

Flyway is enabled and Hibernate is configured with `ddl-auto: validate`. Add schema changes under `backend/src/main/resources/db/migration/` as versioned migrations.

### AI connectors and assistants

Open **You → AI** to select Codex, Claude Code, an OpenAI-compatible API, or Disabled. **You → Assistants** contains assistant setup and server tool discovery. Old addresses lead to the new pages.

Claude and Codex generate analysis through installed CLIs using their existing terminal sign-ins. Use the [host backend deployment guide](deploy/README.md) to run the backend alongside those CLIs while retaining PostgreSQL in Docker. For API settings in Docker, configure `AI_CONNECTOR_SETTINGS_FILE` with a writable persistent mount owned by container user `10001`.

Connector changes apply to the next analysis without restarting. API keys entered there are saved in a private backend configuration file and never returned by settings reads. Connection tests use synthetic input and do not modify fitness records or analysis history. Fitness calculations remain backend-owned. Weekly reports request detailed explanations and prioritized actions across training, recovery, activity, weight, and logging. The API weekly output ceiling is 4,096 tokens; the report can be shorter when evidence is sparse.

### Environment configuration

AI interpretation is disabled by default. Deterministic dashboard calculations must be produced by backend application code first; the AI layer may only explain the structured facts it receives.

Default behavior:

```bash
AI_INTERPRETATION_PROVIDER=none
```

To enable an OpenAI-compatible provider, configure environment variables at runtime:

```bash
AI_INTERPRETATION_PROVIDER=openai-compatible
AI_INTERPRETATION_BASE_URL=https://api.openai.com/v1
AI_INTERPRETATION_MODEL=<model-name>
AI_INTERPRETATION_API_KEY=<secret>
AI_INTERPRETATION_TIMEOUT=30s
```

Never commit provider API keys or secrets. Remote AI provider URLs must use HTTPS.

## MCP Integration

Open **MCP** below AI analysis to check connectivity, inspect the discovered tools,
and copy the server URL or Codex configuration. The page is available at
`/integrations/mcp` and proxies the existing Streamable HTTP adapter at `/mcp`.


The backend can expose workout, daily-log and measurement read/write capabilities through the Model Context Protocol (MCP). MCP is an additional adapter over the same services used by REST; it does not access repositories directly and does not change existing REST endpoints.

The integration uses Spring AI 2.0.1 with synchronous Streamable HTTP over Spring MVC. It is disabled by default and listens at `http://127.0.0.1:8080/mcp` when enabled.

### Enable MCP

Start PostgreSQL, then run the backend with MCP enabled:

```bash
docker compose up -d postgres
cd backend
MCP_ENABLED=true ./mvnw spring-boot:run
```

For the full Docker Compose stack:

```bash
MCP_ENABLED=true docker compose up --build
```

Docker publishes the backend only on host loopback at `127.0.0.1:8080`. `SERVER_ADDRESS` defaults to `127.0.0.1` outside Docker.

### Available Tools

| Tool | Parameters | Result |
|---|---|---|
| `get_workouts` | `from`, `to` as `YYYY-MM-DD` | Workouts in an inclusive range of at most 366 days |
| `get_workout_by_date` | `date` as `YYYY-MM-DD` | All workouts for the date and a `found` flag |
| `get_weekly_workout_summary` | Monday `weekStart` as `YYYY-MM-DD` | Deterministic counts of scheduled workouts done, missed, made up and extra, adherence, volume, and personal records |
| `get_sleep_timing` | `from`, `to` | When each night was in a range of at most 366 days, the average, earliest and latest wake time, and how many nights have no times |
| `get_habit_flags` | `date` as `YYYY-MM-DD`, not after today | Repeated habits in the 7 days up to the date, with their dates, recorded values, targets and trend |
| `get_training_plan` | `date` as `YYYY-MM-DD` | Persisted recurring plan for the date |
| `get_latest_analysis` | None | Latest stored weekly AI analysis, without generating one |
| `get_daily_logs` / `get_body_metrics` | `from`, `to` | Records in an inclusive range of at most 366 days |
| `create_workout` | `request`: existing WorkoutRequest fields | Saved workout |
| `update_workout` | `id`, `request`: WorkoutRequest | Replaced editable workout; status unchanged |
| `update_workout_status` | `id`, `request`: `{status}` | Updated workout |
| `save_daily_log` | `date`, `request`: only the DailyLogRequest fields to change, optional `clear`: names of fields to empty | Daily record; other fields keep their value |
| `add_body_metric` | `request`: BodyMetricRequest | Saved measurement; weight required |

Write tools apply the same DTO validation and services as REST. Read existing
workouts before replacing them: omitted optional fields are cleared. Completed
workouts cannot be edited. No delete or measurement-edit tool is exposed.
Create operations must not be automatically retried; check records after an
uncertain outcome. Tool approvals are managed by the assistant client.


Example workout-date response:

```json
{
  "date": "2026-09-01",
  "found": true,
  "workouts": [
    {
      "id": 12,
      "date": "2026-09-01",
      "workoutType": "LOWER_A",
      "status": "COMPLETED",
      "notes": null,
      "exercises": []
    }
  ]
}
```

Example no-analysis response:

```json
{
  "available": false,
  "analysis": null
}
```

### MCP Client Configuration

Use a Streamable HTTP client and point it to the backend endpoint. A common configuration shape is:

```json
{
  "mcpServers": {
    "body-dashboard": {
      "type": "streamable-http",
      "url": "http://127.0.0.1:8080/mcp"
    }
  }
}
```

Client configuration field names vary; select HTTP or Streamable HTTP rather than the deprecated SSE transport.

### Security Limitations

- The MCP endpoint has no authentication or authorization.
- Keep it disabled unless needed and do not expose port 8080 beyond localhost or a trusted private boundary.
- The transport rejects non-loopback `Host` and `Origin` headers to reduce DNS-rebinding exposure.
- Any client that can reach `/mcp` can invoke every registered tool and read workout notes and stored analysis.
- MCP exposes no SQL, repository, shell, filesystem, environment, credential, or generic execution tools.
- Tool logs contain lifecycle and tool names only, not full arguments or responses.
- `get_latest_analysis` is read-only; only the existing REST generation operation can create an analysis.

Exercise guide photos use [free-exercise-db](https://github.com/yuhonas/free-exercise-db)
under the Unlicense. See frontend/docs/licenses/free-exercise-db.txt.

Exercise list and drawings: [Exercise data by RepDB (repdb.co)](https://repdb.co), cut out and
recoloured under its free tier terms. They are not covered by this repository's license and may not be
republished as a dataset. See frontend/docs/licenses/repdb.md.

That is why the full list of 581 exercises is not in this repository. Download it once (about 20 MB)
before building the website or the app:

```bash
uv run scripts/fetch-exercises.py
```

Without it everything still works, with your own exercise names and the few drawings already here.
