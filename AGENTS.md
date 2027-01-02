# AGENTS.md

## Project

Body Dashboard is a personal fitness tracking and analysis application.

The project should evolve from a simple dashboard into a real application with:

- workout logging
- body metrics
- daily recovery/activity logs
- deterministic fitness analytics
- AI-assisted analysis and coaching

The application must keep factual calculations separate from AI interpretation.

---

## Architecture

This repository is a monorepo.

```text
body-dashboard/
├── frontend/
├── backend/
├── docker-compose.yml
├── README.md
└── AGENTS.md
```

### Frontend

Use:

- React
- TypeScript
- Vite
- Tailwind CSS
- Recharts when charts are needed

Prefer feature-based organization.

```text
frontend/src/
├── api/
├── components/
├── features/
├── hooks/
├── pages/
├── types/
└── utils/
```

Do not put business rules in React components.

The frontend should primarily:

- collect user input
- call backend APIs
- display data
- handle local presentation state

#### Design Reference

The canonical visual design is documented under:

`docs/design/`

Before substantially changing dashboard UI:

1. read `docs/design/DESIGN.md`
2. inspect the reference screenshots
3. reuse the defined design tokens
4. preserve the existing visual hierarchy unless explicitly requested otherwise

Do not independently redesign existing components.

---

#### Android App

`npm run build:app` packages the same screens with Capacitor into `frontend/android/`. In that build (`isApp`),
`apiRequest` is answered from SQLite by `frontend/src/local/`, and only `POST /api/sync` reaches the server.
Build the APK with `./gradlew assembleDebug` in `frontend/android/`.

While the app is closed, `SyncWorker` syncs and `Reminders` notifies. They share `Background.java` with the app and
must never open the app's database. `Health` attaches steps, sleep and the times of each night from Health Connect to every sync, and the app
also keeps them (`Store.setHealth`) to show them before the server has them. `SyncService` and `fillHealth` share the rule
for which to keep: only what nobody typed. Only a session of at least 3 hours gives a night's times, so naps never do. Readings never become changes in the outbox. A change that may have been sent must not be edited in place; see `takeBack`.

Deleting a workout or weigh-in is its own change (`DELETE_…` in the outbox). It carries the version that was on screen, and
is refused or waits for a decision when the record has changed since. `DeletedRecords` remembers each one, so an old copy
never brings a record back; section 9 of `docs/ux-plan.md` has the rules. A photo is removed only for a workout the server
lists as deleted, never for one that is merely missing.

Photos stay in the app's private files and never sync. A workout's is named by its ID, and a day's own, for a day without
a finished workout, by its date. `savePhoto` redraws each one so no location or other metadata is kept.

Both apps log workouts in `features/workout-logger/`. The workout in progress is one draft (`draftStorage.ts`): in the
phone's database, or in the browser's storage on the website. `liveWorkout.ts` says what the bar at the bottom of the
screen shows, and in the app `local/live.ts` sends the same to the workout card (`LiveWorkoutPlugin`). Only the logging
screen may show over the lock screen: `overLock` is on while it is open and must go off with it.

`Widgets.java` draws the home screen widgets from the days `Background` keeps. Those days say what was logged, never the
numbers, because anyone who sees the phone can read a widget.

A check-in is done once sleep and energy are recorded. `checkedIn` in `features/today/model.ts` and `Background.java`
both decide this, so change them together.

A missed gym day can move to a rest day of its week (`workout_moves`). `canMoveTo` is what the apps may offer; the server
does not compare a move with today, because an offline one can arrive days later. The schedule always wins over a move,
and nothing in it changes the schedule or a logged workout.

`ACTIVE_RECOVERY`, an easy walk, is a rest day by type: `isRest` in `WorkoutWeek` and `features/workouts/rest.ts` covers
both, so it never counts as a gym day, done or missed.

What got in the way of a missed workout (`missed_reasons`) belongs to the day, not to a workout, because many missed
days have no record. It shows only while the day counts as missed, and is cleared once the day is done. It is not
`lateReason`, which explains a late bedtime.

An activity outside the gym, such as badminton (`activities`), stands beside the schedule and the workouts and changes
neither: it never counts as a gym day. Its ID is made where it is entered. Deleting one keeps the row with `deleted`
set, so an older offline edit cannot bring it back. Old notes are never read to make activities.

#### Exercise List

`scripts/fetch-exercises.py` writes the exercise list and drawings to `frontend/public/exercises/repdb/`. Their license
forbids republishing them, so never commit that folder. Code must keep working when it is missing.

---

### Backend

Use:

- Java 21
- Spring Boot
- Spring Web
- Spring Data JPA
- PostgreSQL
- Flyway
- Jakarta Validation
- Lombok
- MapStruct when mapping becomes non-trivial
- Maven

Package root:

```text
com.antonio.bodydashboard
```

Preferred organization:

```text
backend/src/main/java/com/antonio/bodydashboard/
├── controller/
├── service/
├── repository/
├── entity/
├── dto/
├── mapper/
├── config/
└── exception/
```

Keep controllers thin.

Business logic belongs in services.

Repositories should focus on persistence.

Do not expose JPA entities directly through public API responses.

---

## Database

PostgreSQL is the source of truth.

Use Flyway for all schema changes.

Never rely on Hibernate to mutate the production schema.

Use:

```yaml
spring:
  jpa:
    hibernate:
      ddl-auto: validate
```

Create migrations using:

```text
V1__description.sql
V2__description.sql
V3__description.sql
```

Do not modify an already-applied migration unless explicitly instructed.

Create a new migration instead.

---

## Development Approach

Use vertical slices.

Do not attempt to implement the entire application at once.

A feature should ideally be completed through:

```text
database
↓
entity/repository
↓
service
↓
DTO/API
↓
frontend
↓
tests
```

Prefer small, reviewable changes over broad refactors.

Do not modify unrelated code unless required.

If unrelated cleanup is discovered, mention it separately instead of silently including it.

---

## Initial Feature Order

Unless explicitly instructed otherwise, prioritize:

1. project infrastructure
2. body metrics
3. frontend body metric display
4. workout logging
5. daily logs
6. dashboard aggregation
7. deterministic analytics
8. AI analysis
9. authentication only if it becomes necessary

Do not prematurely implement later stages.

---

## Core Domain

Expected initial concepts include:

### BodyMetric

Examples:

- date
- weightKg
- waistCm
- bodyFatPercentage
- createdAt

### Workout

Examples:

- date
- workoutType
- status
- notes
- exercises

### WorkoutExercise

Examples:

- exerciseName
- orderIndex
- sets

### ExerciseSet

Examples:

- setNumber
- weightKg
- reps
- rir
- warmup

### DailyLog

Examples:

- date
- sleepMinutes
- steps
- energy
- painNotes
- recoveryNotes
- estimatedCalories
- estimatedProteinGrams

Exact schemas may evolve. Do not over-model prematurely.

---

## API Design

Use REST unless there is a strong reason otherwise.

Prefer predictable endpoints such as:

```text
GET  /api/body-metrics
POST /api/body-metrics
PATCH /api/body-metrics/{id}
DELETE /api/body-metrics/{id}

GET  /api/workouts
GET  /api/workouts/{id}
POST /api/workouts
PATCH /api/workouts/{id}/correction
DELETE /api/workouts/{id}

GET /api/daily-logs/{date}
PUT /api/daily-logs/{date}
PATCH /api/daily-logs/{date}

PUT /api/missed-reasons/{date}

PUT /api/activities/{id}
DELETE /api/activities/{id}

GET /api/dashboard
```

Use appropriate HTTP status codes.

Validate incoming DTOs.

Return useful error responses.

Do not leak stack traces or database details through API responses.

---

## Dashboard

The frontend should not independently reconstruct all dashboard statistics.

Prefer a backend aggregation endpoint:

```text
GET /api/dashboard
```

The backend should calculate and return the relevant data snapshot.

Presentation formatting still belongs in the frontend.

---

## Analytics

Deterministic calculations belong in Java.

Examples:

- workout volume
- personal records
- weight change
- moving averages
- workout adherence
- sleep averages
- step averages
- progression detection
- calorie averages
- trend calculations

Do not use an LLM to calculate values that can be reliably calculated in code.

Analytics logic should be testable without an AI provider.

### Phone app exception

The Android app works offline, so `frontend/src/local/rules.ts` repeats a few backend rules: the week, each day's
status, workouts done, missed and extra (`WorkoutWeek`), where a missed gym day can move and which moves apply,
latest weight and distance to target, the last time an exercise was done,
which routine applies to a date, a workout's sets, volume and new records, each exercise's heaviest set, sets and
volume per training day,
a week's averages (not the readiness verdict), the usual day, a day's trends (`DayTrendsService`), sleep timing, whether a bedtime was late (`utils/sleep.ts`), when a missed
day shows its reason, a day's activities and their order, and which health readings to keep. Habits and targets are shown as last synced.
Both versions run the cases in `backend/src/test/resources/contract/phone-rules.json`.
Change a rule in both places and add a case. Do not mirror anything else; show it as last synced.

---

## AI Analysis

AI is an interpretation layer, not the source of truth.

Expected flow:

```text
PostgreSQL
↓
deterministic analytics
↓
structured analysis context
↓
LLM
↓
human-readable analysis
```

The AI may:

- explain trends
- identify relevant patterns
- prioritize issues
- summarize recovery
- discuss training progression
- generate coaching-style observations

The AI must not silently invent missing measurements or workout data.

Keep AI-provider integration isolated behind a dedicated service/interface.

Do not couple domain services directly to a specific LLM vendor.

Never commit API keys or secrets.

### AI Provider Integration

Do not add an AI provider during early infrastructure, body metrics, workout logging, daily logs, dashboard, or deterministic analytics work.

When the AI analysis vertical slice begins:

- define an application-owned AI service/interface first
- pass only structured deterministic analytics context to the AI layer
- keep provider-specific SDKs and prompts behind an adapter/service
- load model names, URLs, and API keys from environment/configuration only
- provide safe behavior when no provider is configured
- test deterministic analytics without requiring an AI provider
- never let AI responses overwrite factual records or calculated metrics

A useful optional agent skill for that later slice is:

```bash
npx skills add giuseppe-trisciuoglio/developer-kit@langchain4j-spring-boot-integration -g -y
```

Use it only when implementing Java/Spring AI-provider integration, not before.

---

## Code Quality

Prefer boring, readable code over clever abstractions.

Avoid:

- unnecessary design patterns
- speculative generic abstractions
- premature microservices
- unnecessary interfaces with only one implementation
- excessive DTO proliferation
- giant service classes
- giant React components
- hidden side effects

Only introduce abstraction when there is an actual reason for it.

Use descriptive names.

Keep methods focused.

Prefer explicit behavior over magic.

---

## Authentication and Deployment

This application is currently intended for single-user use in a trusted local environment.

Do not add authentication or authorization unless explicitly requested.

If the application is later exposed beyond localhost or a trusted private network,
reassess authentication, authorization, TLS, CORS, secret management, and network access controls before deployment.

## Testing

Backend changes should include tests when meaningful.

Prioritize tests for:

- business logic
- analytics
- validation
- edge cases

Use:

- JUnit
- Spring Boot Test where appropriate
- Mockito only where mocking provides value

Do not mock simple value objects unnecessarily.

For frontend code, test business-critical behavior when appropriate.

Do not add large testing frameworks without a clear need.

---

## Commands

Before considering backend work complete, run:

```bash
cd backend
./mvnw test
```

When relevant, also run:

```bash
./mvnw spring-boot:run
```

For frontend work:

```bash
cd frontend
npm install
npm run build
```

Run lint/type-check commands when configured.

If a command fails, investigate the failure rather than ignoring it.

---

## Git

Keep changes small and logically grouped.

Suggested commit style:

```text
chore: scaffold spring boot backend
chore: add postgres development environment
feat: add body metrics API
feat: display latest body metric
feat: add workout logging
fix: validate duplicate daily logs
refactor: extract workout analytics service
```

Do not commit generated build artifacts.

Never rewrite existing Git history unless explicitly requested.

---

## Agent Workflow

Before implementing a non-trivial task:

1. inspect the relevant code
2. understand the existing architecture
3. identify the smallest viable change
4. implement only that scope
5. run relevant tests/build commands
6. review the resulting diff

When operating in plan mode, do not modify files.

When implementing, follow the approved plan unless new evidence requires changing it.

If the plan becomes invalid, explain why before substantially changing direction.

---

## When Finishing a Task

Report:

1. what changed
2. important architectural decisions
3. tests or commands run
4. any failures or limitations
5. reasonable next step

Do not claim tests passed unless they were actually run.

Do not claim a feature works unless its relevant path was verified.

---

## Important Constraints

Do not:

- add authentication prematurely
- introduce microservices
- use AI for deterministic calculations
- store fitness records only in frontend state
- expose database entities directly
- use `ddl-auto: update`
- commit secrets
- redesign unrelated parts of the application
- generate thousands of lines for a small ticket
- silently invent user fitness data

When uncertain, prefer the simpler architecture and a smaller change.
