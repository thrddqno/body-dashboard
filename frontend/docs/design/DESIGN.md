# Body Dashboard design guide

## Colors

The look is copper clay (claymorphism): soft, rounded shapes on terracotta-tinted paper in light mode and dark cocoa in dark mode. The first visit follows the operating-system theme. The theme button stores an explicit preference when used. CSS custom properties in [index.css](../../src/index.css) own the palette and map into Tailwind through `@theme inline`.

| Token            | Light       | Dark        | Role                                              |
| ---------------- | ----------- | ----------- | ------------------------------------------------- |
| `canvas`         | `#f3e6da`   | `#17110d`   | Page canvas and field interiors                   |
| `surface`        | `#fdf6ee`   | `#261c16`   | Panels, lists and navigation                      |
| `surface-raised` | `#f0dfd0`   | `#33261e`   | Neutral chips and hover surfaces                  |
| `well`           | `#f0dfd0`   | `#120d0a`   | The groove behind tabs and segments               |
| `knob`           | `#fdf6ee`   | `#3d2e24`   | The chosen tab in a groove, and secondary buttons |
| `line`           | `#e4d0bf`   | `#45352a`   | Dividers                                          |
| `control-line`   | `#8e7360`   | `#967d6c`   | Field boundaries, at least 3:1                    |
| `ink`            | `#2b1d15`   | `#f6ebe1`   | Primary text                                      |
| `muted`          | `#574231`   | `#d0bdae`   | Labels, metadata and secondary text               |
| `accent`         | `#8f4327`   | `#e8986a`   | Primary action, focus, selection and key emphasis |
| `accent-hover`   | `#73321b`   | `#f3b08a`   | Primary hover                                     |
| `on-accent`      | `#fff9ee`   | `#1f120a`   | Text on filled copper                             |
| `accent-soft`    | `#f6d9c5`   | `#472c1d`   | Selected controls and AI label                    |
| `success`        | `#3a5e42`   | `#abc9a3`   | Completed and recorded statuses                   |
| `success-soft`   | `#dfead8`   | `#2b3a2b`   | Behind success                                    |
| `amber`          | `#75480f`   | `#ebc079`   | Missed sessions and error feedback                |
| `amber-soft`     | `#f8e2b8`   | `#46351b`   | Behind amber                                      |
| `overlay`        | `#1c140f99` | `#0a0705c4` | Modal scrim                                       |

`ink` and `muted` text is at least 7:1 on every surface, including `accent-soft`. Copper, green and amber text is at least 4.5:1. Android widgets repeat these colors in `res/values/colors.xml` and `res/values-night/colors.xml`, so change them together. Only the widget background differs: like Nothing OS widgets, it is the phone's own neutral color at lightness 93 in light mode and 10 in dark mode (`res/color-v31`, `res/color-night-v31`), and plain gray before Android 12. The PDF guide and the share pictures keep their own fixed paper colors.

### Clay

Depth comes from shadow tokens, never from borders or gradients. Each has its own light and dark value.

| Token              | Use                                                                      |
| ------------------ | ------------------------------------------------------------------------ |
| `--shadow-card`    | Panels, lists, heroes, sheets and menus                                  |
| `--shadow-control` | Anything raised that you tap: secondary buttons, choices, the chosen tab |
| `--shadow-fill`    | Filled copper                                                            |
| `--shadow-pressed` | While pressed, and switches                                              |
| `--shadow-well`    | Fields and grooves                                                       |
| `--shadow-float`   | The phone tabs and bottom sheets                                         |

Fields also keep a `control-line` border, because a shadow alone is too faint to mark where to type.

Always label statuses in text. The focus ring is `--focus-ring`, 3px of copper with a 3px offset.

## Type and spacing

Use the system sans stack for controls, tables and body text. `--display-font` is a rounded face where the device has one and the system sans elsewhere, always at `--fw-display` (800), for page titles, workout titles and key numbers. No font is downloaded. Text inherits tabular numerals. Page titles use `--fs-page`: 32–44px on desktop, 30px on phones. Panel headings use 16px, prose 15px, controls and table text 13–15px. Nothing is smaller than 12px. Limit prose to 70 characters per line and allow wrapping on names and notes.

Space items with `--space-1` to `--space-9`, named in steps of 4px. `--gap` separates grid items: 20px on desktop and 12px on phones. Layout has no decorative motion. Disable movement in overlays and notifications for reduced-motion preferences.

## Tiles, comparisons and heat maps

`components/tiles.tsx` owns the one tile grid: two columns on a phone, four on wider screens. The first thing to read is the `lead` tile, twice as wide and on `accent-soft`. Tiles hold one number each. Settings, routines and tables stay lists.

- **Comparing:** `Compared` says it in words with an arrow, such as "Up from 6.8 h last week". It never uses green or red, because a lower weight or fewer steps can be good or bad. Bars only repeat the words. Averages say how many days were logged.
- **Drilling down:** a measurement tile opens its trend, a day in a heat map opens that day, and a month in Training year opens History for that month (`/training/history?month=2026-12`).
- **Heat maps:** `HeatMap` draws one square per day. It is one keyboard stop: arrow keys move by a day or a week, Home and End go to the ends. The chosen day is always written out below it. Sleep and steps use fixed steps of color (`features/progress/recovery.ts`), which are not targets.
- **Feedback:** bars grow once, tiles squish when pressed, and the phone vibrates briefly when a set is logged or a workout is saved. Vibration is never the only sign.

## Layout and navigation

The desktop sidebar takes 208px at 1280px and 1440px and collapses to 72px. It keeps all eight destinations (Today, Workouts, Routines, Training year, Measurements, Daily log, AI analysis, Settings) visible while preserving the full vertical space for charts, tables and workout entry. Its collapsed mode makes room for wider tables. Quick actions opens from the sidebar or Ctrl/Cmd+K and takes users to destinations or today’s workout editor. Page headers start with context, followed by one title, an optional date or description and one main action. Today puts its primary action inside the date-specific training panel.

Today is the same page for every kind of day. Only the words and the color of the main card change: copper for a planned or rest day, amber for a missed one and green for a finished one. From 768px the order is week, main card beside the check-in, the plan, then weight, bedtime and steps. On a phone it is week, main card, plan, check-in, weight beside steps, then bedtime. `DayCard` has the places every state fills: label, a headline of two lines, one line of facts, figure, details, main button, other buttons and a footer. The headline comes from the schedule and the logs, never from the AI, so it cannot disagree with the plan. On a phone the main button comes before the details, in the page's order too. The check-in's bars always end at 10 hours and 10,000 steps. A missed day asks what got in the way with amber choices that save on a tap, and never asks twice. An activity outside the gym takes the place of Rest in the week strip, with a pulse icon, and is listed in the main card; on a gym day the workout keeps the strip. The trends stop at the selected day. Up next shows the latest AI plan, the same on every day, and has the only AI badge beside Going well. Without an AI it names the next workout of the schedule. AI analysis is a bento block: CSS grid places tiles of different sizes, and flexbox lines up what is inside each one.

Workout entry keeps the exercise list beside its set table. The daily log uses three columns for the three field groups. Measurements stack the chart and history below the three latest-value tiles.

### Phone layout

At 767px and below the layout is its own design, shared by the browser and the Android app. Desktop never uses these rules.

- **Navigation:** Today, Training, a round copper button, Progress and You. The button is in the middle, as the create button is in social apps, and is the only copper thing in the tabs. It opens today's workout on its preview, where another one can be chosen before the timer starts. While a workout is unfinished it shows a play icon and returns to it. It has no menu, because the check-in is already on Today. Every other screen has a back button, which returns to where you were, or to its parent when a widget or notification opened it. The tabs hide while logging a workout and while the keyboard is open.
- **Loop:** see today's workout, start it, log one set at a time, finish, then find it in History. Leaving halfway keeps it in the bar above the tabs, like a music player.
- **Today:** see above. The main button is the first thing under the headline, within reach before the exercises.
- **Logging:** one exercise at a time, filled in from last time, with steppers and one Log set button. Each set is stored on the phone before "Saved on this phone" appears. Finish turns the draft into a record.
- **Live workout (app only):** a silent notification and a bar directly above the bottom nav bar, both with the exercise drawing, workout type, current set, progress and Stop. The set comes before the exercise name, which can be cut off. Stop opens the Finish step and never discards sets. The logging screen also shows over the lock screen.
- **Home screen widgets (app only):** Today's workout (2 × 1), Daily checklist (4 × 1) and Training week (4 × 2). They use the app's day marks and serif titles on the same background as Nothing OS widgets, and follow the phone's light or dark setting. They never show measurements.
- **Done (app only):** kg lifted, sets, exercises and new records, then Add photo and Share workout. Add photo opens a full-screen camera with the gallery bottom left, the shutter in the middle and switch camera bottom right.
- **Share screen (app only):** `ShareScreen` is full screen and dark in both themes, so the picture stands out. Cards are swiped, tapped or focused into the middle. Four or five tools sit in one row below them and Share is the one large button. `ShareCards` in the same file is the version without a photo: No background and Save. Today shares the day and the week; Training, Year shares the month, the year and the records.
- **Share cards (app only):** 1080 × 1920, drawn by `local/card.ts` for both the preview and the shared image, always in the same colors. One idea per card, in heavy left-aligned sans type, with the date at the top and volume, sets and time at the bottom (exercises when there is no time). Stats and Record use the photo, or copper without one; their text goes to whichever half covers less of the faces, and Text up or down overrides it. Muscles is on copper, List on paper, and No photo is a poster. No background gives a transparent PNG of the text alone, to place over a photo in a story. Muscles are colored by sets: one for an exercise's main muscle, half for its others, compared with that workout's hardest worked muscle. Never put body weight on a card.
- **Day, week, month, year and record cards (app only):** drawn with the same `local/pen.ts` as the workout cards. Each has a copper poster and a more detailed card, on paper for everything but the day. A day has the photo with everything recorded over it (its own, or its workout's), the My day tiles, the steps, and a summary on paper. It shows only what was recorded, names what was not below the card, and never calls a missed workout done. Every card has a No background version; paper cards get a dark see-through panel there, because small text cannot be read straight over a photo.
- **I lifted (app only):** says what the kg lifted weighs as much as, for a workout, week, month or year. `local/lifted.ts` has the typical weights and picks something that fits 2 to 9 times. The drawings in `local/things/` are our own: seven flat copper tones, light from the top left, a dark outline, standing on platforms. New ones follow the same style, never cartoons.
- **Routines (phone and PC):** `/routines` shows the week, then the routines. A weekday is a `choice` row that saves at once and starts today; past days keep their plan. The editor saves only with Save routine and asks before leaving with changes. Its body drawing colors the muscles the routine works. Order changes with Move up and Move down, not dragging.
- **Exercise list (phone and PC):** `ExercisePicker` is the only way to add exercises, in routines and in workouts. Your own names come first and are never renamed to the list's name. Tapping a row chooses it; tapping its drawing shows the moving drawing, muscles and how to do it. A name that is not listed can be typed and used.
- **Sets and reps:** a large stepper for sets and one tap for reps, starting from last time or 3 sets of 8 to 12. Rest and notes stay hidden until added.
- **Training year (phone and PC):** one square per day, a column per week from Monday, in one copper scale of four steps against the best day in view. The phone opens at today and scrolls sideways so squares stay tappable; the arrows step through training days. Month by month is the table view.
- **Month recap (app only):** on the last day of a month and the seven days after, Today offers that month's squares as a picture, on paper or without a background. The Training year offers any month. Drawn by `local/monthCard.ts`; it never shows body weight.
- **History (app only):** All or Photos, with photo, sets, kg and new records.
- **Settings:** More is the hub, in groups: Your records, Your PC (Connections in a browser), Preferences, Privacy and About. Each screen passes plain data to `features/settings/SettingsList.tsx`, which draws the rows: `link`, `info`, `toggle`, `time`, `choice` (options in a sheet), `edit` (a form in a sheet) and `action`. Add a setting by adding one item. The app's own screens are in `local/settings/`. Goals are read-only because the server's private configuration owns them.
- **Forms:** use `Choices` when all the answers fit in view. Energy adds `choices-scale`: five rising bars, filled up to the chosen one, with its name below. It is not a slider, because scrolling would move one and it cannot show that nothing was chosen. Tapping the chosen bar clears it. The save button sits on a solid bar above the tabs or keyboard. Desktop keeps selects.
- **Messages** appear above the tabs and any save bar, so they never block Back or Save.
- **Corners, on every width:** `--control-radius` 16px, `--radius-md` 20px, `--radius` 28px and `--radius-lg` 32px. Do not add others.
- **Shape and type:** 28px panels, the `--cookie` shape for finished things, and the display font for titles and key numbers. Touch targets are at least 48px.
- **Motion:** `--spring` moves shape and position only, never color or opacity, and stops with reduced motion. Everything you tap squishes to `--press-scale` on every width. New screens fade in for 160ms.
- **Exercise figures:** transparent drawings on a copper `--cookie`, on the hero and the logging screen. They are decoration, so exercises without one show nothing. They play four reps and stop. `exercises/catalog.ts` finds the drawing for a name, from the downloaded list or the few in the repository; the source and terms are in `docs/licenses/repdb.md`, and More carries the required credit.
- **Imported numbers:** a daily log field filled from Mi Fitness says **From Mi Fitness** under it until the value is changed. Imported numbers alone do not stop the daily log reminder.
- **Sheets** cover the tabs and return focus to what opened them. Tables scroll inside their own container.

## Shared components and forms

`PageHeader`, `Panel`, `Loading`, `Empty`, `ErrorState` and `NotFound` set the page rhythm. The `ui.tsx` controls use locally maintained shadcn/ui composition patterns with Radix, native form elements and semantic CSS. This includes buttons, inputs, labels, selects, segmented tabs, collapsibles, tooltips, badges, skeleton loading and tables. The measurement flow shares one form between a Radix dialog and a Vaul drawer.

Every input has a visible label or column header and an accessible name. Errors sit by the field and attach through `aria-describedby`. Workout set inputs expose decimal or numeric keyboards. Tab follows the table cells, and Enter moves to the next entry cell. Set editing stays inline. Mobile set controls and primary actions are at least 44px tall. Empty optional fields submit as null. Actual zero values remain visible. Writes retain their payload for explicit retry and notify through Sonner. Inline retry remains within the form or focus-trapped overlay. Toasts announce updates without interrupting form input. Alt+T moves focus into the toast actions. Tab stays within the focused notification list and Escape dismisses it and returns focus.

## Charts and coaching

Charts draw one metric at a time. They show a date range, units, a brief summary and an expandable data table. A missing day is a gap in the weekly plot. Recharts animating lines and tooltips are disabled. Sleep minutes convert to hours solely for display and entry. No aggregates are computed for charts in React. The calorie reference line uses the backend target.

The AI analysis page leads with **Focus this week**, the first sentence of the summary on solid copper. The recorded facts sit beside it as tiles, read from the saved snapshot by `features/analysis/text.ts`; a fact it does not know is listed as text. Then come the numbered actions, one tile each, and **Why**, **Going well** and **Watch out for**. Everything the AI wrote has an AI label. The timestamp identifies the saved analysis. Data gaps come last. AI Markdown supports basic text formatting without rendering embedded HTML, remote images or hyperlinks.

## Library choices

- **Added TanStack Query** for signal cancellation, cached reads, targeted invalidation and limited query retries. Mutations retry only on user action. [TanStack Query documentation](https://tanstack.com/query/latest/docs/framework/react/guides/mutations)
- **Added Radix UI** as the single primitive foundation. The shadcn/ui component pattern keeps source local and lets the app own styles and focus treatment. [shadcn/ui for Vite](https://ui.shadcn.com/docs/installation/vite) · [Radix Primitives](https://www.radix-ui.com/primitives/docs/overview/getting-started)
- **Added Sonner** for save messages and actionable request failures. [Sonner toast API](https://sonner.emilkowal.ski/toast)
- **Added Vaul** for the mobile measurement sheet. Desktop uses Radix Dialog. [Vaul drawer API](https://vaul.emilkowal.ski/api)
- **Added cmdk** for the optional desktop command palette. The menu uses the same Radix dialog foundation. [cmdk documentation](https://github.com/dip/cmdk#use)
- **Kept React, React Router, Vite, Tailwind CSS, Recharts, Lucide, React Markdown and Vitest**. The rebuild no longer needs `html-to-image`. Same-major security updates refreshed the existing lockfile. [Recharts LineChart](https://recharts.github.io/en-US/api/LineChart/)
- **Skipped Base UI and NumberFlow**. Radix supplies the primitive layer. Stable headline values support quick reading and avoid motion on data changes. Beautiful UI, RareUI, Magic UI, Aceternity UI and 21st.dev were considered as references. No catalog package is installed.

## REST coverage and known gaps

See the [endpoint inventory](../IMPLEMENTATION_PLAN.md) for exact request and response shapes.

- Workout history and details have set records but no volume field. The history shows **Unavailable**. Previous per-exercise numbers come from the latest prior completed workout with matching exercise records.
- Measurement endpoints return individual records. They do not return per-measurement deltas. The latest body value for each tile uses its actual measurement date, including when the newest weigh-in omitted that field. The weekly weight change is available separately in the analytics response.
- The schedule has no weekly REST listing or historical version. Today fetches seven date plans. The week strip can mark a past scheduled session with no record as **Missed**. The weekly counts and adherence follow recorded workout statuses from the backend. Thus the strip can show a schedule miss without a matching recorded miss in the summary or history.
- The workout page API lacks status and type filter parameters. Unfiltered history uses its zero-based server pages. Filtered history uses the existing all-workouts read and paginates the matching records in the browser.
- Completed workout details cannot be edited using `PUT`. Status updates have their own `PATCH` endpoint. The backend preserves status on a detail edit.
- The service has no idempotency key for workout creation. Automatic write retries are disabled. If the connection drops after submission, history can confirm whether the record arrived before a manual retry.

## Verification commands

Run `npm run test:run`, `npm run lint`, `npm run typecheck` and `npm run build` in `frontend`. To repeat browser coverage, run `npm run preview -- --host 127.0.0.1 --port 4179 --strictPort` and run the smoke test with Python Playwright.

```sh
python -m playwright install chromium
python tests/browser_smoke.py
```

All API calls in the smoke test are intercepted. The test accepts `BODY_DASHBOARD_TEST_URL` for a different preview address, `BODY_DASHBOARD_TEST_CHROMIUM` for a system executable, `BODY_DASHBOARD_TEST_SCREENSHOTS` for screenshot output, and `BODY_DASHBOARD_TEST_AXE` for the path to an optional axe-core browser script.

## Sleep time helper and Today navigation

Daily log offers Duration or Start and end times. The selected date is the wake date.
Earlier end times cross midnight. Only elapsed minutes are saved. Reopening an entry
uses its saved duration. Native time inputs provide phone clock controls. Today links
to the default daily log and retains an already-open day's form when its date matches.

## Downloadable session guide

Today places an outlined Download guide beside Start workout, with 44px controls
and a full-width stacked layout on narrow phones. Preparing disables duplicate clicks.
Sonner reports completion and offers Retry after failure.

The @react-pdf/renderer exporter loads on demand from the download button. It uses
React PDF components and StyleSheet flex layouts, with selectable text on 324 × 576 pt warm
light pages, with copper accents, a cover listing exercise order, and individual
exercise pages. Long content uses continuation pages. Each page has session, date
and page count. Set prescriptions preserve ranges. Plan blocks contain available
API reps, RIR, rest and notes. Training plans provide no load or previous-session values.

Typed guidance lives in features/session-guide/exerciseGuidance.ts, keyed by
normalized name, with muscles, setup, steps, avoid and optional image.
Unknown exercises display No guidance available yet.

Add owned images as public/exercises/<exercise-slug>.webp, .png or .jpg.
Use lowercase hyphen-separated names, a 4:3 aspect ratio and files under 150 KB.
Images are embedded at build time and require a rebuild after additions.
Missing images have no reserved slot. Static Noto Sans Regular and Bold TTF fonts
live under src/assets/fonts, with their OFL license in docs/licenses. Fonts and
photos are inlined as data URLs in the lazy export bundle, so generation needs
no external requests or runtime font URL loading. The renderer embeds font subsets
and preserves selectable text. No HTML screenshots or canvas rasterization are used.
Pagination wraps long content automatically, with fixed session/date/page footers.
Keep line height off the Page style: inherited numeric line height can be repeatedly
resolved during pagination and hide smaller footer text in the current renderer.

### Supplied PDF visual reference

The downloaded guide now follows the supplied todays-session-upper-b-guide.pdf:
a full copper cover band, large title, numbered order rows with right-aligned
set prescriptions, muscle pills, set badges, paired START/END photos, and marked
instruction lists. The export layout follows this reference. Its fixed light palette comes from
`utils/palette.ts` and is the original journal paper, independent of the active app theme. Guidance text and photos were extracted from the user-supplied
reference. Its photo attribution is free-exercise-db, public domain, Unlicense.

Guidance entries may include image, endImage and photoLabel. The paired assets
use <exercise-slug>-start.jpg and <exercise-slug>-end.jpg. They remain embedded
in the lazy export bundle so guide generation needs no image requests.

### Real-photo exercise coverage

PDFs use the typed exerciseImages registry for all 35 exercise labels found in
stored training plans and workout history. Real start/end photos from
https://github.com/yuhonas/free-exercise-db are bundled under
public/exercises/photos with the source Unlicense in docs/licenses.

Explicit aliases preserve equipment and attachment differences. Where an exact
photo is unavailable, captions identify the reference variant. Wide cable rows
use a narrower photographed grip. Hip Thrust Machine uses a barbell hip-thrust
reference and says machine setup differs. Supported Split Squat uses a lunge
stance reference and says stationary hand support is absent. The historical
Incline Dumbbell Press (Machine) label uses a machine incline press reference.

Photos preserve their aspect ratios and load with the PDF export module.
The PDF layout follows the supplied guide. Static mappings never alter workout
records or planned prescriptions. New names require an explicit photo mapping.

## MCP connection page

MCP connection setup is the second Settings tab. Its route is /settings/mcp. The existing MCP transport is proxied at /mcp
during development and Docker hosting.

The page performs a temporary SDK initialization and tools/list discovery, then
terminates the session. Available means the local server responded to that check.
The page never invokes fitness tools. It distinguishes Read-only tools from Writes data tools using server annotations. Server name, version, tool descriptions and
read-only annotations come from the handshake and discovery results. Connection
errors offer a manual retry. Copy controls expose the same-origin server URL and
assistant-specific setup snippets. Browser-style assistant tabs offer Codex,
Claude Code, Claude Desktop, Cursor, VS Code / GitHub Copilot, and other MCP
clients. These are setup instructions, not connected-client status. Existing
configuration files must be merged rather than replaced. Claude Desktop uses
an optional npx mcp-remote bridge and requires Node.js; it is not an app dependency.
Each tab links to its setup documentation. Tabs have rounded top corners, a
copper active edge, and an attached content panel. The tab strip scrolls within
the card on narrow screens; it never widens the page. Existing Radix Tabs provide
arrow-key, Home/End navigation and associated tab panels. Touch targets are at
least 44px high. Hosted clients require a separately
reachable endpoint.

The official @modelcontextprotocol/sdk handles Streamable HTTP, SSE responses,
session headers and cleanup. It loads with the route. MCP_ENABLED is enabled in
the local ignored .env for this installation. Existing read-tool and REST contracts remain unchanged. New write tools reuse validated backend DTOs and services; localhost restrictions continue to apply.

## Your plan

`NextUp` shows the first sentence of the last weekly analysis and all its numbered actions, with an AI label and its age. It says when the analysis is from a previous week or when records changed since. **See why** opens the full analysis. Freshness comes from the backend and is recomputed when the saved analysis is read.

### Today data honesty

The backend dashboard snapshot supplies day status: Done, Missed, Today, Planned, Rest or No plan. The week strip displays those values without changing workout records.
Sleep and steps show the backend sample counts as n/7 days logged.
Analysis facts remain labeled as a saved snapshot, not current measurements.

### React PDF guide v2

The click-loaded exporter uses @react-pdf/renderer with locally embedded static
Noto Sans regular/bold TTFs and paired Free Exercise DB JPEGs. Font/render failures
retry with Helvetica. Phone pages are 324 × 576 pt, always warm light, with a copper
cover, numbered order, progress segments, photos and form sections. Body copy is
at least 11 pt. Overflow continues above reserved session/date/page footers.
Photos are embedded, never hotlinked. Missing mappings reserve no image slot.

### Guidance resolution

One typed guidance registry owns muscles, setup, steps and avoid. Canonical keys
are spaced lowercase names. Resolution strips punctuation, expands DB, singularizes
the last word and applies explicit aliases. It never merges equipment variants.
The database-name fixture was checked against all 35 distinct names in stored
training_plans and workout_exercises on 2026-12-13. No names remain unresolved.
Guidance describes form; prescriptions remain in the separate session plan.

## Token conventions and responsive rules

Fixed text sizes use `--fs-label-sm` (11), `--fs-label` (12), `--fs-small` (13),
`--fs-control` (14), `--fs-body` (15), and `--fs-heading` (16). Title tokens cover
20, 24, 36, 40, 48 and 64px; responsive display titles retain their documented clamp ranges.
Weights use `--fw-regular` (400), `--fw-medium` (500), `--fw-semibold` (600), and
`--fw-bold` (700). Rounded boxes use `--radius` or `--control-radius`; circular
status dots and spinners retain 50% geometry.

The main layout changes at 767px. The 768px desktop rules keep workout actions sticky.
At 1080px the desktop dashboard tightens its columns; at 900px secondary grids stack;
at 400px session actions stack. Mobile overrides are grouped after base styles.
Compact buttons use `button-sm`, with the same mobile minimum as other buttons.
Interactive week days and exercise rows use `--control-line`.

The PDF uses the light palette from `utils/palette.ts`: canvas for paper, ink for
text, accent for copper headings, accent-soft for badges, and on-accent on filled bands.
