# UX plan: one Body Dashboard on web and phone

Status: approved on 30 December 2026 with changes, which are included below. Phase 1 is built on `feat/safe-daily-log`, phase 2a on `feat/correct-entries`, phase 2b on `feat/count-workouts`, phase 3 on `feat/shared-navigation`, phase 4a on `feat/today-check-in`, phase 4b on `feat/web-logger` and phase 2c on `feat/delete-entries`. Work then follows the order in section 10.

Audited 30 December 2026 on branch `feat/workout-sessions` (623b4ee), five commits ahead of `master`.
This repository is public, so the plan contains no recorded values. Wireframes use `00.0`.

**How it was audited.** I read every route, screen and component. I opened every web page at 1440 px and 1024 px in dark mode, and at 1440 px in light mode (the single-workout page only at 1440 px, dark), with writes blocked. I ran the phone app's own build in a 412 × 915 browser, with a throwaway database filled from read requests. No record was saved, deleted or regenerated. Section 11 lists what I could not verify.

**What the phone app is.** An Android wrapper (Capacitor) around the same React code, in `frontend/android/`. It has the same components, but it reads and writes its own database on the phone (`frontend/src/local/`) and exchanges changes with the PC through `POST /api/sync`. The web app calls the API directly. In both, PostgreSQL on the PC is the source of truth. No rewrite is needed.

---

## 1. The five biggest problems

| # | Problem | Decision |
|---|---|---|
| 1 | **Entries can be lost, and some mistakes cannot be fixed.** Web daily log saves replace the whole day, even if the phone changed it meanwhile. A half-typed web workout disappears on refresh. A saved weigh-in cannot be corrected in either app. A finished workout must first be marked unfinished. | Save only what changed. Keep a workout in progress. Make every past entry editable from its day. Phase 1 stops the overwriting and only *warns* before an unfinished web workout is lost. Phase 4b makes it survive a refresh. |
| 2 | **Two maps of one product.** Web has 8 equal items. Phone has 4 tabs, a + button and a "More" page that repeats links found elsewhere. `/progress`, `/more` and `/settings/goals` send wide screens back to Today. | One route tree and one navigation list: **Today, Training, Progress, You**. |
| 3 | **Today reports instead of helping.** Web Today is about 2,500 px tall with 8 panels. Weight shows in 4 of them and advice from a previous week is the tallest. Phone Today has links but nothing you can fill in. | Today holds two things: the workout and the check-in. Every report moves to Progress. |
| 4 | **The app contradicts itself.** The week strip says "Missed" while the summary counts 0 missed workouts and AI says "No planned workouts this week". | One backend rule decides each day's status. Every count uses it. |
| 5 | **Goals look like settings but are not.** They live in the server's environment file. Web shows them with no explanation; phone shows them read-only. | Store goals in the database and edit them under You in both apps. |

---

## 2. Audit

Severity: **High** loses data, misleads or blocks a task. **Medium** slows a task. **Low** is polish.

### 2.1 The problems you reported

| Reported | Result | Cause |
|---|---|---|
| Phone does a lot, yet Today feels empty | Confirmed | On a rest day it is a title, "Log a workout", two links and the week. Half the screen is blank. `PhoneToday.tsx` only links to forms. |
| Today and Workouts are separate | Confirmed | Workouts is really history plus a link to Routines. Today's workout already starts from Today. |
| 8 equal sidebar items | Confirmed | `app/navigation.ts`. The phone has its own list in `PhoneNav.tsx`. |
| Sidebar scrollbar at about 1024 px | Confirmed, but it depends on **height** | Between 768 and 1080 px wide the sidebar is 174 px. Below about 660 px of window height a vertical scrollbar takes 15 px, and "Collapse sidebar" cannot wrap, so a horizontal one appears (172 px of content in 158 px). At 680 px tall it is gone. |
| Today overloaded, weight repeated | Confirmed | Weight is in Daily check-in, Weekly trends, Weekly summary and Body target. |
| "No planned workouts this week" beside a planned week | Confirmed, two causes | (a) The text comes from the saved AI analysis, so it can be a week old. (b) The code `ADHERENCE_UNAVAILABLE` means "no workout *record* is completed or missed yet", and `next-up/model.ts` words it as "none planned". Regenerating does not fix it. |
| Old AI advice on Today | Confirmed | `NextUp.tsx` shows every recommendation in full, whatever its age. |
| Volume "Unavailable" | Confirmed | `WorkoutTable.tsx` prints that word on **every** row. The API sends the sets but no total. Training year gets totals from another endpoint. |
| Saving the daily log can wipe data | Confirmed, with a nuance | The form starts from the saved values, so opening and saving is safe. Data is lost when the day changed after the page opened: a phone sync, an AI assistant or a second tab. `PUT /api/daily-logs/{date}` then overwrites all 7 fields. The phone is safe because it sends what it started from. The assistant tool `save_daily_log` has the same flaw. |
| Weight separate from the daily log | Confirmed | Two pages and two saves for one daily habit. |
| Settings only has AI and MCP | Confirmed on web | Phone settings also have goals, theme, reminders, health and sync. |
| AI analysis is a wall of text | Confirmed | About 1,100 words, all open. It is about 4,500 px tall on the phone. `AiPrompts.java` asks for 500–800 words. |
| Technical words in the interface | Confirmed | "workout API", "backend", "CLI", "server", "token, certificate" and "Snapshot at generation". |

### 2.2 What you had not listed

| Severity | Finding | Evidence |
|---|---|---|
| High | A saved weigh-in cannot be corrected or removed in either app. A second entry for the same date is refused. | `BodyMetricController` has no update. `store.ts` answers 409. |
| High | Correcting a finished workout means setting it to Planned, editing, then setting it back. If you forget the last step, the midnight job marks it Missed. | `WorkoutService.updateWorkout`, `WorkoutAutoResolveService` |
| High | A new workout on the web exists only on the page until Save. Refreshing or navigating loses it with no warning. | `WorkoutEditor.tsx` stores nothing. Only `RoutinePage` warns before leaving. |
| High | Changing the day in the daily log discards what you typed, with no warning. | `DailyLogPage.tsx`: the form resets with the date |
| High | Missed scheduled days never lower "workouts done", because only saved records count. In a test copy, one finished workout gave "100% workouts done" in a week whose strip showed a missed day. | `WorkoutAnalyticsService` compared with `DashboardService.scheduledStatus` |
| Medium | Tomorrow's workout offers "Log workout", and the form starts as Completed. | `SessionPanel.tsx`, `WorkoutEditor.tsx` |
| Medium | A plan of 3 sets opens with 1 empty set on the web and nothing filled in. The phone fills in last time's values. | `workout-editor/draft.ts` compared with `workout-logger/draft.ts` |
| Medium | The phone's Daily log row stays "missing" until food is entered, so it is rarely done. | `StillToLog` in `PhoneToday.tsx` |
| Medium | There is no list or chart of past daily logs beyond the current week. | `queries.dailyLogs` exists and no screen uses it |
| Medium | Rest days fill the workout history as "Rest, Completed". | `WorkoutsPage.tsx` |
| Medium | Many web controls are under 44 px tall: 18 of 26 on Today. No phone control is. | Measured in the page |
| Low | Waist and body fat take two thirds of the tiles even when never recorded. | `MeasurementTiles` |
| Low | A forgotten workout keeps its timer running for days. | Seen at 48 hours in the phone build |
| Low | The Log workout set table and the assistant tabs scroll sideways at 1440 px. | `SetEditor.tsx`, `McpPage.tsx` |

### 2.3 Page by page

**Web**

| Page | Its one job / main action | In the way | Severity | Do |
|---|---|---|---|---|
| Today `/` | Do today's things / start workout or check in | 8 panels, old advice, weight 4 times | High | Rebuild. Move the reports to Progress. |
| Workouts `/workouts` | Look back at workouts / open one | "Unavailable" column, rest days, paging for a short list | Medium | Move to Training › History. Show sets, kg and duration. |
| Log workout `/workouts?log=` | Record a workout / save | Lost on refresh, no prefill, sideways scroll | High | Replace with the shared logger. Keep this form for corrections. |
| Workout `/workouts/:id` | Read or correct one workout / Edit | The status form is louder than the workout, and finished ones are locked | High | Keep. Allow editing and fold status into Edit. |
| Routines `/routines` | Plan the week / change a day | Little. It is a good page. | Low | Move to Training › Plan. |
| Routine `/routines/:id` | Edit one routine / save | Little. It is the only form that warns before leaving. | Low | Keep. Use it as the model for forms. |
| Training year `/training-year` | See consistency / pick a day | Top-level for an occasional look | Low | Move to Training › Year. |
| Measurements `/measurements` | See weight change / add | Empty tiles, table full of "Not recorded" | Medium | Move to Progress › Body. Hide what was never recorded. |
| Daily log `/daily-log/:date?` | Record a day / save | Replaces the day, separate from weight, no history | High | Split: entry on Today, history in Progress › Daily log. |
| AI analysis `/analysis` | Know what to change / read the top advice | About 1,100 words, all open | Medium | Move to Progress. Show the top 3 and fold the rest. |
| Settings › AI `/settings/ai` | Choose who writes the analysis / save | Two help panels, model and timeout in view | Medium | Keep. Put the technical fields under Advanced. |
| Settings › MCP `/settings/mcp` | Connect an assistant / copy setup | The tool list is longer than the setup | Medium | Rename to Assistants. Fold the tool list. |
| Ctrl K | Jump anywhere | Pages only, plus one action | Low | Keep. Add "Log weight" and "Check in". |
| Not found, loading, error | Say what happened / retry | Good. The error names the server. | Low | Keep. Reword. |

**Phone**

| Screen | Its one job / main action | In the way | Severity | Do |
|---|---|---|---|---|
| Today | Do today's things | Links out instead of entry. Plan and hero repeat each other. | High | Rebuild with the same content as web. |
| + sheet | Pick what to log | Repeats Today | Medium | Remove. Today does this. |
| Workouts | Look back | Routines link on top, then two filters and a photo switch | Medium | Training › History, one filter button |
| Workout preview | Check, then start | Good, but it repeats the plan on Today | Low | Today shows the plan. Keep this screen for changes. |
| Logging | Log a set / Log set | Very good: large steppers, prefilled, saved per set | – | Keep as is |
| Finish | End the workout / Finish | All exercises are listed before the button | Low | Put Finish above the list |
| Done, photo, share | Enjoy and share | Fine | – | Keep, opened from Today's finished card |
| Progress | See change | Link list in the middle, week chart far below | Medium | Becomes a section with the same tabs as web |
| Measurements, Daily log, AI analysis, Training year, Routines | As on web | "Back" leads to different parents. Several are linked from two places. | Medium | One home each (section 4) |
| Day picture `/day/:date?share` | Share a day: workout or rest, steps, sleep, energy, calories, photo | – | – | Opened from any past day or today on Today |
| Month picture `/month/:month` | Share a month | Fine | – | Keep under Training › Year |
| More | Find the rest | 7 groups mixing records and settings | High | Becomes You, settings only |
| Goals | See goals | Read-only | High | Make editable |
| Sync, Reminders, Sleep and steps, Your data | One setting each | "token, certificate" wording | Low | Keep. Merge Your data into Data and sync. |
| Pairing | Connect to the PC | Names a script | Low | Keep. It is needed once. |

The website in a narrow window (under 768 px) uses the phone layout without the phone-only features. It keeps following the phone design at no extra cost.

---

## 3. Parity

"Same" means the same name, place, data and behavior.

| Feature | Web now | Phone now | Difference | Proposed |
|---|---|---|---|---|
| Today's workout | Yes | Yes | Different layout and wording | Same |
| Start, timer, finish | One long form, no timer | Step by step, timed | Behavior | Same logger |
| Workout survives a refresh | **No** (phase 1 only warns) | Yes | Data loss | Same, from phase 4b |
| Duration | Not entered | Yes | Missing on web | Same |
| Log a past, rest or missed day | Yes | Yes | Different entry points | Same, from the day |
| Correct a finished workout | 3-step detour | 3-step detour | – | Same: Edit |
| Weight entry | Measurements | Sheet from Today or + | Location | Same: check-in |
| Correct a weigh-in | **No** | **No** | – | Same: Edit |
| Daily log entry | Own page | Own page | Web replaces, phone merges | Same: check-in, always merges |
| Daily log history | No | No | – | Same: Progress › Daily log |
| Week with statuses | Today | Today | – | Same: the day switcher |
| Other weeks | No | No | – | Same |
| Weekly averages | Today | Progress | Location | Same: Progress › Daily log |
| Trend charts | Today and Measurements | Progress and Measurements | Location | Same: Progress |
| Workout history | Table, no kg | Cards with kg, duration, records | Data | Same data, table or list |
| Routines and schedule | Sidebar | Workouts and More | Location | Same: Training › Plan |
| Training year | Sidebar | Progress and More | Location | Same: Training › Year |
| AI analysis, reading | Yes | Yes, as last synced | – | Same |
| AI analysis, generating | Yes | No | It runs on the PC | Web only. The phone says so. |
| Goals, reading | Today | More › Goals | Location | Same: You |
| Goals, editing | **No** | **No** | – | Same |
| Theme | Sidebar button, light or dark | More, also "same as phone" | Options | Same: You › Appearance. The sidebar button stays. |
| AI connector, Assistants | Settings | No | They configure the PC | Web only. The phone says so. |
| Reminders, widgets, lock screen timer | No | Yes | Android features | Phone only |
| Mi Fitness sleep and steps | Shows results | Connects | Health Connect is on the phone | Phone connects. Both show "From Mi Fitness". |
| Photos, share pictures | No | Yes | Photos never leave the phone | Phone only |
| PDF workout guide | Yes | No | Meant for printing | Web only, in the workout's ⋯ menu |
| Sync status | No | Yes | The website is always live | Phone only, shown when something waits |
| Ctrl K | Yes | No | Needs a keyboard | Web only. Everything in it has a normal place. |

---

## 4. Structure

**Rule: Today is where I do things. The other sections are where I plan or look back.**

```text
Today            /                     today; ?date=YYYY-MM-DD for any other day
  Workout        /workout/:date        focused view, no navigation, returns to that day
Training         /training             Plan: the week and routines
  History        /training/history
  Year           /training/year        month picture: /training/year/:month (phone)
  Routine        /training/routines/:id
  Workout        /training/workouts/:id
Progress         /progress             Body: weight, waist, body fat
  Daily log      /progress/daily       sleep, steps, energy, food; averages and days
  AI analysis    /progress/analysis
You              /you                  short index
  Goals          /you/goals
  Appearance     /you/appearance
  Sleep & steps  /you/health
  Reminders      /you/reminders        phone
  AI             /you/ai               web
  Assistants     /you/assistants       web
  Data and sync  /you/data
```

**Changes to your starting structure**
- **No Profile page.** The app stores no name, height, age or sex, and no calculation needs them. An empty form would only add clutter. Goals are your profile here. Add Profile when a feature needs it.
- **"Units and appearance" is Appearance only.** Everything is stored and shown in kg, cm and kcal.
- **The day switcher is the week strip.** It shows each day's status and selects it, so "Training week" needs no panel of its own.

**One pattern for sub-pages**
- A section with a few equal views (Training, Progress) shows them as **tabs under the title**. Each tab has its own address. The first tab is the section's landing page.
- A single record (workout, routine) opens as its **own page with a back button**, on web too.
- You is an **index**. Web keeps the category list on the left; phone opens each page with a back button.

### 4.1 Old location to new location

| Old address | New address | Web: where it was → is | Phone: where it was → is |
|---|---|---|---|
| `/` | `/` | Today → Today | Today → Today |
| `/?add` | `/` | – | + sheet → Today |
| `/?add=workout` | `/workout/<today>` | – | Widget → today's workout |
| `/workouts` | `/training/history` | Workouts → Training › History | Workouts → Training › History |
| `/workouts?log=D…` | `/workout/D…`, keeping `type`, `id`, `finish` and `form` | Log workout → focused view | Same |
| `/workouts/:id`, with `?done`, `?camera`, `?share` | `/training/workouts/:id`, same query | Same page | Same page |
| `/routines` | `/training` | Routines → Training › Plan | Workouts or More › Routines → Training › Plan |
| `/routines/:id`, `/routines/new` | `/training/routines/…` | Same page | Same page |
| `/training-year` | `/training/year` | Sidebar → Training › Year | Progress or More → Training › Year |
| `/month/:month` | `/training/year/:month` | – | Same page |
| `/measurements` | `/progress` | Sidebar → Progress › Body | Progress or More → Progress › Body |
| `/measurements?new` | `/?check-in` | Dialog → check-in on Today | Sheet → check-in on Today |
| `/daily-log` | `/?check-in` | Sidebar → Today | More → Today |
| `/daily-log/D` | `/?date=D&check-in` | Same | Same |
| `/analysis` | `/progress/analysis` | Sidebar → Progress | Progress or More → Progress |
| `/progress` | `/progress` | Sent to Today → works | Same name, new content |
| `/more`, `/settings` | `/you` | – / Settings → You | More → You |
| `/settings/goals` | `/you/goals` | Sent to Today → works | More › Goals → You › Goals |
| `/settings/ai`, `/settings/mcp`, `/integrations/mcp` | `/you/ai`, `/you/assistants` | Settings → You | – |
| `/settings/sync`, `/settings/privacy` | `/you/data` | – | More → You › Data and sync |
| `/settings/reminders`, `/settings/health` | `/you/reminders`, `/you/health` | – | More → You |

One redirect list in `router.tsx` covers this table for both apps, with a test per row. Android widgets, reminders, the workout notification and the Health Connect screen keep sending the old addresses, so already placed widgets keep working without changing Java code.

---

## 5. Feature map

Every current feature and its **one** home. A summary elsewhere links there.

| Feature | Home |
|---|---|
| Start, continue, finish or discard a workout; timer; notes; duration | Workout view, opened from Today |
| Change the workout type or exercises before starting | Workout view, "Change" on Today |
| Log a past workout; mark rest or missed, with a note | Today, on that day |
| Session guidance (warm-up, guardrails, optional, cues) | Today's workout, "Guidance", folded |
| PDF guide | Today's workout, ⋯ (web) |
| Unfinished workout from another day | Top of Today |
| Weight, waist, body fat entry | Today, check-in |
| Sleep (hours, sleep time and wake time), why a bedtime was late, steps, energy, calories, protein, pain, recovery notes | Today, check-in |
| "From Mi Fitness" labels | Today, check-in |
| Week statuses | Today, week strip |
| Weekly schedule; routine list, create, edit, duplicate, delete, reorder; muscle map | Training › Plan |
| Exercise list, search, drawings, how-to | Exercise picker, wherever exercises are added |
| Workout history, filters by type and status, photo filter (phone), record badges | Training › History |
| One workout: sets, notes, status, edit, photo and share (phone) | Workout page |
| Year squares, totals, month by month, month picture (phone) | Training › Year |
| Weight, waist, body fat charts, ranges and history | Progress › Body |
| Distance to target, weekly weight change | Progress › Body |
| Sleep, step and calorie charts; when the last 14 nights were; repeated habits; weekly averages; days logged | Progress › Daily log |
| "Workouts done" this week | Training › Plan |
| AI summary, facts, advice, strengths, concerns, gaps, generate (web) | Progress › AI analysis |
| Weight stages, weekly pace, calorie target, maintenance, starting point | You › Goals |
| Theme | You › Appearance |
| AI connector, test, model, timeout, key | You › AI (web) |
| Assistant setup, connection check, tool list | You › Assistants (web) |
| Health Connect access | You › Sleep and steps |
| Reminders | You › Reminders (phone) |
| Sync now, last synced, waiting, changes needing a decision, pair again, privacy facts | You › Data and sync |
| Version, exercise drawing credit (required by its license) | You, bottom of the index |
| Quick actions | Ctrl K (web) |
| Widgets, workout notification, lock screen | Android, unchanged |

### 5.1 Proposed deletions

None of these removes a record or an ability. "Next up" was removed too, and came back below the workout and the check-in at your request, with the age of its advice. On wide screens the summary and interpretation sit beside it, under the workout.

| Delete | Because |
|---|---|
| Weekly summary, Weekly trends, Body target, Recent sessions on Today | Each has a home elsewhere |
| + button and sheet, phone | Repeats Today. Costs one extra tap when logging from another tab. |
| "More", phone | Replaced by You |
| "Logged volume: Unavailable" and its explanation | Replaced by real totals |
| Small capitals above titles ("Training journal", "Coaching") | Decoration that repeats the navigation |
| "How it works" and "Connection tests" panels | One sentence each beside the control |
| Collapsing the sidebar, web | With four items it saves little space, and its label causes the scrollbar |
| "Copy previous set" while logging, web | The next set is filled in already. It stays in Edit. |
| "View chart data" under charts | The list below each chart shows the same values |
| Page size choice in history | "Show more" is enough |
| Month picture link on Today during a month's first week, phone | The picture stays in Training › Year |

---

## 6. Wireframes

`[ ]` button, `[[ ]]` the one primary button, `( )` field, `▸` folded, `›` opens a page.

### 6.1 Frame

```text
WEB (200 px sidebar, no scrollbar)            PHONE
┌────────────┬──────────────────────────┐    ┌──────────────────────┐
│ Body       │ Title                    │    │ Title                │
│ Dashboard  │ Tab  Tab  Tab            │    │ Tab  Tab  Tab        │
│            │                          │    │                      │
│ ▪ Today    │ content, 1100 px at most │    │ content, one column  │
│ ▫ Training │                          │    │                      │
│ ▫ Progress │                          │    │ [running workout bar]│
│ ▫ You      │                          │    ├──────────────────────┤
│            │                          │    │Today Train. Prog. You│
│ Ctrl K  ◐  │                          │    └──────────────────────┘
└────────────┴──────────────────────────┘
```

The sidebar keeps two small icon buttons at the bottom: search and theme. Collapsing goes away, because four items need no collapsing. The running workout bar also appears on the web, above the content.

### 6.2 Today: layout

```text
WEB                                              PHONE
Wednesday, 30 December              [Today]      Wednesday
‹ Mon✕ Tue✕ [Wed☾] Thu• Fri☾ Sat• Sun• ›         ‹ M✕ T✕ [W☾] T• F☾ S• S• ›
┌ Workout ───────────┐ ┌ Check-in ────────┐      ┌ next useful card ────┐
│                    │ │                  │      └──────────────────────┘
└────────────────────┘ └──────────────────┘      ┌ the other card ──────┐
                                                 └──────────────────────┘
```

- `✓` done, `✕` missed, `•` gym, `☾` rest, `→` moved, blank for nothing. The word always shows under the mark.
- Above the days: the dates of the week, and how many gym days are done. Today keeps a dark badge on its date; the selected day sits on a raised pill.
- Under the days, a card says what the selected day holds. A missed gym day can move to the first free day from there, and move back until it is done.
- `‹ ›` changes the week. Tapping the title opens a calendar. **Today** appears only on another day.
- Order on the phone: running workout, planned workout, check-in, finished items. Web keeps both cards in place and gives the next action the primary button.
- A finished card shrinks to one line with a check mark.

### 6.3 Today: every state

**Workout planned**
```text
┌ Today's workout ───────────────────────────┐
│ Lower A                       (drawing)    │
│ 6 exercises · starts with Leg Press        │
│ ▸ Exercises and guidance                   │
│ [[ Start workout ]]                    ⋯   │   ⋯ Change workout, Rest today instead
└────────────────────────────────────────────┘     Mark as missed
                                                    Download guide (web)
```
You chose "preview first, then Start". This card is the preview: open the list, then start. "Change" opens the full preview you have now, to pick another workout or add exercises. The list is open on the web and folded on the phone.

**In progress**
```text
┌ In progress · 24:10 ───────────────────────┐
│ Lower A · 7 of 17 sets                     │
│ Next: Seated Leg Curl, set 2               │
│ [[ Continue ]]                    Finish   │
└────────────────────────────────────────────┘
```
After 6 hours the timer is replaced by "Started yesterday. Still going?" with `[Finish]` and `[Discard]`. Finish asks for the duration.

**Finished**
```text
✓ Lower A · 17 sets · 0,000 kg · 58 min · 2 records          ›
   [Add photo] [Share]                              (phone, today only)
```

**Rest day**
```text
┌ Thursday, today ───────────────────────────┐
│ Rest day. Next gym day is Friday.          │   the card under the week
└────────────────────────────────────────────┘
┌────────────────────────────────────────────┐
│ [Do a workout anyway]                      │
└────────────────────────────────────────────┘
```
Only the card under the week says it is a rest day; the workout card has just the buttons, and is left out on a coming day. The check-in is the main card. If a workout was missed this week, a second line offers "Do Upper A today (missed Monday)".

**Missed workout (a past day)**
```text
┌ Missed · Monday ───────────────────────────┐
│ Upper A · 7 exercises                      │
│ [[ Do it today ]]   I did this   Add a note│
└────────────────────────────────────────────┘
```
"I did this" logs it for that day. "Do it today" starts that routine today. Monday stays Missed, and the workout counts toward the week as a make-up (section 6.10).

**Nothing scheduled**
```text
┌ No workout planned ────────────────────────┐
│ [Start a workout]          Plan my week ›  │
└────────────────────────────────────────────┘
```

**A coming day:** the plan only, with "Planned for Thursday". There is no button that logs the future, and no check-in.

**A past day that is done:** the finished line and the saved check-in, each with Edit.

**Everything done today:** two lines with check marks, then "All done. Next: Lower A, tomorrow."

### 6.4 Check-in

```text
OPEN (web: on the page)                     PHONE: the card is a button; it opens a sheet
┌ Check-in ───────────────────────────┐     ┌ Check in ────────────────┐
│ Weight  ( 00.0 ) kg   last 00.0 Tue │     │ Weight, sleep, energy  › │
│ Sleep   ( 7.5 ) h     From Mi Fitness│    └──────────────────────────┘
│ Steps   ( 0,000 )     From Mi Fitness│    The sheet has the same fields.
│ Energy  [1][2][3][4][5]              │    Weight is focused, with the
│          very low … very high        │    number keypad open.
│ ▸ Food   ▸ Notes   ▸ Waist, body fat │
│ [[ Save check-in ]]                  │
└──────────────────────────────────────┘
DONE  ✓ Check-in · 00.0 kg · 7.5 h · 0,000 steps · Energy high      Edit   (phone)
```

- On a wide screen the saved check-in is a card with a row for sleep, steps, energy and weight. Sleep and steps have a bar with a mark at the usual value: the average of the 7 days before, when at least 3 of them have one. The words are neutral, and today's steps are never called too few, because the day is not over.

- **Done** means sleep and energy are recorded. Weight is the first field but optional, and it never makes a day incomplete. Steps come from the band. Food and notes are optional too.
- Reminders, widgets and the Today card must all use this same rule.
- The first Save with only a weight is fine. The card then says "Weight saved. Sleep and energy left."
- Clearing a field that had a value shows "Will be cleared" beside it. Fields you did not touch are never sent.
- Weight and the daily log stay two records. If one save fails, the message says which, and that part stays in the form.
- Sleep time and wake time sit beside Sleep. They need no date, and fill the hours only when those are empty. After a bedtime more than an hour past its target, the form asks why. Answering is optional. Waist and body fat need a weight, as today.

### 6.5 Workout view

```text
PHONE (unchanged)                   WEB (same screen, two columns)
⌄  Exercise 1 of 6   12:04  Finish  ⌄ Lower A                     12:04  Finish
Leg Press            (drawing)      ┌ Exercises ─────┐ Leg Press      (drawing)
Last time: 00 × 12, 00 × 12         │ ▪ Leg Press 1/3│ Last time: 00 × 12, …
(1 ✓)(2 now)(3)                     │   Leg Curl  0/3│ (1 ✓)(2 now)(3)
[ – ]     00 kg     [ + ]           │   Split Sq. 0/3│ [–] ( 00 ) kg [+]
[ – ]     12 reps   [ + ]           │ + Add exercise │ [–] ( 12 ) reps [+]
In reserve [0][1][2][3][4][5]       └────────────────┘ In reserve 0 1 2 3 4 5
[[ Log set 2 ]]                                        [[ Log set 2 ]]  Enter
Saved on this phone                                    Saved on this computer

FINISH   17 sets · Duration ( 58 ) min · Notes ( )
         [[ Finish workout ]]   Back to sets   Discard
         ▸ Exercises
```
Finishing returns to Today, where the card shows the result.

**A saved workout**
```text
‹ Lower A                                    [Edit]  [Photo and share] (phone)
  Tuesday, 29 December · 58 min · 17 sets · 0,000 kg
  Leg Press        00 × 12 · 00 × 12 · 00 × 12
  Seated Leg Curl  00 × 10 · …
  Notes
EDIT: the current set editor, with date, type, status, duration and notes. [[ Save ]] Cancel
      ⋯ Delete workout
```

### 6.6 Training

```text
Training      [Plan] History  Year                      (phone: the same, one column)

PLAN   This week: 2 of 4 done · 1 extra
┌ Your week ───────────┐ ┌ Routines ──────────── [[New routine]] ┐
│ Monday        Rest › │ │ Lower A   6 exercises: quads, glutes ›│
│ Tuesday    Upper A › │ │ Upper A   7 exercises: triceps, lats ›│
└ changes start today ─┘ └───────────────────────────────────────┘

HISTORY   [Filter]
WEB    Workout   Date     Status   Sets   Kg     Duration   Records
PHONE  Lower A                 17 sets · 0,000 kg · 58 min · 2 records
       Tue 29 Dec                                                   ›
Rest days are hidden until chosen in Filter. No sets: "No sets logged".

YEAR   the current page: Sets | Kg lifted, period, squares, chosen day, month by month

ROUTINE  ‹ Edit routine                                [[ Save routine ]]
         Name ( ) · body drawing · exercises › · Add exercises · Duplicate · Delete
```

### 6.7 Progress

```text
Progress      [Body] Daily log  AI analysis

BODY   00.0 kg · 0.0 kg to your goal · –0.0 kg this week            Goal ›
       [Weight] Waist  Body fat            30 days | 90 days | All
       chart with the goal line
       Date        Weight    Waist   Body fat     (phone: a list, one row per date)
       29 Dec      00.0                         › opens that day
Waist and body fat appear only once one was recorded.

DAILY LOG   This week: 0.0 h sleep · 0,000 steps · 5 of 7 days
       [Sleep] Steps  Calories             30 days | 90 days | All
       chart
       Wed 30 Dec   0.0 h · 0,000 steps · Energy high             › opens that day
       Calories and protein join the line when recorded.

AI ANALYSIS   Week of 21–27 December         [[ Generate this week ]]  (web)
       "From an earlier week. Your records have changed since."
       Do this next
       1 Schedule one return session          ▸ why
       2 Start comfortably                    ▸ why
       3 Prepare the day before               ▸ why
       ▸ Summary  ▸ More advice (3)  ▸ Going well  ▸ Watch  ▸ What it was based on
PHONE  the same, with "Generate a new one on your PC" in place of the button
```

### 6.8 You

```text
WEB                                             PHONE
You                                             You
┌ Goals          ┐  Goals                       ┌ needs attention (only if any) ┐
│ Appearance     │  Weight goal   00 kg   Edit  │ ◎ Goals                     › │
│ Sleep and steps│  Calories   0,000 kcal Edit  │   Weight and calorie targets  │
│ AI             │  After that 00–00 kg   Edit  │ ◐ Appearance                › │
│ Assistants     │  Weekly pace 0–0 kg    Edit  │ ♥ Sleep and steps           › │
│ Data and sync  │  ▸ Starting point,           │ ♪ Reminders                 › │
└────────────────┘    maintenance               │ ⟳ Data and sync             › │
/you alone shows the index                      │ AI and assistants are set up  │
                                                │ on your PC.                   │
                                                │ Version · drawing credit      │
EDIT ONE ROW   Weight goal ( 00 ) kg  [[Save]] [Cancel]     (phone: in a sheet)
```

| Category | Contents | New backend work |
|---|---|---|
| Goals | Weight goal, calorie target, next range, weekly pace, starting point, maintenance estimate | **Yes** |
| Appearance | Same as device, light, dark. Saves at once, per device. | No |
| Sleep and steps | Phone: connect, latest reading, Health Connect. Web: "Connect this on your phone", and nothing else. | No |
| Reminders (phone) | Two switches and times. Save at once. | No |
| AI (web) | Who writes the analysis, status, Test. ▸ Advanced: model, time limit, address, key. | No |
| Assistants (web) | Status, choose assistant, copy setup. ▸ What it can do: the tool list. | No |
| Data and sync | Phone: last synced, waiting, Sync now, changes to decide, pair again, what leaves the phone. Web: where records are kept. | No |

The AI page keeps one form with one Save. A provider, its address and its key only work together, so editing them one by one would save broken combinations.

### 6.9 Other states

```text
LOADING   grey shapes in the size of the content; the title and navigation stay
EMPTY     "No weigh-ins yet."  [Check in]
ERROR     "Your PC did not answer. Nothing you typed was lost."  [Try again]
OFFLINE   phone: "3 changes waiting to sync" under the title; nothing when all is sent
PAIRING   "Connect to your PC. You do this once, on your home Wi-Fi."  (code) [[Connect]]
CTRL K    Start today's workout · Check in · Log weight · then every page and tab
NOT FOUND "This page does not exist."  [[Go to Today]]
```

### 6.10 What counts as done this week

A week runs from Monday to Sunday.

| Word | Meaning |
|---|---|
| Scheduled | Days whose plan is a workout. Rest days do not count. |
| Done on its day | A scheduled day with a finished workout. |
| Missed | A **past** scheduled day without a finished workout. A workout planned for today or later is never missed. |
| Make-up | A finished workout of the same routine as a missed day, done later in the same week. |
| Weekly done | Done on its day + make-ups. Never above the number scheduled. |
| Extra | Every other finished workout. Shown separately, never added to weekly done. |

- A finished workout first counts for its own day. Only one that its day does not need can be a make-up.
- One workout makes up one missed day, the earliest first.
- The missed day keeps its mark. If you do Monday's workout on Wednesday, the strip shows Monday Missed and Wednesday Done, and the week counts it once.
- Percent done compares weekly done with the scheduled days that are already Done or Missed. Days still to come are left out.
- A workout done *before* its day is an extra, because nothing was missed yet.
- A **moved** gym day counts only on its new day, so the number scheduled stays the same. If the new day is missed too, that is one missed day, and it cannot move again.
- A missed day that was made up cannot move, because it would count twice.
- Only moves need data of their own. For the rest, the date, routine and status decide it.

Shared Java and TypeScript cases in `phone-rules.json`:

| Case | Weekly done | Extra |
|---|---|---|
| Monday missed, done on Wednesday, a rest day | 1 | 0 |
| Monday missed, Wednesday does its own workout and Monday's | 2 | 0 |
| Monday missed, a different routine on a rest day | 0 | 1 |
| Monday missed, made up twice | 1 | 1 |
| Every scheduled workout done, plus one more | all scheduled | 1 |
| Monday missed, done the next week | 0 in both weeks | 1 in the next week |
| Workout planned for today or later, not done | 0, and not missed | 0 |
| Monday moved to Wednesday, not done yet | 0, and not missed | 0 |
| Monday moved to Wednesday, missed again | 0, missed once | 0 |
| Missed day with a saved "missed" record, and one without a record | both missed | 0 |

---

## 7. Clicks and taps

Counted from Today with the app open. Focusing a field counts; typing does not. The workout example has 6 exercises and 17 sets.

| Task | Web now | Web then | Phone now | Phone then |
|---|---|---|---|---|
| Log today's weight | 4 | **2** | 2 | 2 |
| Check in: weight, sleep, energy | 9 | **4** | 6 | **4** |
| Start, log and finish a workout | 24, plus typing 34 values | 25, typing only what changed | 26, plus 1 to return | **25**, back on Today |
| Correct yesterday's sleep | 4 | 4 | 5 | **4** |
| Correct a past weigh-in | impossible | **4** | impossible | **4** |
| Correct a set in a finished workout | 12 | **6** | 11 | **6** |
| Change a weekday's routine | 3 | 3 | 4 | **3** |
| Change sets in a routine | 6 | 6 | 7 | **6** |
| Change the weight goal or calories | edit a file, restart the server | **4** | impossible | **4** |

How the main ones are counted:
- **Weight now, web:** open Measurements, Add, click the field, Save. **Then:** click the field, Save.
- **Check-in now, web:** 4 for the weight, then daily log, sleep, open energy, choose, Save. **Then:** weight, sleep, energy, Save. **Then, phone:** Check in (weight is focused), sleep, energy, Save.
- **Workout then:** Start, 17 × Log set, 5 × next exercise, Finish, Finish workout. The web goes from 24 to 25 because every set becomes a saved step. In return it fills in the values and survives a refresh.
- **Finished workout then:** previous day, the workout, Edit, exercise, field, Save.

---

## 8. Rules

**Layout and type**
- Spacing steps: 4, 8, 12, 16, 24, 36 px. Content is at most 1100 px wide; text at most 70 characters per line.
- Sizes: page title 40 px web and 30 px phone, in the serif. Key number 36 px serif. Heading 16 px. Text 15 px. Small 13 px. Nothing below 12 px. This replaces today's 40–66 px titles.
- A card groups things you act on together. Lists, tables and charts sit directly on the page. Never put a card in a card.
- Keep the current colors: warm dark, orange accent, serif titles, and the light theme. Orange means "you can act here" or "selected". Green is done, amber is missed or needs attention.
- Web and phone share colors, type, icons, marks and words. The phone keeps its rounder corners and larger targets, because it is used in a gym.

**Actions**
- One primary button per page: the next useful action. Everything else is a plain button, a text link or in ⋯.
- Buttons say what happens: "Save check-in", "Finish workout". Never "Submit" or "OK".

**Where things open**

| Use | For |
|---|---|
| Page | Anything with an address: a record, a section, a settings category |
| Inline edit | One value, on the web |
| Sheet (phone) or dialog (web) | A short form or choice that belongs to the page behind it |
| Full-screen view | A workout in progress, camera, share |
| Confirmation dialog | Only deleting or discarding |

Side drawers are not used.

**Forms**
- Labels are always visible. Number fields open the number keypad. Check a field when leaving it, and again on Save; then focus the first problem.
- A switch or single choice saves at once and says "Saved". A form saves with its button.
- A form with unsaved changes asks before you leave, change the day or close the tab.
- On failure the form keeps everything, says what was not saved and offers "Try again". It never retries by itself.
- After a save: a short message. After removing a set or an exercise: "Undo" for 8 seconds. Deleting a record asks first instead, because it also leaves the other device.

**States**
- Loading keeps the page's shape. Nothing jumps.
- Empty says what will appear and offers the action that fills it. Never show "Not recorded" in a table; leave the cell blank.
- Out of date: say from when it is, next to the content.
- Offline is normal on the phone. Show only what is waiting or needs a decision.

**Words**

| Not | But |
|---|---|
| backend, server, API | your PC |
| Session, workout record | Workout |
| Daily log (the action) | Check-in. "Daily log" stays as the name of the history. |
| Adherence | Workouts done |
| RIR | Reps in reserve |
| Snapshot at generation, Recorded facts | What it was based on |
| MCP connections, AI connector | Assistants, AI |
| Baseline, stage 1, stage 2 | Starting point, goal, after that |

**Access**
- Everything works by keyboard, in reading order, with the current orange focus ring. Enter logs a set. Escape closes the top layer and returns focus.
- Text contrast is at least 4.5:1 and control borders 3:1. The current colors pass in both themes: the lowest text pair I calculated is 5.5:1 and the lowest border 3.7:1.
- Targets are at least 48 px on the phone and 44 px on the web.
- Status is never color alone. Motion stops when reduced motion is on.

---

## 9. Syncing, away from home, and shared code

**Syncing and conflicts**
- The phone saves every entry in its own database first, then sends it. It sends on opening, on returning, after a change and in the background on Wi-Fi. This exists and stays.
- Each change carries what the field looked like before. The PC compares field by field: changes to different fields are both kept. If the same field changed in both places, the newer edit wins and the losing phone value waits under Data and sync, where you choose.
- **New in phase 1:** the web saves the daily log through the same comparison. An assistant changes only the fields it names. When the web and another writer changed the same field, the web save is the newer edit, so it wins.
- A set list counts as one field. Editing the same workout on both devices keeps the newer list and offers the other.
- Mi Fitness readings fill only blank fields and never replace what you typed.
- A workout in progress stays on the device that started it until it is finished. The other device does not show it. Finishing the same workout on both makes two records; deleting one then fixes it (phase 2c).
- The website needs the PC. Without it, forms keep what you typed and a workout in progress stays in the browser.

**Deleting (defined here, built in phase 2c)**
- A deletion is its own change, like an edit. The phone keeps it until the PC confirms it, and sending it twice does no harm.
- It names the record and carries the version you saw when you deleted it.
- The PC remembers every deletion: which record, when, and its last contents. An old copy on another device therefore cannot bring the record back. The next sync removes that copy.
- If the other side has an edit the deletion did not know about, neither side is dropped. It goes under **changes needing a decision**:

| What happened | Until you decide | Choices |
|---|---|---|
| Deleted on the PC, the phone has an unsynced edit | It stays deleted. The phone keeps your edit. | Keep it deleted, or restore it with my edit |
| Deleted on the phone, edited on the PC since | It stays. The deletion waits. | Delete it anyway, or keep it |
| Deleted on both | Nothing to decide | – |

- A weigh-in is known by its date. A new weigh-in for that date, made after the deletion, is a new record and is saved normally. One made before the deletion needs a decision.
- A workout's photo exists only on the phone. It is removed with the workout, never while a decision is waiting, and the confirmation says so.
- The PC must be updated first. An older phone app does not know deletions, but still loses the record at its next sync.

**Reaching the PC away from home**
- Today it cannot, unless the network was set up outside this project. The phone is paired to the PC's home address. Everything still works on the phone, and changes wait.
- **Decision:** connect the PC and phone with Tailscale, a private network between your own devices. Nothing is opened to the internet, and the existing certificate and token checks stay in place.
- Needed: a Tailscale account; the app on both devices; a firewall rule allowing port 4175 on the Tailscale connection; and pairing again with `deploy/pair-phone.sh <Tailscale address>`. The script and the app already accept another address, and its token stays the same, so I expect no code change.
- Limits: the PC must be on. Background syncing still waits for Wi-Fi (`SyncWorker`); on mobile data the phone syncs while the app is open.

**Shared code**
- Keep one React codebase. Pages, forms, charts, words and rules are shared; only the frame, table-or-list and phone-only screens differ.
- Remove the causes of drift: the second navigation list, the screens that send wide windows away, and the separate `PhoneToday` and `DashboardContent`.
- The few rules the phone repeats offline stay in `local/rules.ts`, checked against Java by `phone-rules.json`.

---

## 10. Build plan

**Order: 1, 2a, 2b, 3, 4a, 4b, 2c. Then pause.** You use the app for two weeks before deciding on phases 5 to 8, which stay here as proposals.

Each phase ships alone. Install backend changes on the PC **before** the phone app that needs them. This plan builds on `feat/workout-sessions`, which is not merged yet.

Every phase ends with the backend tests, frontend tests, lint, both builds, and a look at both apps in dark and light.

**Backup rule.** Any phase that adds a migration or deletes permanently (2c and 6, and any other that turns out to need it) is done only when:
- PostgreSQL was backed up just before it, to a private folder **outside this repository**. The repository is public, so a backup is never committed.
- That backup was restored into a throwaway database, the row count of every table matched, and the new version started on the copy.

`deploy/update-server.sh` already backs up and test-restores this way. Run each such phase through it, and check that it still does both.

### Phase 1. Safe daily log and unsaved-change warnings
- **Files:** `DailyLogController`, `DailyLogService`, `SyncService` (reuse its merge), `RecordMcpTools`, `api/client.ts`, `DailyLogPage.tsx`, `MeasurementsPage.tsx`, `WorkoutEditor.tsx`, `AiSettingsPage.tsx`, and a small shared hook taken from `RoutinePage.tsx`.
- **Backend:** `PATCH /api/daily-logs/{date}` takes the new values and what the form started from, and uses the existing field comparison. The assistant tool keeps fields it was not given and clears only those it names. No database change.
- **Limit:** this phase only **warns** before an unfinished web workout is lost. The browser's own warning is all that protects it on refresh or closing the tab. Phase 4b makes it survive.
- **Risks:** an assistant that relied on omitted fields being cleared will now keep them. The tool description must say so.
- **Done when:**
  - Web: open a day, change its steps elsewhere, save only energy. Both values are kept.
  - Web: clearing a field and saving still clears it.
  - Both: leaving any changed form asks first, including changing the day. There is no question when nothing changed or after a save.
  - Phone: its current sync tests still pass unchanged.

### Phase 2a. Correct a weigh-in or a finished workout
- **Files:** `BodyMetricController` and service, `WorkoutController` and service, `store.ts`, `api/client.ts`, `WorkoutDetailPage.tsx`, `WorkoutEditor.tsx`, `MeasurementsPage.tsx`.
- **Backend:** update a weigh-in; edit a finished workout when the request says it is a correction. No database change: the phone's sync already merges both.
- **Risks:** the logger relies on a finished workout being refused, so two devices do not overwrite each other. That refusal must stay for normal saves, and for assistants.
- **Done when:** in both apps a weigh-in and a finished workout can be corrected, the workout stays finished, and the correction shows on the other device after a sync.

### Phase 2b. One rule for each day's status
- **Files:** `DashboardService`, `WorkoutAnalyticsService`, `WeeklyAnalyticsService`, `AnalysisContextBuilder`, `rules.ts`, `phone-rules.json`, `next-up/model.ts`, and the places that show weekly counts.
- **Backend:** the rule and counts in section 6.10, in one place. The week strip, "workouts done", missed count, AI context and assistant summary all read it. No database change.
- **Risks:** "Workouts done" will drop for weeks with missed days that have no record. The readiness verdict and AI advice use that number and may change. This is a correction.
- **Done when:** every case in 6.10 passes in Java and TypeScript, and the week strip never disagrees with a count beside it.

### Phase 3. Shared navigation
- **Files:** `app/navigation.ts`, `router.tsx`, `AppShell.tsx`, `PhoneNav.tsx`, `QuickActions.tsx`, `shared.tsx` (tabs, back button on web), `index.css`, `MorePage.tsx`, `PhoneMore.tsx`, `SettingsPage.tsx`, `ProgressPage.tsx`, `workouts/links.ts`, and links in moved pages. Java files stay as they are.
- **Backend:** none.
- **Content:** pages move with their current content. The + button and the entry pages stay until phase 4 replaces them.
- **Risks:** widgets and reminders open old addresses. A missed redirect means a dead end.
- **Done when:** both apps show the same four sections and tabs; every row in table 4.1 has a passing redirect test, except those that point to the check-in, which arrive in phase 4; the sidebar has no scrollbar at 1024 × 600; each phone widget, reminder and notification opens the right screen.

### Phase 4. Today
Two releases, so each stays small.
- **4a. Day and check-in.** Files: `TodayPage.tsx`, a new `features/today/`, `PhoneToday.tsx` and `features/dashboard/` (removed), `DailyLogPage.tsx` (its form becomes the check-in), `store.ts`. Backend: `GET /api/days?from&to`, a thin address for the existing `DashboardService.getDays`, so other weeks can be shown.
- **4b. Workout.** Files: `WorkoutsPage.tsx`, `WorkoutLogger.tsx`, `draftStorage.ts`, `LiveWorkoutBar.tsx` (shared), `index.css`. The web gets the phone's logger. Backend: add set count, kg and new-record count to workout responses.
- **Risks:** this is the largest visual change. The logger's styles are written for narrow screens and need a wide layout. The new-record count also needs a shared Java and TypeScript case.
- **Done when:** every state in 6.3 can be reached in both apps; a web workout survives a refresh; a check-in saved on one device shows on the other after a sync; a coming day cannot be logged; the + button is gone and its addresses redirect.

### Phase 2c. Delete a weigh-in or a workout
Comes after 4b.
- **Files:** a new migration for remembered deletions; `BodyMetricController`, `WorkoutController` and their services; `SyncRequest`, `SyncService`; `store.ts`, `Attention.tsx`, `WorkoutDetailPage.tsx`, the check-in, and the phone's photo storage.
- **Backend:** delete a weigh-in or a workout, and the deletion rules in section 9. New sync changes for both.
- **Risks:** deleting is permanent. It asks first and names the record. A conflict handled wrongly would lose data, so each row of the table in section 9 gets a test.
- **Done when:**
  - The backup rule above is met.
  - A deletion on either device disappears from the other after a sync, also when it was made offline or sent twice.
  - An old copy on the other device never brings a record back.
  - An unsynced edit to a deleted record shows under changes needing a decision, and both choices work.

**Pause here.** Use the app for two weeks, then decide on the phases below.

### Phase 5. Training and Progress
- **Files:** `WorkoutsPage.tsx`, `WorkoutTable.tsx`, `HistoryCards.tsx`, `RoutinesPage.tsx`, `TrainingYearPage.tsx`, `MeasurementsPage.tsx`, `ProgressPage.tsx`, `AnalysisPage.tsx`, `TrendChart.tsx`, a new daily log history, `AiPrompts.java`.
- **Backend:** ask for a shorter analysis of about 250 words. Saved analyses stay readable.
- **Risks:** old analyses are long, so folding must handle both lengths.
- **Done when:** both apps show the same totals for the same workout; no "Unavailable" is left; past daily logs can be browsed and opened; the first screen of AI analysis shows three actions and its week.

### Phase 6. You, with editable goals
- **Files:** new migration and `Goals` entity, repository, service and controller; `FitnessGoals` and its users; `SyncRequest`, `SyncService`; `store.ts`, `rules.ts`, `GoalsPage.tsx`, `SettingsList.tsx`, `AiSettingsPage.tsx`, `McpPage.tsx`, `local/settings/*`, `deploy/README.md`.
- **Backend:** one saved row of goals, copied once from the current private settings at first start, then edited through `GET` and `PUT /api/goals` and a new sync change.
- **Risks:** the first start must copy the existing goals exactly and refuse to start without them, as now. After that the environment values are ignored, which the deploy guide must say.
- **Done when:** a goal changed on either device shows on both, also after being offline; the settings pages match 6.8; technical fields are under Advanced; the backup rule above is met.

### Phase 7. Away from home
- **Files:** `deploy/README.md` only, unless testing finds a problem.
- **Done when:** with Wi-Fi off, the phone syncs on mobile data, and port 4175 is unreachable from the public internet.
- It depends on nothing else, so it can happen any time.

### Phase 8. Polish
- **Files:** `index.css`, `ui.tsx`, `frontend/docs/design/DESIGN.md`, `AGENTS.md` (it points to `docs/design/`, but the guide is in `frontend/docs/design/`).
- **Content:** apply the type scale, target sizes and words from section 8 everywhere; delete unused styles; update the design guide.
- **Done when:** no web control is under 44 px, none of the "Not" words remain, and both apps look like one product side by side.

---

## 11. Not doing, and not verified

**Decided not to do**

| Not doing | Why |
|---|---|
| A rewrite or a native app | The apps already share their code. The problems are structure and rules. |
| A Profile page | Nothing would use it |
| Pounds, inches or other units | One user, one set of units |
| Generating AI analysis from the phone | It takes minutes and runs on the PC. It would need a queue. |
| Showing a running workout on both devices | It needs a live connection for a rare case |
| Merging weight and daily log in the database | One form gives the same result without moving data |
| A public address or a login | A private network is simpler and safer for one person |
| A dashboard with charts on Today | It would bring back the overload |
| Data export | Useful, but new. Ask for it separately. |
| Rest timer or pausing a workout | Not part of making things simpler |
| Showing the readiness verdict | The PC calculates it, but it reads as an instruction without explanation. The AI analysis explains it. |

**Not verified**
- The phone app on a real phone. No phone was connected, so I ran its real screens in a browser with stand-ins for Android. Camera, share, notifications, widgets, the lock screen and Health Connect were read in code only.
- These were read in code only: the camera, photo screens with a photo, "changes needing a decision", pairing again, "nothing scheduled" on Today, and most delete dialogs.
- Only some pages were opened in light mode on the phone (Today, Progress, More, Daily log) and at 1024 px (Today, Log workout, Measurements, Settings). In the narrow website I opened only Today and More.
- Tailscale. It is not installed here, so phase 7 is a plan, not a tested setup.
- The click count for a web workout assumes the keyboard moves between fields within a set.
- Whether your installed phone app matches this branch.
- The 6-hour limit for a forgotten workout and the 250-word analysis are my choices, not tested values.
