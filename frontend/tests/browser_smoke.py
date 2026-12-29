"""Chromium smoke test. All /api requests are intercepted with synthetic data."""
import os
import re
from collections import Counter
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get("BODY_DASHBOARD_TEST_URL", "http://127.0.0.1:4179")
OUTPUT = os.environ.get("BODY_DASHBOARD_TEST_SCREENSHOTS")
AXE = os.environ.get("BODY_DASHBOARD_TEST_AXE")
TODAY = "2026-12-10"
START = "2026-12-07"
END = "2026-12-13"
STAMP = "2026-12-10T10:35:00Z"

ROWS = [
    {"id": 7, "date": "2026-12-09", "workoutType": "REST", "status": "COMPLETED"},
    {"id": 6, "date": "2026-12-07", "workoutType": "UPPER_A", "status": "COMPLETED"},
    {"id": 5, "date": "2026-12-06", "workoutType": "LOWER_A", "status": "MISSED"},
    {"id": 4, "date": "2026-12-05", "workoutType": "LOWER_B", "status": "COMPLETED"},
    {"id": 3, "date": "2026-12-04", "workoutType": "UPPER_B", "status": "COMPLETED"},
    {"id": 2, "date": "2026-12-03", "workoutType": "UPPER_A", "status": "COMPLETED"},
    {"id": 1, "date": "2026-12-02", "workoutType": "REST", "status": "COMPLETED"},
    {"id": 8, "date": "2026-12-01", "workoutType": "LOWER_B", "status": "PLANNED"},
]
SETS = [
    {"id": 61, "setNumber": 1, "weightKg": 22.5, "reps": 10, "rir": 2, "warmup": False},
    {"id": 62, "setNumber": 2, "weightKg": 25, "reps": 8, "rir": 1, "warmup": False},
]
EXERCISES = [{"id": 52, "exerciseName": "Incline dumbbell press", "orderIndex": 1, "sets": SETS}]
WORKOUTS = [
    dict(row, exercises=EXERCISES if row["id"] == 6 else [], createdAt=STAMP, updatedAt=STAMP,
         notes="Controlled tempo on the press." if row["id"] == 6 else None)
    for row in ROWS
]
METRICS = [
    {"id": i, "date": day, "weightKg": weight, "waistCm": 81.4 if i == 4 else None,
     "bodyFatPercentage": 19.6 if i == 3 else None, "createdAt": STAMP}
    for i, day, weight in [(4, TODAY, 72.6), (3, "2026-12-09", 73.1), (2, "2026-12-08", 73), (1, START, 73.4)]
]
DAILY = {
    "id": 44, "date": TODAY, "sleepMinutes": 450, "steps": 0,
    "energy": "AVERAGE", "painNotes": None, "recoveryNotes": "Walked after lunch.",
    "estimatedCalories": 2180, "estimatedProteinGrams": 126, "createdAt": STAMP, "updatedAt": STAMP,
}
PLAN_EXERCISES = [
    {"name": name, "sets": count, "setPrescription": None, "reps": reps, "rir": "2", "rest": "2 min", "notes": None}
    for name, count, reps in [
        ("Incline dumbbell press", 3, "8–10"), ("Chest-supported row", 3, "10–12"),
        ("Lat pulldown", 3, "10–12"), ("Dumbbell lateral raise", 3, "12–15"),
        ("Cable triceps extension", 2, "12–15"), ("Incline dumbbell curl", 2, "10–12"),
    ]
]
WEEK_TYPES = ["UPPER_A", "LOWER_A", "REST", "UPPER_B", "LOWER_B", "REST", "REST"]
PLAN_TITLES = dict(UPPER_A="Upper body A", UPPER_B="Upper body B", LOWER_A="Lower body A", LOWER_B="Lower body B", REST="Rest day")
ROUTINES = [
    {"id": f"00000000-0000-4000-8000-00000000000{i}", "name": name, "exercises": PLAN_EXERCISES, "archived": False, "editedAt": STAMP}
    for i, name in enumerate(["UPPER_A", "LOWER_A", "UPPER_B", "LOWER_B"], 1)
]
DAY_NAMES = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]
ANALYSIS = {
    "summary": "Your weight is moving gradually toward your target. Keep the next upper-body session steady and prioritize a full night of sleep before increasing load.",
    "knownFacts": ["Latest weight: 72.6 kg", "Average sleep: 7.4 hours", "Completed workouts: 1", "Adherence: 100%"],
    "interpretation": ["Sleep has been consistent on logged days."],
    "strengths": ["The previous upper-body session included working sets."],
    "concerns": [],
    "recommendations": ["Repeat the current press load for the next session."],
    "dataGaps": [{"code": "AVERAGE_STEPS_UNAVAILABLE", "message": "One day has no recorded step count."}],
    "freshness": {"previousWeek": False, "updatedSinceGenerated": False},
    "generatedAt": STAMP,
}


class MockApi:
    def __init__(self):
        self.calls = Counter()
        self.fail = Counter()
        self.writes = []
        self.workouts = [dict(row) for row in WORKOUTS]
        self.metrics = [dict(row) for row in METRICS]
        self.daily = {TODAY: dict(DAILY)}
        self.routines = [dict(row) for row in ROUTINES]
        ids = {row["name"]: row["id"] for row in ROUTINES}
        self.schedule = {day: ids.get(kind) for day, kind in zip(DAY_NAMES, WEEK_TYPES)}

    def handle(self, route):
        request = route.request
        url = urlparse(request.url)
        path, params, method = url.path, parse_qs(url.query), request.method
        key = (method, path)
        self.calls[key] += 1
        if self.fail[key]:
            self.fail[key] -= 1
            return route.fulfill(status=503, json={"message": "Temporary failure"})

        if method != "GET":
            data = request.post_data_json
            self.writes.append((method, path, data))
            if path == "/api/body-metrics":
                result = dict(data, id=99, createdAt=STAMP)
                self.metrics.insert(0, result)
            elif path.startswith("/api/daily-logs/"):
                day = path.rsplit("/", 1)[-1]
                result = dict(data, id=44, date=day, createdAt=STAMP, updatedAt=STAMP)
                self.daily[day] = result
            elif path == "/api/workouts":
                result = dict(data, id=99, createdAt=STAMP, updatedAt=STAMP)
                for exercise_id, exercise in enumerate(result["exercises"], 1):
                    exercise["id"] = exercise_id
                    for set_id, workout_set in enumerate(exercise["sets"], 1):
                        workout_set["id"] = set_id
                self.workouts.insert(0, result)
            elif path.endswith("/status"):
                workout_id = int(path.split("/")[-2])
                result = next(row for row in self.workouts if row["id"] == workout_id)
                result.update(data)
            elif path == "/api/workouts/8" and method == "PUT":
                result = next(row for row in self.workouts if row["id"] == 8)
                result.update({key: value for key, value in data.items() if key != "status"})
            elif path.startswith("/api/routines/"):
                result = dict(data, id=path.rsplit("/", 1)[-1], editedAt=STAMP)
                self.routines = [row for row in self.routines if row["id"] != result["id"]] + [result]
            elif path == "/api/schedule":
                self.schedule.update(data)
                result = self.schedule
            elif path == "/api/ai-analysis/weekly":
                assert data == {}
                result = ANALYSIS
            else:
                raise AssertionError(f"Unexpected mocked write {method} {path}")
            return route.fulfill(status=201 if method == "POST" and path != "/api/ai-analysis/weekly" else 200, json=result)

        if path == "/api/dashboard":
            result = {
                "today": {"date": TODAY, "dailyLog": self.daily.get(TODAY)},
                "body": {"currentWeightKg": 72.6, "activeTargetKg": 70, "weightRemainingKg": 2.6,
                         "goal": {"baselineDate": "2026-11-01", "baselineWeightKg": 76.2,
                                  "stage1TargetKg": 70, "stage2MinKg": 67, "stage2MaxKg": 69,
                                  "calorieTargetKcal": 2100, "estimatedMaintenanceMinKcal": 2450,
                                  "estimatedMaintenanceMaxKcal": 2550, "minWeightLossKgPerWeek": 0.25,
                                  "maxWeightLossKgPerWeek": 0.5}, "recentMetrics": self.metrics},
                "training": {"latestWorkout": self.workouts[0], "completedThisWeek": 1, "missedThisWeek": 0},
                "week": [{"date": str(date.fromisoformat(START) + timedelta(days=index)),
                          "status": ["DONE", "MISSED", "REST", "TODAY", "PLANNED", "REST", "REST"][index],
                          "plannedWorkoutType": kind, "workoutType": kind,
                          "session": next((row for row in self.workouts if row["date"] == str(date.fromisoformat(START) + timedelta(days=index))), None),
                          "sleepMinutes": DAILY["sleepMinutes"] if index == 3 else None,
                          "steps": DAILY["steps"] if index == 3 else None,
                          "estimatedCalories": DAILY["estimatedCalories"] if index == 3 else None,
                          "weightKg": next((row["weightKg"] for row in self.metrics if row["date"] == str(date.fromisoformat(START) + timedelta(days=index))), None)}
                         for index, kind in enumerate(WEEK_TYPES)],
            }
        elif path == "/api/analytics/weekly":
            result = {
                "period": {"start": START, "end": END}, "body": {"latestWeightKg": 72.6, "weightChangeKg": -0.8},
                "recovery": {"averageSleepHours": 7.4, "averageSteps": 7450, "sleepDaysLogged": 4, "stepsDaysLogged": 3},
                "training": {"completedWorkouts": 1, "missedWorkouts": 0, "adherencePercentage": 100},
                "decision": {"verdict": "PROCEED", "sufficientData": True, "factors": []},
            }
        elif path.startswith("/api/training-plans/"):
            day = path.rsplit("/", 1)[-1]
            workout_type = params.get("workoutType", [WEEK_TYPES[date.fromisoformat(day).weekday()]])[0]
            is_rest = workout_type == "REST"
            result = {
                "date": day, "dayOfWeek": date.fromisoformat(day).strftime("%A").upper(), "workoutType": workout_type,
                "type": "rest" if is_rest else "training", "title": PLAN_TITLES.get(workout_type, workout_type),
                "subtitle": "Walking and mobility" if is_rest else "Chest, back, shoulders and arms",
                "warmup": [] if is_rest else ["Start with light working movements."],
                "exercises": [] if is_rest else PLAN_EXERCISES,
                "guardrails": [], "optional": [],
            }
        elif path == "/api/routines":
            result = self.routines
        elif path == "/api/schedule":
            result = self.schedule
        elif path == "/api/analytics/training-days":
            days = [{"date": "2026-12-07", "sets": 2, "volumeKg": 425}, {"date": "2026-11-30", "sets": 6, "volumeKg": 1200}]
            result = {"firstDate": "2026-11-30", "days": sorted(self.filter_dates(days, params), key=lambda row: row["date"])}
        elif path == "/api/settings/ai":
            result = {"config": {"provider": "NONE", "claudeModel": "", "codexModel": "", "apiModel": "", "apiBaseUrl": "https://api.example.com/v1", "apiTimeoutSeconds": 30, "cliTimeoutSeconds": 180}, "apiKeyConfigured": False, "source": "environment"}
        elif path == "/api/settings/ai/status":
            result = []
        elif path == "/api/workouts/last-exercise":
            result = {"workoutId": 6, "date": "2026-12-07", "sets": SETS} if params.get("name", [""])[0].strip().lower() == "incline dumbbell press" else None
        elif path == "/api/workouts/page":
            page, size = int(params["page"][0]), int(params["size"][0])
            result = {"workouts": self.workouts[page * size:(page + 1) * size], "page": page,
                      "pageSize": size, "totalElements": len(self.workouts), "totalPages": (len(self.workouts) + size - 1) // size}
        elif path == "/api/workouts":
            result = self.filter_dates(self.workouts, params)
        elif path.startswith("/api/workouts/"):
            result = next((row for row in self.workouts if row["id"] == int(path.rsplit("/", 1)[-1])), None)
        elif path == "/api/body-metrics":
            result = self.filter_dates(self.metrics, params)
        elif path == "/api/daily-logs":
            result = self.filter_dates(list(self.daily.values()), params)
        elif path.startswith("/api/daily-logs/"):
            result = self.daily.get(path.rsplit("/", 1)[-1])
        elif path == "/api/ai-analysis/weekly/latest":
            result = ANALYSIS
        else:
            raise AssertionError(f"Unexpected mocked request {method} {path}")
        route.fulfill(status=200 if result is not None else 404, json=result)

    @staticmethod
    def filter_dates(rows, params):
        return [row for row in rows if params.get("from", [""])[0] <= row["date"] <= params.get("to", ["9999"])[0]]


def install_mock(context, mock):
    origin = urlparse(BASE)

    def intercept(route):
        url = urlparse(route.request.url)
        if (url.scheme, url.netloc) != (origin.scheme, origin.netloc):
            return route.abort()
        if url.path.startswith("/api/"):
            return mock.handle(route)
        route.continue_()

    context.route("**/*", intercept)


ROUTES = [
    ("/", "Today", "Training week"),
    ("/workouts", "Workouts", "Session history"),
    ("/workouts/6", "Upper A", "Session status"),
    ("/measurements", "Measurements", "Measurement history"),
    ("/daily-log", "Thursday, December 10, 2026", "Sleep and activity"),
    (f"/daily-log/{TODAY}", "Thursday, December 10, 2026", "Recovery"),
    ("/analysis", "AI analysis", "Recorded facts"),
    ("/settings", "Settings", "AI connector"),
    ("/routines", "Routines", "Your week"),
    ("/routines/new", "New routine", "Exercises"),
    (f"/routines/{ROUTINES[0]['id']}", "Edit routine", "Exercises"),
    ("/training-year", "Training year", None),
    ("/unknown-path", "Page not found", None),
    (f"/workouts?log={TODAY}", "Log workout", "Exercises"),
]


# These look different on a phone.
PHONE_ROUTES = {
    "/": ("Today, Thursday", "Upper B"),
    f"/workouts?log={TODAY}": ("Incline dumbbell press", None),
    "/daily-log": ("Daily log", "Sleep and activity"),
    f"/daily-log/{TODAY}": ("Daily log", "Recovery"),
}
PHONE_ONLY = [("/progress", "Progress", "Weight"), ("/more", "More", "Preferences"), ("/settings/goals", "Goals", "Calories"),
              (f"/workouts?log={TODAY}&form", "Log workout", "Exercises")]


def check_width(page):
    size = page.evaluate("({ width: innerWidth, scroll: document.documentElement.scrollWidth })")
    assert size["scroll"] <= size["width"], size


def verify_matrix(browser):
    for theme in ("light", "dark"):
        for width in (1440, 1280, 390, 360):
            ctx = browser.new_context(viewport={"width": width, "height": 900}, color_scheme=theme,
                                      reduced_motion="reduce", timezone_id="Asia/Manila")
            install_mock(ctx, MockApi())
            page = ctx.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            phone = width < 768
            for path, title, section in ROUTES + (PHONE_ONLY if phone else []):
                if phone and path in PHONE_ROUTES:
                    title, section = PHONE_ROUTES[path]
                page.goto(BASE + path, wait_until="networkidle")
                expect(page.get_by_role("heading", level=1, name=title, exact=True)).to_be_visible()
                expect(page.locator("html")).to_have_attribute("data-theme", theme)
                if section:
                    expect(page.get_by_role("heading", name=section, exact=True)).to_be_visible()
                if path == "/":
                    day = "Tuesday, December 8, 2026, Lower A, Missed" if phone else "Tue 8 Lower A Missed"
                    expect(page.get_by_role("button", name=day)).to_be_visible()
                    expect(page.get_by_role("link", name="Start workout")).to_be_visible()
                    latest = "72.6 kg today" if phone else "Latest 72.6 kg"
                    expect(page.get_by_text(latest, exact=False)).to_be_visible()
                if path == "/workouts/6":
                    expect(page.get_by_text("Completed workout details are read-only.")).to_be_visible()
                if path == "/daily-log":
                    expect(page.get_by_label("Steps", exact=True)).to_have_value("0")
                check_width(page)
                if AXE:
                    page.add_script_tag(path=AXE)
                    violations = page.evaluate("""async () => (await axe.run({runOnly: {type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa']}})).violations
                        .map(v => [v.id, v.nodes.map(n => [n.target, n.failureSummary])])""")
                    assert not violations, (theme, width, path, violations)
                if OUTPUT:
                    destination = Path(OUTPUT)
                    destination.mkdir(parents=True, exist_ok=True)
                    name = path.strip("/").replace("/", "-").replace("?", "-") or "today"
                    page.screenshot(path=str(destination / f"{name}-{theme}-{width}.png"), full_page=True)
            assert not errors, errors
            print(f"{theme} {width}px: {len(ROUTES)} routes, no page overflow or uncaught errors")
            ctx.close()


def verify_workflows(browser):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark",
                              reduced_motion="reduce", timezone_id="Asia/Manila")
    mock = MockApi()
    install_mock(ctx, mock)
    page = ctx.new_page()
    page.goto(BASE, wait_until="networkidle")
    page.keyboard.press("Tab")
    expect(page.get_by_role("link", name="Skip to content")).to_be_focused()
    page.keyboard.press("Enter")
    expect(page.get_by_role("main")).to_be_focused()
    page.get_by_role("button", name="Collapse sidebar").click()
    expect(page.get_by_role("button", name="Expand sidebar")).to_be_visible()
    page.get_by_role("button", name="Expand sidebar").click()
    page.get_by_role("button", name="Switch to light mode").click()
    page.reload(wait_until="networkidle")
    expect(page.locator("html")).to_have_attribute("data-theme", "light")

    page.get_by_role("tab", name="Weight").focus()
    page.keyboard.press("ArrowRight")
    expect(page.get_by_role("tab", name="Sleep")).to_have_attribute("aria-selected", "true")
    expect(page.get_by_text("Latest 7.5 h", exact=False)).to_be_visible()
    page.get_by_role("button", name="View chart data").click()
    expect(page.get_by_role("table", name="Sleep chart data")).to_be_visible()
    page.get_by_role("tab", name="Steps").click()
    expect(page.get_by_text("Latest 0 steps", exact=False)).to_be_visible()
    page.get_by_role("tab", name="Calories").click()
    expect(page.get_by_text("Daily target 2,100 kcal", exact=False)).to_be_visible()

    page.get_by_role("link", name="Start workout").click()
    expect(page.get_by_text("Last session · Dec 7, 2026")).to_be_visible()
    load = page.get_by_label("Set 1 Load (kg)", exact=True)
    load.fill("20")
    load.press("Enter")
    reps = page.get_by_label("Set 1 Reps", exact=True)
    expect(reps).to_be_focused()
    page.get_by_role("button", name="Save workout", exact=True).click()
    expect(page.get_by_text("Enter a value.")).to_be_visible()
    reps.fill("10")
    page.get_by_label("Set 1 RIR", exact=True).fill("2")
    page.get_by_role("button", name="Copy previous set").click()
    expect(page.get_by_label("Set 2 Load (kg)", exact=True)).to_have_value("20")
    expect(page.get_by_label("Set 2 Reps", exact=True)).to_have_value("10")
    page.get_by_role("button", name="Add set", exact=True).click()
    expect(page.get_by_label("Set 3 Load (kg)", exact=True)).to_be_focused()
    page.get_by_role("button", name="Add exercise").click()
    picker = page.get_by_role("dialog", name="Add exercises")
    picker.get_by_label("Search exercises").fill("Cable row")
    picker.get_by_role("button", name="Use “Cable row”").click()
    picker.get_by_role("button", name="Add Cable row").click()
    expect(picker).to_be_hidden()
    page.get_by_role("button", name="Save workout", exact=True).click()
    expect(page.get_by_role("heading", level=1, name="Upper B")).to_be_visible()
    recorded = mock.writes[-1][2]
    assert [row["weightKg"] for row in recorded["exercises"][0]["sets"]] == [20, 20]
    assert recorded["exercises"][1]["exerciseName"] == "Cable row"

    page.goto(BASE + "/workouts", wait_until="networkidle")
    page.get_by_role("button", name="Next page", exact=True).click()
    expect(page.get_by_text("Page 2 of 2")).to_be_visible()
    page.get_by_label("Status", exact=True).click()
    page.get_by_role("option", name="Missed", exact=True).click()
    expect(page.get_by_text("1 session", exact=True)).to_be_visible()
    page.get_by_role("link", name="Lower A").click()
    page.get_by_role("combobox", name="Update status").click()
    page.get_by_role("option", name="Planned").click()
    page.get_by_role("button", name="Update status").click()
    expect(page.get_by_text("Workout status updated.")).to_be_visible()

    page.goto(BASE + "/workouts/8", wait_until="networkidle")
    page.get_by_role("button", name="Edit workout").click()
    page.get_by_label("Session notes").fill("New session notes.")
    page.get_by_role("button", name="Save changes").click()
    expect(page.get_by_text("New session notes.", exact=True)).to_be_visible()

    rest_date = str(date.fromisoformat(TODAY) + timedelta(days=2))
    mock.fail[("GET", f"/api/training-plans/{rest_date}")] = 1
    page.goto(f"{BASE}/workouts?log={rest_date}", wait_until="networkidle")
    page.get_by_role("button", name="Retry", exact=True).click()
    expect(page.get_by_role("button", name="Save rest day")).to_be_visible()
    page.get_by_role("button", name="Save rest day").click()
    expect(page.get_by_role("heading", level=1, name="Rest")).to_be_visible()
    assert mock.writes[-1][2]["exercises"] == []

    page.goto(BASE + "/measurements", wait_until="networkidle")
    add = page.get_by_role("button", name="Add measurement")
    add.click()
    dialog = page.get_by_role("dialog", name="Add measurement")
    expect(dialog).to_be_visible()
    for _ in range(6):
        page.keyboard.press("Tab")
        assert dialog.evaluate("(node) => node.contains(document.activeElement)")
    page.keyboard.press("Escape")
    expect(add).to_be_focused()
    add.click()
    dialog.get_by_role("button", name="Save measurement").click()
    expect(dialog.get_by_text("Enter a value.")).to_be_visible()
    dialog.get_by_label("Weight (kg)").fill("72.5")
    dialog.get_by_role("button", name="Save measurement").click()
    expect(dialog).to_be_hidden()
    expect(page.get_by_text("Measurement saved.")).to_be_visible()

    page.goto(f"{BASE}/daily-log/{TODAY}", wait_until="networkidle")
    page.get_by_label("Sleep (hours)").fill("25")
    page.get_by_role("button", name="Save daily log").click()
    expect(page.get_by_text("Enter a value from 0 to 24.")).to_be_visible()
    page.get_by_label("Sleep (hours)").fill("8")
    page.get_by_label("Estimated protein (g)").fill("")
    mock.fail[("PUT", f"/api/daily-logs/{TODAY}")] = 1
    page.get_by_role("button", name="Save daily log").click()
    expect(page.get_by_role("alert")).to_contain_text("server could not complete")
    page.get_by_role("button", name="Retry", exact=True).first.click()
    notice = page.get_by_text("Daily log saved.")
    expect(notice).to_be_visible()
    save_daily = page.get_by_role("button", name="Save daily log")
    save_daily.focus()
    page.keyboard.press("Alt+t")
    expect(page.locator("[data-sonner-toaster]")).to_be_focused()
    page.keyboard.press("Tab")
    assert page.locator("[data-sonner-toaster]").evaluate("(node) => node.contains(document.activeElement)")
    page.keyboard.press("Escape")
    expect(notice).to_be_hidden()
    expect(save_daily).to_be_focused()
    saved = mock.writes[-1][2]
    assert saved["sleepMinutes"] == 480 and saved["steps"] == 0 and saved["estimatedProteinGrams"] is None
    page.get_by_role("link", name="Previous day").click()
    expect(page.get_by_text("No entry", exact=True)).to_be_visible()
    expect(page.get_by_label("Steps", exact=True)).to_have_value("")

    page.goto(BASE + "/analysis", wait_until="networkidle")
    mock.fail[("POST", "/api/ai-analysis/weekly")] = 1
    page.get_by_role("button", name="Generate weekly analysis").click()
    page.get_by_role("button", name="Retry", exact=True).first.click()
    expect(page.get_by_text("Weekly analysis saved.")).to_be_visible()

    quick_actions = page.get_by_role("button", name="Quick actions", exact=True)
    quick_actions.focus()
    page.keyboard.press("Control+k")
    palette = page.get_by_role("dialog", name="Quick actions")
    expect(palette).to_be_visible()
    expect(palette.get_by_role("combobox")).to_be_focused()
    page.keyboard.press("Escape")
    expect(quick_actions).to_be_focused()
    quick_actions.click()
    palette.get_by_role("combobox").fill("start")
    expect(palette.get_by_role("option", name="Start today’s workout")).to_have_attribute("aria-disabled", "false")
    palette.get_by_role("combobox").press("Enter")
    expect(page.get_by_role("heading", level=1, name="Log workout")).to_be_visible()

    ctx.close()
    print("Desktop workflows: keyboard, charts, filtering, set entry, edits, status, validation, writes and retries passed")

    mobile = browser.new_context(viewport={"width": 360, "height": 760}, is_mobile=True, has_touch=True,
                                 color_scheme="dark", reduced_motion="reduce")
    mock = MockApi()
    install_mock(mobile, mock)
    page = mobile.new_page()
    page.goto(BASE, wait_until="networkidle")
    page.get_by_role("button", name="Log", exact=True).tap()
    chooser = page.get_by_role("dialog", name="What are you logging?")
    expect(chooser).to_be_visible()
    page.go_back()
    expect(chooser).to_be_hidden()
    page.get_by_role("button", name="Log", exact=True).tap()
    chooser.get_by_role("link", name="Workout").tap()
    expect(page.get_by_label("weight", exact=True)).to_have_value("22.5")
    for name in ("More weight", "Log set 1", "0"):
        box = page.get_by_role("button", name=name, exact=True).bounding_box()
        assert box["width"] >= 48 and box["height"] >= 48, (name, box)
    page.get_by_role("button", name="More weight").tap()
    page.get_by_role("button", name="Log set 1").tap()
    expect(page.get_by_text("Saved on this phone", exact=True)).to_be_visible()
    page.reload(wait_until="networkidle")
    expect(page.get_by_role("button", name="Change set 1, 25 × 10")).to_be_visible()
    page.get_by_role("button", name="Finish").tap()
    page.get_by_role("button", name="Save workout").tap()
    page.wait_for_url(re.compile(r"/workouts/\d+$"))
    expect(page.get_by_role("heading", level=1, name="Upper B")).to_be_visible()
    [recorded] = mock.writes[-1][2]["exercises"][0]["sets"]
    assert (recorded["weightKg"], recorded["reps"], recorded["rir"], recorded["warmup"]) == (25, 10, 2, False)
    page.goto(BASE, wait_until="networkidle")
    expect(page.get_by_role("link", name="Continue workout")).to_have_count(0)

    page.goto(f"{BASE}/workouts?log={TODAY}&form", wait_until="networkidle")
    page.get_by_role("button", name="Rest day", exact=True).click()
    page.get_by_role("button", name="Save rest day").click()
    expect(page.get_by_role("heading", level=1, name="Rest")).to_be_visible()
    page.goto(BASE + "/measurements", wait_until="networkidle")
    add = page.get_by_role("button", name="Add measurement")
    add.tap()
    sheet = page.get_by_role("dialog", name="Add measurement")
    expect(sheet).to_be_visible()
    expect(sheet.get_by_label("Weight (kg)")).to_be_focused()
    page.keyboard.press("Escape")
    expect(sheet).to_be_hidden()
    expect(add).to_be_focused()
    add.tap()
    sheet.get_by_label("Weight (kg)").fill("72.4")
    sheet.get_by_role("button", name="Save measurement").tap()
    expect(sheet).to_be_hidden()
    expect(page.get_by_text("Measurement saved.")).to_be_visible()
    check_width(page)
    mobile.close()
    print("Mobile workflows: log chooser, set logging that survives a reload, touch targets, rest-day write, sheet Escape, focus restore and mocked save passed")


def verify_routines(browser):
    for width in (1280, 390):
        phone = width < 768
        ctx = browser.new_context(viewport={"width": width, "height": 844}, reduced_motion="reduce", timezone_id="Asia/Manila",
                                  has_touch=phone, is_mobile=phone)
        mock = MockApi()
        install_mock(ctx, mock)
        page = ctx.new_page()
        page.goto(BASE + "/routines", wait_until="networkidle")
        page.get_by_role("link", name="New routine").click()
        page.get_by_role("button", name="Save routine").click()
        expect(page.get_by_text("Enter a name.")).to_be_visible()
        page.get_by_label("Name", exact=True).fill("upper a")
        expect(page.get_by_text("You already have a routine with this name.")).to_be_visible()
        page.get_by_label("Name", exact=True).fill("Push day")
        page.get_by_role("button", name="Add exercises").click()
        picker = page.get_by_role("dialog", name="Add exercises")
        for name in ("lateral raise", "incline dumbbell press"):
            picker.get_by_label("Search exercises").fill(name)
            # The list follows the typing a moment later.
            picker.locator(".exercise-row .phone-row").filter(has_text=re.compile(name, re.I)).first.click()
        picker.get_by_role("button", name=re.compile("^About ")).first.click()
        expect(picker.get_by_text("Works", exact=True)).to_be_visible()
        picker.get_by_role("button", name="All exercises").click()
        picker.get_by_role("button", name="Add 2 exercises").click()
        expect(picker).to_be_hidden()
        page.get_by_role("button", name=re.compile("^Dumbbell lateral raise", re.I)).click()
        sheet = page.get_by_role("dialog")
        sheet.get_by_role("button", name="More sets").click()
        sheet.get_by_role("button", name="10 to 15").click()
        sheet.get_by_role("button", name="Add rest").click()
        sheet.get_by_label("Rest between sets").fill("1 min")
        sheet.get_by_role("button", name="Next exercise").click()
        sheet = page.get_by_role("dialog", name="Incline dumbbell press")
        sheet.get_by_role("button", name="Move up").click()
        sheet.get_by_role("button", name="Done").click()
        expect(sheet).to_be_hidden()
        page.get_by_role("link", name="Workouts", exact=True).last.click()
        leaving = page.get_by_role("dialog", name="Leave without saving?")
        leaving.get_by_role("button", name="Cancel").click()
        check_width(page)
        page.get_by_role("button", name="Save routine").click()
        expect(page.get_by_text("Routine saved.")).to_be_visible()
        expect(page.get_by_text("Routine saved.")).to_be_hidden(timeout=10000)
        saved = mock.writes[-1][2]
        assert [(row["name"], row["sets"], row["reps"], row["rest"]) for row in saved["exercises"]] == [
            ("Incline dumbbell press", 2, "8-10", None), ("Dumbbell lateral raise", 4, "10-15", "1 min")], saved

        page.get_by_role("button", name="Monday").click()
        page.get_by_role("radio", name="Push day").click()
        expect(page.get_by_role("button", name=re.compile("^Monday.*Push day"))).to_be_visible()
        assert mock.writes[-1][1:] == ("/api/schedule", {"MONDAY": mock.routines[-1]["id"]}), mock.writes[-1]

        page.get_by_role("link", name="Push day").click()
        page.get_by_role("button", name="Duplicate").click()
        expect(page.get_by_label("Name", exact=True)).to_have_value("Push day copy")
        page.go_back()
        page.get_by_role("button", name="Delete").click()
        expect(page.get_by_text("Monday will become a rest day.")).to_be_visible()
        page.get_by_role("button", name="Delete routine").click()
        expect(page.get_by_text("Routine deleted.")).to_be_visible()
        assert mock.writes[-1][2]["archived"] is True
        ctx.close()
    print("Routines: create, name checks, sets and reps, order, unsaved changes, schedule, duplicate and delete passed at PC and phone width")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("BODY_DASHBOARD_TEST_CHROMIUM"))
        verify_matrix(browser)
        verify_workflows(browser)
        verify_routines(browser)
        browser.close()
