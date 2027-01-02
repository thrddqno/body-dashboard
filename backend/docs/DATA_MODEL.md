# Data Model And Persistence

PostgreSQL is the source of truth. Flyway migrations are append-only; Hibernate validates but does not create/update schema.

## Tables

| Table | Purpose | Key rules |
|---|---|---|
| `body_metrics` | Dated body measurements | One row/date; weight required and positive; optional waist/body fat constrained positive |
| `daily_logs` | Dated recovery/activity journal | One row/date; optional numeric values nonnegative; energy enum constrained |
| `workouts` | Workout header | Multiple/date; required type/status; optional notes |
| `workout_exercises` | Ordered workout exercise | FK to workout; positive `order_index` |
| `exercise_sets` | Ordered exercise set | FK to exercise; nonnegative weight, positive reps, RIR 0-10 |
| `habit_targets`, `habit_sleep_targets` | Sleep and step targets by start date | One set/start date; one bedtime and wake time per weekday |
| `workout_moves` | Gym days done on a later rest day of the week | One row per day moved from; a day receives at most one; empty `to_date` once undone |
| `weekly_ai_analyses` | Saved weekly AI interpretations | Generated timestamp plus JSON analysis payload |
| `training_plans` | Recurring weekday and optional training templates | One active plan per weekday plus optional unscheduled templates, with a canonical workout type and JSON presentation content |

Migrations are append-only. `V5` seeds the original recurring plans, `V6` adds canonical workout types, `V7` adds an unscheduled Full Body template, and `V8` replaces the active weekdays with the four-day Upper/Lower split. `V11` moves the plan to `routines` and dated `schedule_changes`, which are what the application reads; `V19` adds the three-day Full Body week there from January 3, 2027, with 2 sets per exercise until January 16. Historical rows in the workout aggregate are independent of these templates.

## Entity Shape

### BodyMetric

`id`, `date`, `weightKg`, `waistCm`, `bodyFatPercentage`, `createdAt`.

- Date uniqueness is checked by the service and database.
- `createdAt` is assigned by JPA using application-host local time; the SQL default is normally overwritten.

### DailyLog

`id`, `date`, `sleepMinutes`, `sleepStart`, `wakeTime`, `lateReason`, `steps`, `energy`, `painNotes`, `recoveryNotes`, `estimatedCalories`, `estimatedProteinGrams`, `createdAt`, `updatedAt`.

- `sleepStart` and `wakeTime` are local times without a zone, and `date` is the day of `wakeTime`. Logs from before V14 keep them empty.
- `imported_steps`, `imported_sleep_minutes`, `imported_sleep_start` and `imported_wake_time` hold what Mi Fitness last filled in. A field equal to its imported value was not typed.
- PUT loads by date or creates an entity, then assigns every mutable field.
- A concurrent first-insert unique conflict is retried once in a fresh transaction after the failed transaction rolls back.
- JPA callbacks assign local timestamps; direct SQL does not maintain `updatedAt`.

### HabitTargets

`startsOn` (key), `dailySteps`, and `sleep`: one `habit_sleep_targets` row with `bedtime` and `wakeTime` per weekday that has a target.

- The latest set starting on or before a day applies to it. V15 adds the tables empty.

### WorkoutMove

`fromDate` (key), `toDate`, `workoutType`, `editedAt`.

- `workoutType` is what the day held when it moved, so a later schedule change does not rename it.
- An undone row stays with an empty `toDate`, so an older move that syncs late is refused.
- `TrainingPlanService` decides whether a move applies. The schedule wins over it.

### Workout Aggregate

```text
Workout 1 -> many WorkoutExercise 1 -> many ExerciseSet
```

- `Workout`: `id`, `date`, `workoutType`, `status`, `notes`, timestamps, exercises.
- `WorkoutExercise`: `id`, parent, `exerciseName`, `orderIndex`, sets.
- `ExerciseSet`: `id`, parent, `setNumber`, `weightKg`, `reps`, optional `rir`, `warmup`.
- Parent collections use cascade-all and orphan removal; database FKs also cascade deletes.
- No child repositories exist. Save the aggregate through `WorkoutRepository`.
- Relationships are lazy. Services map them to DTOs inside transactions because Open EntityManager in View is off.
- No optimistic-lock `@Version` fields exist; normal concurrent writes are last-write-wins.

## Repository Queries

| Repository | Important behavior |
|---|---|
| `BodyMetricRepository` | Date existence/lookup, date-desc list, inclusive date range, top 30 |
| `DailyLogRepository` | Unique date lookup, inclusive range, paged date-desc recent logs |
| `WorkoutRepository` | Full newest-first list, inclusive week counts, latest summary, paged recent workouts |
| `TrainingPlanRepository` | Exact recurring plan lookup by `DayOfWeek` |

Workout list order is `date DESC, createdAt DESC`; dashboard latest-workout order is `date DESC, id DESC`.

## Transaction Boundaries

- Mutating persistence operations are transactional. DailyLog upsert orchestration sits outside the transaction so a named unique-date conflict can retry in a fresh transaction.
- Read and mapping methods use read-only transactions.
- Workout status update relies on JPA dirty checking rather than an explicit save.
- AI context construction is read-only but provider invocation by the weekly AI service remains inside its read-only transaction.

## Schema Change Checklist

1. Add a new numbered Flyway migration; never rewrite an applied migration.
2. Update entity mappings and database constraints together.
3. Update request validation so invalid values fail before persistence.
4. Map through DTOs; never return an entity.
5. Test migrations and behavior. Prefer PostgreSQL coverage for database-specific changes.
