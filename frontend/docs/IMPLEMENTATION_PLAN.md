# Frontend rebuild plan

- Preserve Today (`/`), Workouts (`/workouts`), workout detail (`/workouts/:id`), Measurements (`/measurements`), Daily log (`/daily-log` and `/daily-log/:date`), AI analysis (`/analysis`), and the catch-all. Open the inline workout editor through search parameters on Workouts.
- Use a collapsible desktop sidebar and fixed mobile tabs. Share page headers, panels, status labels, tables, labeled fields, loading/empty/error states and accessible overlays.
- Keep HTTP and query keys in `src/api`, shared controls in `src/components`, workout form rules in `src/features`, and route composition in `src/pages`.
- Keep React 18, TypeScript, Vite 6, Tailwind 4, Recharts, React Router, Lucide, and Vitest. Use TanStack Query for server state, locally maintained shadcn-style Radix controls, Sonner for notifications, and Vaul for the mobile measurement form. Add cmdk after verifying the core routes. Reuse the Docker and Nginx frontend setup.
- Verify with unit and browser tests against intercepted API calls, in both themes at desktop and mobile sizes.

# REST endpoints used

All paths are under `/api`. Reads have no request body. Controller records and service tests are the contract. There is no checked-in OpenAPI spec.

| Method and path | Request body | Response |
| --- | --- | --- |
| GET `/dashboard` | None | `{today:{date,dailyLog}, body:{currentWeightKg,activeTargetKg,weightRemainingKg,goal,recentMetrics}, training:{latestWorkout,completedThisWeek,missedThisWeek}}`. Goal includes baseline date/weight, stage 1 target, stage 2 min/max, calorie target, maintenance range and weekly loss range. |
| GET `/analytics/weekly` | None | `{period:{start,end},body:{latestWeightKg,weightChangeKg},recovery:{averageSleepHours,averageSteps},training:{completedWorkouts,missedWorkouts,adherencePercentage},decision:{verdict,sufficientData,factors}}`. Missing aggregate values can be null. |
| GET `/training-plans/{date}` | None. Optional `workoutType` query | `{date,dayOfWeek,workoutType,type,title,subtitle,warmup,exercises,guardrails,optional}`. Planned exercises have `{name,sets,setPrescription,reps,rir,rest,notes}`. 404 if unavailable. |
| GET `/workouts` | None. Optional paired `from` and `to` | `Workout[]`. Used for week records, exercise history and whole-history filters. |
| GET `/workouts/page?page=0&size=7` | None. Sizes 7, 15, 30 | `{workouts:Workout[],page,pageSize,totalElements,totalPages}`. |
| GET `/workouts/{id}` | None | `Workout`. 404 if unknown. |
| POST `/workouts` | `WorkoutInput` | 201 and `Workout`. |
| PATCH `/workouts/{id}/status` | `{status}` | `Workout`. |
| PUT `/workouts/{id}` | `WorkoutInput` | `Workout`. Unavailable for completed records. The service preserves existing status on detail edits. |
| GET `/body-metrics` | None. Optional paired `from` and `to` | `Measurement[]`. |
| POST `/body-metrics` | `{date,weightKg,waistCm,bodyFatPercentage}` | 201 and `Measurement`. Duplicate dates return 400. |
| GET `/daily-logs?from=…&to=…` | None | `DailyLog[]`. Both dates required. |
| GET `/daily-logs/{date}` | None | `DailyLog`. 404 for an empty day. |
| PUT `/daily-logs/{date}` | `DailyLogInput` | `DailyLog`. Replaces the full record. |
| GET `/ai-analysis/weekly/latest` | None | `Analysis`. 404 until there is a saved analysis. |
| POST `/ai-analysis/weekly` | JSON `{}` | `Analysis`. Generates and saves the result. |

- `WorkoutInput` has `date, workoutType, status, notes, exercises`. Exercises have `exerciseName, orderIndex, sets`. Sets have `setNumber, weightKg, reps, rir, warmup`. The response adds an ID to the workout, exercises and sets and adds `createdAt, updatedAt` to the workout. Dashboard latest workout omits exercises. Status values are `PLANNED`, `COMPLETED`, and `MISSED`. Rest uses workout type `REST`.
- `Measurement` adds `id, createdAt` to the create body. Weight is required. Waist and body fat can be null.
- `DailyLogInput` has `sleepMinutes, steps, energy, painNotes, recoveryNotes, estimatedCalories, estimatedProteinGrams`, all nullable. `DailyLog` adds `id, date, createdAt, updatedAt`. Energy values are `VERY_LOW`, `LOW`, `AVERAGE`, `HIGH`, and `VERY_HIGH`.
- `Analysis` has `summary, knownFacts, interpretation, strengths, concerns, recommendations, dataGaps, generatedAt`. The summary is a string, the section lists contain strings, and the timestamp is an instant.
- JSON errors may include `timestamp, status, error, message, fieldErrors`. Expected absence uses 404 only on the endpoints listed above.
