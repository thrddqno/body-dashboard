# HTTP API

Base URL in local development: `http://localhost:8080`. All endpoints consume/produce JSON unless no body is used. No endpoint requires authentication.

## Endpoint Index

| Method and path | Success | Function |
|---|---:|---|
| `POST /api/body-metrics` | `201` | Create one dated measurement; returns `Location` |
| `GET /api/body-metrics` | `200` | List all measurements, date descending; optional inclusive `from`+`to` (both or neither) |
| `GET /api/body-metrics/{id}` | `200` | Get one measurement |
| `GET /api/daily-logs/{date}` | `200` | Get one ISO-date daily log |
| `PUT /api/daily-logs/{date}` | `200` | Create or fully replace one daily log |
| `POST /api/workouts` | `201` | Create a workout aggregate; returns `Location` |
| `GET /api/workouts` | `200` | List all workouts with nested data, newest first |
| `GET /api/workouts/last-exercise` | `200` | Sets from the latest completed workout before a date that logged an exercise; `404` when none |
| `GET /api/workouts/{id}` | `200` | Get one nested workout |
| `PATCH /api/workouts/{id}/status` | `200` | Replace only workout status |
| `GET /api/training-plans/{date}` | `200` | Get a persisted plan for an ISO date and optional workout type |
| `GET /api/dashboard` | `200` | Get current dashboard snapshot |
| `GET /api/routines` | `200` | List routines, deleted ones included with `archived: true` |
| `PUT /api/routines/{id}` | `200` | Create or replace a routine. The caller chooses the UUID |
| `GET /api/schedule` | `200` | Get the routine for each weekday from today on |
| `PUT /api/schedule` | `200` | Change the routine for one or more weekdays |
| `GET /api/analytics/training-days?from=&to=` | `200` | Get sets and kg per completed training day |
| `GET /api/analytics/usual?date=` | `200` | Get average sleep and steps of the seven days before a date |
| `GET /api/analytics/sleep-timing?from=&to=` | `200` | Get when each night was, with the average, earliest and latest wake time |
| `GET /api/habits?date=` | `200` | Get repeated habits in the 7 days up to `date`, or up to today |
| `PUT /api/workout-moves/{from}` | `200` | Move a missed gym day to a later rest day of its week |
| `DELETE /api/workout-moves/{from}` | `204` | Undo a move |
| `GET /api/habits/targets` | `200` | List sleep and step targets by start date, oldest first |
| `PUT /api/habits/targets/{startsOn}` | `200` | Create or replace the full set of targets starting that day |
| `GET /api/analytics/weekly?date=` | `200` | Get calendar-week facts for the week containing `date`, or the current week without it |
| `POST /api/ai-analysis/weekly` | `200` | Interpret structured facts or return insufficient-data output |

List endpoints are not paginated.

## Body Metrics

Create request:

```json
{"date":"2026-08-31","weightKg":80.2,"waistCm":84.0,"bodyFatPercentage":18.5}
```

| Field | Rule |
|---|---|
| `date` | Required; future dates allowed; unique |
| `weightKg` | Required; greater than zero; at most 4 integer and 2 fractional digits |
| `waistCm` | Optional; greater than zero; at most 4 integer and 2 fractional digits |
| `bodyFatPercentage` | Optional; greater than zero and at most 100; at most 3 integer and 2 fractional digits |

Response adds `id` and `createdAt`. Duplicate dates return `409`. Missing IDs return `404`.

## Daily Logs

PUT request fields are all optional:

```json
{
  "sleepMinutes":380,
  "sleepStart":"2026-08-30T23:30",
  "wakeTime":"2026-08-31T06:00",
  "lateReason":null,
  "steps":9000,
  "energy":"HIGH",
  "painNotes":null,
  "recoveryNotes":"Recovered well",
  "estimatedCalories":2400,
  "estimatedProteinGrams":160
}
```

- Numeric fields must be nonnegative when present.
- `energy`: `VERY_LOW`, `LOW`, `AVERAGE`, `HIGH`, or `VERY_HIGH`.
- `sleepStart` and `wakeTime` are local Asia/Manila times, kept to the minute. A `Z` or offset is refused. The log's date is the day of waking up, so `wakeTime` must be on it and `sleepStart` is often the day before. `wakeTime` must be after `sleepStart` and less than 24 hours from it. A partial change is checked against the saved time.
- `sleepMinutes` is time asleep, so it can be shorter than the time between the two. It is filled in from newly given times only when it is empty, and never overwritten.
- `lateReason`: why the bedtime was late, one of `CODING`, `PHONE`, `GAMING`, `WORK`, `SOCIAL`, `CANT_SLEEP` or `OTHER`.
- PUT is a full replacement/upsert. Omitted and explicit `null` fields clear old values.
- The path supplies the date. Creation and update both return `200`.
- Response adds `id`, path `date`, `createdAt`, and `updatedAt`.

## Workouts

Create request:

```json
{
  "date":"2026-08-31",
  "workoutType":"Upper",
  "status":"COMPLETED",
  "notes":"Optional",
  "exercises":[{
    "exerciseName":"Bench press",
    "orderIndex":1,
    "sets":[{"setNumber":1,"weightKg":80,"reps":8,"rir":2,"warmup":false}]
  }]
}
```

| Field | Rule |
|---|---|
| `date`, `status` | Required; status is `PLANNED`, `COMPLETED`, or `MISSED` |
| `workoutType` | Required, nonblank, at most 100 characters |
| `notes` | Optional |
| `exercises` | Optional/null means empty; nested values are validated; null elements are rejected |
| `exerciseName` | Nonblank; at most 255 characters |
| `orderIndex`, `setNumber`, `reps` | Positive integer |
| `sets` | Optional/null means empty; null elements are rejected |
| `weightKg` | Required and nonnegative; at most 5 integer and 2 fractional digits |
| `rir` | Optional integer from 0 through 10 |
| `warmup` | Optional; defaults to `false` |

Responses add IDs/timestamps, sort exercises by `orderIndex`, and sort sets by `setNumber`. Duplicate order/set numbers are accepted. Status PATCH body is `{"status":"MISSED"}`; every transition is allowed and all other data is preserved.

## Dashboard Response

`GET /api/dashboard` returns:

- `today`: server-clock date and that date's daily log or `null`.
- `body`: latest weight plus at most 30 recent metrics.
- `training`: latest workout regardless of status plus current Monday-Sunday completed/missed counts. `PLANNED` is excluded.
- `week`: seven entries, Monday to Sunday, each with `date`, `status`, `plannedWorkoutType`, `workoutType`, `session` (workout summary or `null`), and that day's `sleepMinutes`, `steps`, `estimatedCalories`, and `weightKg` (each `null` when not recorded).
  - `status` is one of `DONE`, `MISSED`, `TODAY`, `PLANNED`, `REST`, `MOVED`, `NO_PLAN`. A day whose workout moved away is `MOVED`, whatever is recorded. Otherwise recorded non-rest training wins (completed → `DONE`, missed → `MISSED`); a planned record is `MISSED` once its date has passed. Without planned training, a `REST` schedule or rest record gives `REST` and an unscheduled day gives `NO_PLAN`. `REST` matching ignores case and surrounding spaces.
  - `plannedWorkoutType` is the type to request the day's training plan with: a planned non-rest record's type, otherwise the schedule's type after moves.
  - `movedTo` is on a `MOVED` day, `movedFrom` on the day that received the workout. `canMoveTo` is the first free rest day after today, and only on a missed day of this week that was not made up or itself moved.

### `GET /api/workouts/last-exercise`

Query: `name` (required, matched trimmed and case-insensitively), `before` (required ISO date, exclusive), `excludeId` (optional workout to skip, for editing). Only `COMPLETED` workouts with at least one set for the exercise count. Returns `{"workoutId":12,"date":"2026-08-24","sets":[…]}` or `404`. A blank or missing `name` returns `400`.

## Weekly Analytics Response

`GET /api/analytics/weekly` returns the current week, or the week containing the optional `date`. It has `period`, `body`, `recovery`, `training`, and `decision`. `recovery` includes `sleepDaysLogged` and `stepsDaysLogged`: the number of days in the window with a non-null value behind each average. See [ANALYTICS_AND_AI.md](ANALYTICS_AND_AI.md) for formulas and boundaries.

## Sleep Timing Response

`GET /api/analytics/usual` returns `from` and `to` (the seven days before `date`), `sleepMinutes` and `steps`. Each average is `null` when fewer than 3 of those days have a value.

`GET /api/analytics/sleep-timing` needs inclusive `from` and `to`. It returns `nights` (days with at least one of the two times), `averageWakeTime`, `earliestWakeTime` and `latestWakeTime` as clock times or `null`, and `nightsMissingTimes`: days up to today without both times.

## Habits

`GET /api/habits` returns five `habits`, each with `type`, `status`, `trend`, and the `current` and `previous` 7 days. Each week has `from`, `to`, `status`, `daysWithData`, and `days`: the dates that count toward the habit, with what was recorded and its target. A date after today returns `400`. See [ANALYTICS_AND_AI.md](ANALYTICS_AND_AI.md) for the rules.

Targets request:

```json
{"sleep":{"MONDAY":{"bedtime":"23:00","wakeTime":"06:30"}},"dailySteps":8000}
```

- `sleep` is by the day of waking up. A bedtime that is not before the wake time is the evening before. A weekday left out has no target; one that is given needs both times, and they must differ.
- `dailySteps` is `null` for no target, or from 1 to 200000.
- A set applies until the next one starts. `startsOn` can be in the past only when that day has no targets yet, so past days never change theirs.

## Weekly AI Response

`POST /api/ai-analysis/weekly` requires `Content-Type: application/json` and an empty JSON object (`{}`). Requiring JSON prevents cross-origin browser pages from invoking this state-changing operation as a simple request. It returns:

```json
{
  "summary":"...",
  "knownFacts":[],
  "interpretation":[],
  "strengths":[],
  "concerns":[],
  "recommendations":[],
  "dataGaps":[{"code":"NO_BODY_WEIGHT","message":"No body weight metrics are available."}],
  "freshness":{"previousWeek":false,"updatedSinceGenerated":false}
}
```

`dataGaps[].code` is stable and one of `NO_BODY_WEIGHT`, `SEVEN_DAY_WEIGHT_CHANGE_UNAVAILABLE`, `AVERAGE_SLEEP_UNAVAILABLE`, `AVERAGE_STEPS_UNAVAILABLE`, `ADHERENCE_UNAVAILABLE`, `NO_RECENT_DAILY_LOGS`, `NO_RECENT_WORKOUTS`, or `UNKNOWN` (text stored by an older version); `message` is display text. `freshness` is recomputed on every `GET …/latest`: `previousWeek` when the analysed week ended before the current week, `updatedSinceGenerated` when any body metric, daily log, or workout was created or changed after generation.

New analyses hold at most 3 `recommendations`, 2 `interpretation` items, 1 strength and 1 concern; older ones can be longer.

Insufficient data returns a deterministic `200` response without provider use. Provider transport, serialization, or empty-response failure returns `503`.

## Error Contract

Handled errors have this shape:

```json
{
  "timestamp":"2026-08-31T12:00:00",
  "status":400,
  "error":"Bad Request",
  "message":"Request validation failed",
  "fieldErrors":{"weightKg":"Weight must be greater than zero"}
}
```

| Cause | Status |
|---|---:|
| Bean validation, malformed JSON/path/date/enum, half-open or reversed `from`/`to` range | `400` |
| Missing body metric, daily log, or workout | `404` |
| Duplicate body metric date, update of a completed workout, AI connector busy | `409` |
| AI connector misconfigured or failed | `422` |
| AI provider failure | `503` |
| Unrecognized persistence integrity failure or unexpected internal state (generic message, details logged only) | `500` |

The application uses `ApiError` for the cases above. Unrecognized persistence failures use a sanitized message and do not expose SQL details. Spring still handles unlisted failures such as unsupported methods and media types, so those response bodies may differ.

## Training Plans

### `GET /api/training-plans/{date}`

Returns the routine for an ISO `yyyy-MM-dd` date. By default the weekly schedule selects it. An optional `workoutType` query parameter selects a routine by name instead, for example `GET /api/training-plans/2026-09-01?workoutType=UPPER_B`. Names ignore capitals, spaces, `_` and `-`.

## Routines and schedule

`PUT /api/routines/{id}` takes `name`, `exercises` and an optional `archived`. An exercise has a `name` and optional `sets`, `setPrescription`, `reps`, `rir`, `rest` and `notes`. Names must be unique, and `Rest` is reserved. `archived: true` deletes the routine: its weekdays become rest from today. Past workouts keep the name they were saved with.

`PUT /api/schedule` takes `{"MONDAY": "<routine id>", "FRIDAY": null}`. `null` means rest, and a missing day stays as it is. A change starts today, so earlier days keep what was planned for them.

`PUT /api/workout-moves/{from}` takes `{"to": "2026-01-09"}` and answers `fromDate`, `toDate` and `workoutType`. `from` must be a gym day of the weekly schedule without a finished workout, and `to` a later rest day of the same week that no other move uses. Neither is compared with today, because a move made offline can arrive days later. A moved workout cannot move again, and a move cannot be undone once its workout is done. Each refusal is a `400` that says why.

A move never changes the schedule or a logged workout. It stops applying when the schedule makes `to` a gym day, or when the workout is logged on `from` after all.

## Phone sync

`POST /api/sync` applies changes made offline on the phone and returns everything it shows offline. It needs `Authorization: Bearer <SYNC_TOKEN>`: a wrong token gets 401, and with no token configured the endpoint answers 404.

Each entry in `ops` has:

- `id`: UUID of the change. Resending it returns the first result and changes nothing.
- `type`: `SAVE_WORKOUT`, `SAVE_DAILY_LOG`, `SAVE_BODY_METRIC`, `SAVE_ROUTINE` (its ID goes in `clientId`), `SAVE_SCHEDULE` (each weekday merges on its own), `SAVE_MOVE` (`date` is the day it moves from, and `to` in the body is null to undo), `DELETE_WORKOUT` or `DELETE_BODY_METRIC`.
- `occurredAt`: when it was made on the phone. A time in the future counts as now.
- `workoutId`, or `clientId` (UUID) for a workout created on the phone; `date` for a daily log.
- `body`: the same body as the matching REST endpoint.
- `base`: the version the phone started from, or null for a new record.

An optional `health` list carries up to 31 days read from Mi Fitness, each with `date`, `steps`, `sleepMinutes`, `sleepStart` and `wakeTime`. After the `ops`, a number fills its daily log field only if the field is empty or still holds the last imported number, so a typed value always stays. Missing, zero or impossible numbers are skipped. An import is not an edit and never beats one. Daily logs list the fields still holding an imported number in `importedFields`. The two times are of the day's longest session and are used only together, when it lasted at least 3 hours. They are skipped when one would contradict a typed time.

The reply also has `habits` as of today, `habitTargets` and `workoutMoves`. When two devices move a workout to the same day, the first to arrive keeps it and the other is `REJECTED`. The rest of the sync goes on.

The server merges field by field. A field changed on one side keeps that change. If both sides changed it, the newer edit wins. A workout's whole exercise list, with its sets, is one field. The nightly job that marks workouts as missed does not count as an edit.

| Result | Meaning |
| --- | --- |
| `APPLIED` | Everything the phone changed is stored. If it replaced a server edit, the old version is kept in `applied_sync_ops`. |
| `SUPERSEDED` | A newer server edit was kept for the listed `fields`. Other changes in the same entry are stored. |
| `REJECTED` | Nothing was stored. `message` says why. |

`generatedAt` orders replies; the phone ignores one older than the last it applied.
