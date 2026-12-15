# Style Audit (2026-12-15)

Scope: visual styling (frontend) and code style/conventions (frontend and backend), checked against
`AGENTS.md` and `frontend/docs/design/DESIGN.md`. Items already tracked in `backend/docs/AUDIT.md`
are not repeated here.

Status: **Fixed** = done in the audit fix pass; **Open** = still to do (phase in brackets).

## Summary

| Area | Verdict |
|---|---|
| Backend layering | Good. Controllers are thin and no JPA entity is returned from any endpoint. |
| Backend style | Inconsistent. Tabs and spaces are mixed, there are wildcard and inline fully qualified imports, and no formatter is configured. |
| Frontend type safety | Good. No `any`, no `@ts-ignore`, and all REST calls go through one `apiRequest` wrapper. |
| Frontend layering | Weak. Several business rules (week status, trends, gap mapping, freshness, last performance) run in the browser. |
| Visual tokens | Palette matches DESIGN.md exactly. Spacing, radius and type scales drift: 103 of 249 spacing values are off the documented scale. |
| Accessibility | Mostly good: global focus ring, text-labelled statuses, AA text contrast. Some tap targets and font sizes break DESIGN.md rules. |

## P1: Real defects

| # | Finding | Location | Status |
|---|---|---|---|
| 1 | Every `IllegalStateException` was mapped to `409` and returned its internal message (for example "Stored training plan is invalid"). | `GlobalExceptionHandler` | **Fixed**: a dedicated `WorkoutCompletedException` returns 409; any other `IllegalStateException` returns a generic 500 and is logged. |
| 2 | MCP chose what to disclose by matching an exception message string. | `RecordMcpTools` | **Fixed**: catches `WorkoutCompletedException`. |
| 3 | The readiness verdict used different inputs in `/api/analytics/weekly` (in-week weight, calendar-week sleep) and in the AI context (exact 7-day weight, rolling sleep). | `WeeklyAnalyticsService`, `AnalysisContextBuilder` | **Fixed**: single `ReadinessDecisionService.decideForWeek(...)`. |
| 4 | A duplicate body-metric date returned `400`, and connector errors used an ad-hoc `Map` body instead of `ApiError`. | `GlobalExceptionHandler` | **Fixed**: both now return `409`/`422` with an `ApiError` body (the unused `code` field was dropped). |
| 5 | Body metrics silently returned all records when only one of `from`/`to` was given. Body metrics and daily logs did not reject reversed ranges. `WorkoutController` lacked `@DateTimeFormat`. | controllers and services | **Fixed**: shared `DateRanges.requireValid`, which returns 400. |
| 6 | Mobile tap targets were under 44px: `.next-up .button` (30px, which won over the mobile override on specificity) and `.next-up-info` (about 21px). | `index.css` | **Fixed** |
| 7 | Under reduced motion, the infinite spinner still looped. | `index.css` | **Fixed** (`animation-iteration-count: 1`) |
| 8 | The MCP range check (366 days) was duplicated, with different messages. | `RecordMcpTools`, `WorkoutMcpTools` | **Fixed**: `McpToolSupport.requireBoundedRange`. |

## P2: Frontend business rules (AGENTS.md: the frontend must not reconstruct statistics)

| Finding | Location | Status |
|---|---|---|
| Week status rule (`scheduledStatus`), plus 7 plan requests and a workouts request to rebuild the week | `features/workouts.ts`, `TodayPage.tsx` WeekStrip | **Fixed** [2] |
| 7-day sleep/steps/weight/calorie series assembled client-side | `TodayPage.tsx` WeeklyTrends | **Fixed** [2] |
| Hardcoded "Days logged unavailable" text, because the API has no days-logged count | `TodayPage.tsx` | **Fixed** [2] |
| Gap messages mapped to routes by exact backend text | `next-up/model.ts` | **Fixed** [2] |
| Analysis freshness uses a hardcoded `Asia/Manila` zone and parses offset-less timestamps in the browser | `next-up/model.ts` | **Fixed** [2] |
| Last-performance lookup scans every workout (the editor loads all workouts) | `features/workouts.ts`, `WorkoutEditor.tsx` | **Fixed** [2] |

## P2: Tooling and formatting

| Finding | Status |
|---|---|
| No formatter. Backend: tabs in most files, 4 spaces in 14 files, both in some; wildcard imports; inline FQNs; unbraced one-line `if`s. | Open [3] |
| Frontend: no Prettier or `.editorconfig`; quote style mixed in data files and config. | Open [3] |
| `eslint-plugin-react-hooks` pinned to `"latest"`; ESLint not type-aware; `noUncheckedIndexedAccess` off. | Open [3] |
| No CI workflow. | Not planned (out of scope) |

## P3: Backend conventions

| Finding | Status |
|---|---|
| Week boundary computed 4 times; minutes→hours 4 times. | **Fixed**: `WeekRange`, `Units` |
| Dead code: `summarizeCurrentWeek`, `summarizeCurrentSevenDayWindow`, `countByDateBetweenAndStatus`, `WorkoutExercise.setSets/removeAllSets`, `Workout.setExercises`. | **Fixed** (removed) |
| Response mapping copy-pasted (`BodyMetric`, `DailyLog` in their services and in `DashboardService`). | Open [4] |
| `nullSafe` helper copied 4 times. | Open [4] |
| Hardcoded `Asia/Manila` in `WorkoutAutoResolveService`, while `ClockConfig` uses the system zone. | **Fixed** [2] |
| `ConnectorSettings.Update/View/Check` API types live in a service package. | Open [4] |
| Connector limits validated twice (annotations and by hand). | Open [4] |
| Empty marker interface `AiInterpretationProvider`; `AiCoachService` only used by its test. | Open [4] |
| `config/WorkoutAutoResolveJob` is a job, not config; `config/FitnessGoals` holds personal values. | Open [4] (move the job) |
| Mixed `LocalDateTime`/`Instant` timestamps; `Optional` used as record components. | Documented; not changed (wide churn, low payoff) |
| Test naming mixes `*Test` and `*Tests`; 15 full `@SpringBootTest` classes. | Documented |
| Personal training-plan seed data inside schema migrations V5/V7/V8. | Documented; applied migrations must not change |

## P3: Frontend conventions

| Finding | Status |
|---|---|
| No `hooks/` or `types/` folder; hooks are under `utils/` and features; settings API types live outside `api/contracts.ts`. | Open [5] |
| Loose `features/*.ts` files; the test name `today-status.test.ts` doesn't match what it tests. | Open [5] |
| `TodayPage.tsx` holds about 10 components. | Open [5] |
| REST check (`trim().toUpperCase() === 'REST'`) repeated 6 times and inconsistent elsewhere. | Open [5] |
| Three different exercise-name normalizers. | Open [5] |
| `Intl.DateTimeFormat` built outside `utils/format.ts`. | Open [5] |
| Cache invalidation uses raw string keys. | Open [5] |
| Non-null assertions in `SessionGuide.tsx` and `WorkoutEditor.tsx`. | Open [5] |
| Unused `@/` alias in `vite.config.ts`. | Open [5] |

## P3: Visual styling (`frontend/src/index.css`)

| Finding | Status |
|---|---|
| 103 off-scale spacing values (3, 5, 6, 7, 9, 10, 11, 13, 19, 21, 23px…) against DESIGN.md's 4/8/12/16/20/24/36 scale. | Open [6] |
| 13 hardcoded radii (4, 5, 8, 9, 10px) instead of `--radius`/`--control-radius`. | Open [6] |
| About 12 font weights (630, 650, 667, 670, 680, 750…) and 7 letter-spacing variants; no type tokens. | Open [6] |
| 10px text in 4 places (DESIGN.md floor is 11–12px). | Open [6] |
| Interactive `.week-day` and `.exercise-list li button` bordered with `--line` (1.37:1) instead of `--control-line`. | Open [6] |
| `--ui-font` leads with `"Inter"`, which is never loaded (DESIGN.md: system stack). | Open [6] |
| Dead CSS (`.analysis-pending`, `.observation-copy`); classes used in TSX with no rule. | Open [6] |
| Breakpoints 1080/900/768/767/400; the 767 block is split in three. | Open [6] |
| Session-guide PDF palette (`SessionGuide.tsx`) doesn't match the tokens (copper `#ae602d` vs accent `#8b442a`). | Open [6] |
| Tailwind `@theme` mapping defined but no utility is used. | Documented (kept; harmless) |
| DESIGN.md says five destinations; the app has six (Settings). | Open [6] (doc update) |
