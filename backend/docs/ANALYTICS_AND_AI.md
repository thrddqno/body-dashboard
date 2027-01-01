# Analytics And AI

Deterministic Java code calculates facts. AI receives structured facts and may interpret them; it is not a calculator or source of truth.

## Time Windows

| Function | Window |
|---|---|
| Dashboard workout counts | Current Monday through Sunday, inclusive |
| Weekly analytics | Current Monday through Sunday, inclusive |
| AI recovery facts | Current Monday through today, inclusive. The saved facts name the days |
| AI recent context | 7 newest daily logs and 5 newest workouts |

The injected clock uses `body-dashboard.time-zone` (`APP_TIMEZONE`, default `Asia/Manila`); the midnight auto-resolve job uses the same zone. Record `createdAt`/`updatedAt` timestamps use the JVM default zone, so set `TZ` to the same value (Docker Compose does). Future-dated records are accepted and can enter current-week or recent-record results.

## Body Calculations

- Weekly latest weight: chronologically last measurement in the week.
- Weekly weight change: `last weekly weight - first weekly weight`; absent with fewer than two measurements.
- AI latest weight: latest measurement across all dates.
- AI 7/30-day change: `latest - value on exact latestDate - N days`; no nearest-date substitution.
- Seven-day moving average: each measurement's average over available measurements in `[date-6, date]`, rounded to 2 decimals. It exists internally but is not in the public weekly response.

## Recovery Calculations

- Sleep and steps independently ignore null values; missing values are not zero.
- Average sleep minutes is rounded to 2 decimals. Public weekly output converts it to hours and rounds to 1 decimal.
- Average steps rounds half-up to a whole integer.
- Energy analytics count days with a non-null energy report; no score is calculated.

- Sleep timing averages wake times as clock times, because each one is on its own log's date. Missing nights are counted, not guessed.

## Habits

`HabitService` compares the 7 days up to a date with the 7 days before them. No score, and no AI.

| Habit | Active when | A day counts as data with |
|---|---|---|
| `LATE_BEDTIME` | Bedtime more than 60 minutes past the target on 3 or more nights | `sleepStart` and a target |
| `IRREGULAR_WAKE` | Wake time more than 60 minutes from the target, early or late, on 3 or more days | `wakeTime` and a target |
| `SHORT_SLEEP` | Under 6 hours on 2 nights in a row | `sleepMinutes` |
| `LOW_STEPS` | Steps below the target on 4 or more days | `steps` and a target |
| `MISSED_WORKOUTS` | 2 or more scheduled workouts missed and not made up in their Monday–Sunday week | A scheduled workout that is done or missed |

- Exactly 60 minutes is not late. Targets are those that applied on each day.
- A day without data is unknown. Fewer than 4 days with data gives `NOT_ENOUGH_DATA`. `SHORT_SLEEP` needs only two neighbouring nights, and `MISSED_WORKOUTS` one scheduled day.
- Today's steps below the target are unknown until the day is over.
- Trend: `NEW`, `CONTINUING`, `RESOLVED`, or `IMPROVING` when still active with fewer flagged days and a smaller share of the recorded ones. `UNKNOWN` when either week has not enough data, and `null` when neither week has the habit.
- The weekly AI analysis does not use habits. Assistants read them through `get_habit_flags`.

## Workout Calculations

```text
set volume       = weightKg * reps
workout volume   = sum(all set volumes)
adherence        = completed * 100 / (completed + missed)
```

- `PLANNED` workouts are excluded from adherence. No completed/missed outcomes means `null` adherence.
- Only completed workouts appear in weekly volume and all-time personal records.
- Warm-up sets are included in volume and PRs.
- Exercise names group by exact case-sensitive text.
- PR facts include highest weight (reps break ties), best reps at each weight, and highest single exercise-instance volume.
- Weekly public analytics expose only counts/adherence; volume and PR facts feed AI context.

## Readiness Decision

`ReadinessDecisionService.decideForWeek` is the only entry point, used by both `/api/analytics/weekly` and the AI context, so the two always agree. Inputs come from the current Monday–Sunday week:

- weight change: weekly first-to-last weigh-in (absent with fewer than two);
- average sleep: Monday–Sunday sleep minutes converted to hours (1 decimal);
- adherence: weekly completed vs missed.

The AI context still carries the exact-date 7/30-day changes as body facts; they do not drive the verdict.

## Weekly AI Flow

```text
PostgreSQL
  -> deterministic analytics
  -> AnalysisContext + explicit data gaps
  -> sufficiency check
  -> AiProvider
  -> WeeklyAiAnalysisResponse
```

`AnalysisContextBuilder` includes:

- Current-week boundary and all-time latest body facts.
- Sleep, steps, and energy coverage from Monday through today, the same days as on Today.
- Current-week outcomes/volume and all-time PRs.
- Seven recent daily logs: sleep, steps, energy, pain and recovery notes.
- Five recent workouts: date, type, status, and notes.
- Today's date and weekday, and the workouts scheduled in the next seven days without rest days, so advice can name real days.
- Human-readable missing-data statements.

If no weight, recovery average, workout outcome, recent daily log, or recent workout exists, `WeeklyAiAnalysisService` returns deterministic insufficient-data output without calling a provider.

## Providers

| Provider setting | Behavior |
|---|---|
| `none` (default) | In-process no-op result; no external request |
| `openai-compatible` | Bearer-authenticated `POST {baseUrl}/chat/completions` |

OpenAI-compatible requests use the configured model, temperature `0.2`, and JSON-serialized context. The prompt forbids invented data and recalculation. Both this provider and the CLI connectors return the structured fields below.

## A Plan, Not A Report

The answer should take about a minute to read. `AiPrompts` asks for a 1-2 sentence focus, 2-3 actions and at most two reasons,
one strength and one concern, each with a word limit. `AnalysisResult` keeps only the first 3 actions, 2 reasons, 1 strength
and 1 concern, whatever the provider returns. The word limits are only asked for, not enforced. Analyses saved earlier keep their full text.

| Rule in the prompt | Evidence |
|---|---|
| 2-3 actions | Wilson et al. 2015, meta-analysis of 150 reports: 2-3 recommendations changed more than 0, 1, or 4 and more ([doi](https://doi.org/10.1037/a0038295)). |
| "When X, do Y" | If-then plans have a small to medium effect on physical activity ([review](https://pmc.ncbi.nlm.nih.gov/articles/PMC6235272), abstract only). |
| Return at the next planned workout | In a gym study of many programs, a small bonus for returning after a miss was the best one ([Milkman et al. 2021](https://www.hks.harvard.edu/publications/megastudies-improve-impact-applied-behavioural-science), summaries only). |
| A short, easy session counts | One weekly session with few sets can improve beginners' fitness for about 12 weeks ([review](https://pmc.ncbi.nlm.nih.gov/articles/PMC10933173), abstract only). |
| Log one useful thing | Self-monitoring explained the most difference between programs ([Michie et al. 2009](https://pubmed.ncbi.nlm.nih.gov/19916637/), abstract only). |
| Plain words, main point first | Simple wording and putting instructions first help recall ([Kessels 2003](https://pmc.ncbi.nlm.nih.gov/articles/PMC539473), summary only). |

These are averages over groups, mostly from coached programs, not from AI advice.

## Data And Failure Boundaries

- Enabling a remote provider sends fitness facts and free-text pain, recovery, and workout notes outside the application.
- API keys are configuration only and must never be committed.
- Provider base URL must be absolute HTTPS; model/key are required and timeout must be positive.
- Transport/serialization/empty-response errors become a sanitized `503` message.
- Weekly AI output is persisted separately for later display and cannot modify factual records. No automatic retention policy is currently configured.

`DashboardAiInterpretationService` and its dashboard-specific context/DTO/provider method exist and are tested, but no controller exposes that path. The active HTTP AI feature is weekly analysis.
