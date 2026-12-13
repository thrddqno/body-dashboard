# Today v2 verification

Branch: feat/today-v2. Existing routes, backend contracts and stored records preserved.

## Changes

A: Next up replaces Latest AI observation, leads the desktop rail and follows the session on phones. Three recommendations remain AI text; independent recorded-gap actions use explicit backend-message mappings. Scheduled-session actions use current plans and workout records. Loading, absent, failed, prior-week and confirmed-newer-record states are supported.

B: Today recent sessions and week strip share presentation statuses. Past PLANNED training is Missed; rest is Rest. Counts are never reconstructed. Sleep/steps explicitly say Days logged unavailable.

C: React PDF is click-loaded with embedded static Noto Sans TTFs, font fallback, local paired Free Exercise DB photos, light phone pages, cover/order and exercise pages. Session-plan text was removed after visual review found mostly empty continuation pages.

D: Guidance additions and explicit aliases share one registry. All 35 distinct persisted plan/history names were read from PostgreSQL on 2026-12-13 and resolve. General guidance contains no prescribed reps, loads or rest.

## API fields and limits

Used analysis summary, recommendations, dataGaps, generatedAt; dashboard today.date, today.dailyLog, body.recentMetrics, training.latestWorkout; records createdAt/updatedAt; training plan title/date/workoutType; workouts id/date/status/workoutType; weekly recovery averages.

Missing: logged-day counts, snapshot-linked readiness verdict, structured analysis period, a complete dataset modification watermark, recommendation-to-gap relationships and an energy-specific gap. No inferred counts, invented fields or speculative recommendation buttons. Unknown gaps stay text. Previous-week uses generatedAt in Asia/Manila and backend today.date, not an inferred fitness period. Freshness is limited to exposed recent records.

## Checks

153 tests passed, 16 files. Lint passed. Production TypeScript/build passed. Git diff whitespace check passed. Real TTF/photo rendering and built-in-font fallback tested. Database fixture covers all 35 names.

Chromium matrix: 360, 390, 1440 px, light/dark, populated/no-analysis/failed/stale responses. 24 cases, keyboard focus and overflow checks. Synthetic API fixtures do not write stored data. Screenshots are beside this report. Browser script is frontend/tests/today_v2_browser.py.

Downloaded PDF opened with Poppler, all pages rendered and inspected: normal fixture 7 pages; eight-exercise fixture 9 pages. No clipping/footer overlap found. All eight stress exercises have paired photos; unsupported synthetic exercises in the normal fixture correctly show no guidance/images. Long instructions have a separate pagination test. Larger arbitrary guides may continue onto additional pages.

Token contrast ratios: ink/surface 15.50 light, 14.60 dark; muted/raised surface 5.58 light, 6.56 dark; primary button 6.77 light, 7.29 dark. These pairs pass AA. This is not a full accessibility audit.

## Bundle

Starting working-tree build already contained React PDF: initial index 499.08 kB raw /158.82 kB gzip; lazy export 8025.79/5041.55 kB.
Final: initial index 499.86/158.99 kB; lazy export 8025.75/5041.54 kB.
Delta: initial +0.78/+0.17 kB; lazy -0.04/-0.01 kB. Renderer/fonts/photos remain deferred until click. The export chunk remains large. Build retains third-party annotation and large-chunk warnings; npm reported the existing jsdom/Node engine mismatch.

Running Docker deployment was not refreshed. No real analysis was generated during verification. Complete freshness and readiness cannot be verified with this API.
