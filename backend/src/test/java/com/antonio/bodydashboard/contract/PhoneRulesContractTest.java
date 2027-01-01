package com.antonio.bodydashboard.contract;

import static org.assertj.core.api.Assertions.assertThat;

import com.antonio.bodydashboard.dto.BodyMetricRequest;
import com.antonio.bodydashboard.dto.DailyLogRequest;
import com.antonio.bodydashboard.dto.DashboardResponse;
import com.antonio.bodydashboard.dto.HabitTargetsResponse;
import com.antonio.bodydashboard.dto.TrainingPlanResponse;
import com.antonio.bodydashboard.dto.WorkoutRequest;
import com.antonio.bodydashboard.dto.WorkoutSummaryResponse;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.repository.ActivityRepository;
import com.antonio.bodydashboard.repository.BodyMetricRepository;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import com.antonio.bodydashboard.repository.MissedReasonRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.BodyMetricService;
import com.antonio.bodydashboard.service.DailyLogService;
import com.antonio.bodydashboard.service.DashboardService;
import com.antonio.bodydashboard.service.TrainingPlanService;
import com.antonio.bodydashboard.service.WeeklyAnalyticsService;
import com.antonio.bodydashboard.service.WorkoutService;
import com.antonio.bodydashboard.service.analytics.BodyAnalyticsService;
import com.antonio.bodydashboard.service.analytics.DayTrendsService;
import com.antonio.bodydashboard.service.analytics.FitnessGoals;
import com.antonio.bodydashboard.service.analytics.HabitService;
import com.antonio.bodydashboard.service.analytics.ReadinessDecisionService;
import com.antonio.bodydashboard.service.analytics.RecoveryAnalyticsService;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsService;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/** The phone repeats these rules offline. Its rules.test.ts runs the same cases, so a change here must be made there. */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class PhoneRulesContractTest {
    @Autowired
    ObjectMapper mapper;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    EntityManager entityManager;

    @Autowired
    FitnessGoals goals;

    @Autowired
    WorkoutService workouts;

    @Autowired
    DailyLogService dailyLogs;

    @Autowired
    BodyMetricService metrics;

    @Autowired
    TrainingPlanService plans;

    @Autowired
    WorkoutAnalyticsService workoutAnalytics;

    @Autowired
    BodyAnalyticsService bodyAnalytics;

    @Autowired
    RecoveryAnalyticsService recoveryAnalytics;

    @Autowired
    DayTrendsService dayTrends;

    @Autowired
    ReadinessDecisionService readiness;

    @Autowired
    WorkoutRepository workoutRepository;

    @Autowired
    DailyLogRepository dailyLogRepository;

    @Autowired
    BodyMetricRepository metricRepository;

    @Autowired
    MissedReasonRepository missedReasonRepository;

    @Autowired
    ActivityRepository activityRepository;

    @Test
    void sharedCasesHold() throws Exception {
        JsonNode contract = mapper.readTree(new ClassPathResource("contract/phone-rules.json").getInputStream());
        Map<String, Long> ids = new HashMap<>();
        Map<Long, String> keys = new HashMap<>();
        load(contract, ids, keys);

        for (JsonNode expected : contract.get("dashboards")) {
            LocalDate today = LocalDate.parse(expected.get("today").asString());
            assertThat(dashboard(today, keys)).as("dashboard on %s", today).isEqualTo(expected);
        }
        for (JsonNode expected : contract.get("weeks")) {
            LocalDate today = LocalDate.parse(text(expected.get("today")));
            // Another week than today's names a day in it.
            LocalDate date = expected.has("date") ? LocalDate.parse(text(expected.get("date"))) : today;
            ObjectNode actual = week(date, today);
            if (expected.has("date")) actual.put("date", date.toString());
            assertThat(actual).isEqualTo(expected);
        }
        for (JsonNode expected : contract.get("lastExercises")) {
            Long exclude = ids.get(expected.get("exclude").asString(""));
            var found = workouts.findLastExercise(
                    expected.get("name").asString(),
                    LocalDate.parse(expected.get("before").asString()),
                    exclude);
            assertThat(found.map(last -> keys.get(last.workoutId())).orElse(null))
                    .as("workout for %s", expected)
                    .isEqualTo(text(expected.get("workout")));
            List<Double> weights = new ArrayList<>();
            expected.get("weights").forEach(weight -> weights.add(weight.asDouble()));
            assertThat(found.map(last -> last.sets().stream()
                                    .map(set -> set.weightKg().doubleValue())
                                    .toList())
                            .orElse(List.of()))
                    .as("sets for %s", expected)
                    .isEqualTo(weights);
        }
        for (JsonNode expected : contract.get("planLookups")) {
            assertThat(plans.getForDate(
                                    LocalDate.parse(expected.get("date").asString()), text(expected.get("workoutType")))
                            .map(TrainingPlanResponse::title)
                            .orElse(null))
                    .as("plan for %s", expected)
                    .isEqualTo(text(expected.get("title")));
        }
        for (JsonNode expected : contract.get("trainingDays")) {
            ArrayNode days = mapper.createArrayNode();
            var actual = workoutAnalytics.trainingDays(
                    LocalDate.parse(text(expected.get("from"))), LocalDate.parse(text(expected.get("to"))));
            for (var day : actual.days()) {
                days.addObject()
                        .put("date", day.date().toString())
                        .put("sets", day.sets())
                        .set("volumeKg", plain(day.volumeKg()));
            }
            assertThat(days).as("training days from %s", expected.get("from")).isEqualTo(expected.get("days"));
            assertThat(actual.firstDate()).isEqualTo(LocalDate.of(2024, 2, 29));
        }
        var training = workoutAnalytics.summarizeWeek(LocalDate.of(2025, 12, 1), LocalDate.of(2026, 1, 31));
        ObjectNode volumes = mapper.createObjectNode();
        training.workoutVolumes()
                .forEach(volume -> volumes.set(keys.get(volume.workoutId()), plain(volume.totalVolume())));
        assertThat(volumes).isEqualTo(contract.get("volumes"));
        ObjectNode newRecords = mapper.createObjectNode();
        for (var workout : workouts.getAll()) {
            String key = keys.get(workout.id());
            newRecords.put(key, workout.newRecords());
            if (contract.get("volumes").has(key)) {
                assertThat(plain(workout.volumeKg()))
                        .as("volume of %s", key)
                        .isEqualTo(contract.get("volumes").get(key));
            }
            assertThat(workouts.getById(workout.id())).isEqualTo(workout);
        }
        assertThat(newRecords.properties())
                .containsExactlyInAnyOrderElementsOf(contract.get("newRecords").properties());
        for (JsonNode expected : contract.get("heaviestSets")) {
            var set = training.personalRecords().stream()
                    .filter(records ->
                            records.exerciseName().equals(expected.get("name").asString()))
                    .findFirst()
                    .orElseThrow()
                    .highestWeight()
                    .orElseThrow();
            assertThat(keys.get(set.workoutId()))
                    .isEqualTo(expected.get("workout").asString());
            assertThat(set.weightKg()).isEqualByComparingTo(number(expected.get("weightKg")));
            assertThat(set.reps()).isEqualTo(expected.get("reps").asInt());
        }
    }

    @Test
    void sharedWeekCountsHold() throws Exception {
        JsonNode contract = mapper.readTree(new ClassPathResource("contract/phone-rules.json").getInputStream());
        load(contract, new HashMap<>(), new HashMap<>());
        for (JsonNode expected : contract.get("weekCounts")) {
            workoutRepository.deleteAll();
            expected.get("workouts")
                    .forEach(workout -> workouts.create(mapper.convertValue(workout, WorkoutRequest.class)));
            LocalDate today = LocalDate.parse(text(expected.get("today")));
            JsonNode actual = week(today, today);
            for (String field : List.of(
                    "scheduledWorkouts",
                    "completedWorkouts",
                    "missedWorkouts",
                    "adherencePercentage",
                    "extraWorkouts")) {
                assertThat(actual.get(field))
                        .as("%s: %s", expected.get("name"), field)
                        .isEqualTo(expected.get(field));
            }
        }
    }

    @Test
    void sharedMovesHold() throws Exception {
        JsonNode contract = mapper.readTree(new ClassPathResource("contract/phone-rules.json").getInputStream());
        load(contract, new HashMap<>(), new HashMap<>());
        for (JsonNode expected : contract.get("weekMoves")) {
            String name = text(expected.get("name"));
            workoutRepository.deleteAll();
            jdbc.update("delete from workout_moves");
            expected.get("workouts")
                    .forEach(workout -> workouts.create(mapper.convertValue(workout, WorkoutRequest.class)));
            for (JsonNode move : expected.get("moves")) {
                jdbc.update(
                        "insert into workout_moves (from_date, to_date, workout_type, edited_at)"
                                + " values (?, ?, ?, current_timestamp)",
                        LocalDate.parse(text(move.get("fromDate"))),
                        LocalDate.parse(text(move.get("toDate"))),
                        text(move.get("workoutType")));
            }
            jdbc.update("delete from missed_reasons");
            for (JsonNode reason : expected.path("missedReasons")) {
                jdbc.update(
                        "insert into missed_reasons (date, reason, edited_at, updated_at)"
                                + " values (?, ?, current_timestamp, current_timestamp)",
                        LocalDate.parse(text(reason.get("date"))),
                        text(reason.get("reason")));
            }
            jdbc.update("delete from activities");
            for (JsonNode activity : expected.path("activities")) {
                jdbc.update(
                        "insert into activities (id, date, name, edited_at, updated_at)"
                                + " values (?, ?, ?, current_timestamp, current_timestamp)",
                        UUID.fromString(text(activity.get("id"))),
                        LocalDate.parse(text(activity.get("date"))),
                        text(activity.get("name")));
            }
            // The moves went around JPA, which would answer with the ones of the case before.
            entityManager.flush();
            entityManager.clear();
            LocalDate today = LocalDate.parse(text(expected.get("today")));
            List<DashboardResponse.Day> days = dashboard(today).week();
            ArrayNode actual = mapper.createArrayNode();
            for (DashboardResponse.Day day : days) {
                actual.add(day.status() + " " + day.workoutType()
                        + (day.movedTo() == null ? "" : " to " + day.movedTo())
                        + (day.movedFrom() == null ? "" : " from " + day.movedFrom())
                        + (day.canMoveTo() == null ? "" : " can " + day.canMoveTo())
                        + (day.missedReason() == null ? "" : " because " + day.missedReason())
                        + day.activities().stream()
                                .map(activity -> " and " + activity.name())
                                .collect(Collectors.joining()));
                // The plan of the day follows the move, also without a type to look it up by.
                if (day.movedFrom() != null) {
                    assertThat(plans.getForDate(day.date()).orElseThrow().workoutType())
                            .as(name)
                            .isEqualTo(day.workoutType());
                }
                if (day.movedTo() != null) {
                    assertThat(plans.getForDate(day.date()).orElseThrow().type())
                            .as(name)
                            .isEqualTo("rest");
                }
            }
            assertThat(actual).as(name).isEqualTo(expected.get("days"));
            JsonNode week = week(today, today);
            for (String field : List.of("scheduledWorkouts", "completedWorkouts", "missedWorkouts", "extraWorkouts")) {
                assertThat(week.get(field)).as("%s: %s", name, field).isEqualTo(expected.get(field));
            }
        }
    }

    @Test
    void sharedSleepTimingsHold() throws Exception {
        JsonNode contract = mapper.readTree(new ClassPathResource("contract/phone-rules.json").getInputStream());
        for (JsonNode expected : contract.get("sleepTimings")) {
            dailyLogRepository.deleteAll();
            dailyLogRepository.flush();
            for (JsonNode log : expected.get("logs")) {
                dailyLogRepository.save(mapper.convertValue(log, DailyLog.class));
            }
            Clock clock = Clock.fixed(
                    LocalDate.parse(text(expected.get("today"))).atTime(12, 0).toInstant(ZoneOffset.UTC),
                    ZoneOffset.UTC);
            var actual = new RecoveryAnalyticsService(clock, dailyLogRepository)
                    .sleepTiming(
                            LocalDate.parse(text(expected.get("from"))), LocalDate.parse(text(expected.get("to"))));
            ObjectNode result = mapper.valueToTree(actual);
            result.remove(List.of("from", "to"));
            ArrayNode nights = mapper.createArrayNode();
            actual.nights().forEach(night -> nights.add(night.date().toString()));
            result.set("nights", nights);
            assertThat(result).as(text(expected.get("name"))).isEqualTo(expected.get("expected"));
        }
    }

    @Test
    void sharedDayTrendsHold() throws Exception {
        JsonNode contract = mapper.readTree(new ClassPathResource("contract/phone-rules.json").getInputStream());
        for (JsonNode expected : contract.get("dayTrends")) {
            dailyLogRepository.deleteAll();
            dailyLogRepository.flush();
            metricRepository.deleteAll();
            metricRepository.flush();
            expected.get("logs").forEach(log -> dailyLogRepository.save(mapper.convertValue(log, DailyLog.class)));
            expected.get("metrics")
                    .forEach(metric -> metrics.create(mapper.convertValue(metric, BodyMetricRequest.class)));
            LocalDate date = LocalDate.parse(text(expected.get("date")));
            String name = text(expected.get("name"));

            var actual = dayTrends.trends(date);
            ObjectNode result = mapper.valueToTree(actual);
            assertThat(text(result.remove("date"))).isEqualTo(date.toString());
            ObjectNode weight = (ObjectNode) result.get("weight");
            weight.set("averageKg", plain(actual.weight().averageKg()));
            weight.set("weekBeforeKg", plain(actual.weight().weekBeforeKg()));
            ArrayNode points = weight.putArray("points");
            actual.weight().points().forEach(point -> points.addObject()
                    .put("date", point.date().toString())
                    .<ObjectNode>set("weightKg", plain(point.weightKg()))
                    .set("averageKg", plain(point.averageKg())));
            assertThat(result).as(name).isEqualTo(expected.get("expected"));

            ObjectNode usual = mapper.valueToTree(recoveryAnalytics.usual(date));
            usual.remove(List.of("from", "to"));
            assertThat(usual).as(name).isEqualTo(expected.get("usual"));
        }
    }

    @Test
    void sharedLateBedtimesHold() throws Exception {
        JsonNode contract = mapper.readTree(new ClassPathResource("contract/phone-rules.json").getInputStream());
        for (JsonNode expected : contract.get("lateBedtimes")) {
            LocalDate date = LocalDate.parse(text(expected.get("date")));
            var targets = Arrays.asList(mapper.treeToValue(expected.get("targets"), HabitTargetsResponse[].class));
            assertThat(HabitService.isLateBedtime(targets, date, LocalDateTime.parse(text(expected.get("sleepStart")))))
                    .as(text(expected.get("name")))
                    .isEqualTo(expected.get("late").asBoolean());
        }
    }

    private void load(JsonNode contract, Map<String, Long> ids, Map<Long, String> keys) {
        assertThat(goals.activeTargetKg()).isEqualByComparingTo(number(contract.get("activeTargetKg")));
        workoutRepository.deleteAll();
        dailyLogRepository.deleteAll();
        metricRepository.deleteAll();
        jdbc.update("delete from workout_moves");
        jdbc.update("delete from missed_reasons");
        jdbc.update("delete from activities");
        jdbc.update("delete from schedule_changes");
        jdbc.update("delete from routines");
        for (JsonNode routine : contract.get("routines")) {
            jdbc.update(
                    "insert into routines (id, name, content_json, archived) values (?, ?, ?, ?)",
                    UUID.fromString(text(routine.get("id"))),
                    text(routine.get("name")),
                    mapper.writeValueAsString(Map.of("title", text(routine.get("title")), "exercises", List.of())),
                    routine.get("archived").asBoolean());
        }
        for (JsonNode change : contract.get("schedule")) {
            String routine = text(change.get("routineId"));
            jdbc.update(
                    "insert into schedule_changes (day_of_week, starts_on, routine_id) values (?, ?, ?)",
                    text(change.get("dayOfWeek")),
                    LocalDate.parse(text(change.get("startsOn"))),
                    routine == null ? null : UUID.fromString(routine));
        }
        // First, because each log is saved in its own transaction and saving a workout writes the deletes above.
        for (JsonNode log : contract.get("dailyLogs")) {
            ObjectNode body = ((ObjectNode) log.deepCopy()).without("date");
            dailyLogs.upsert(
                    LocalDate.parse(log.get("date").asString()), mapper.convertValue(body, DailyLogRequest.class));
        }
        for (JsonNode workout : contract.get("workouts")) {
            ObjectNode body = ((ObjectNode) workout.deepCopy()).without("key");
            Long id = workouts.create(mapper.convertValue(body, WorkoutRequest.class))
                    .id();
            ids.put(workout.get("key").asString(), id);
            keys.put(id, workout.get("key").asString());
        }
        for (JsonNode metric : contract.get("bodyMetrics")) {
            metrics.create(mapper.convertValue(metric, BodyMetricRequest.class));
        }
    }

    private WorkoutAnalyticsService workoutAnalytics(Clock clock) {
        return new WorkoutAnalyticsService(clock, workoutRepository, plans);
    }

    private ObjectNode week(LocalDate date, LocalDate today) {
        Clock clock = Clock.fixed(today.atTime(12, 0).toInstant(ZoneOffset.UTC), ZoneOffset.UTC);
        var actual = new WeeklyAnalyticsService(
                        bodyAnalytics, recoveryAnalytics, workoutAnalytics(clock), readiness, clock)
                .getWeekSummary(date);
        ObjectNode result = mapper.createObjectNode();
        result.put("today", today.toString());
        result.put("start", actual.period().start().toString());
        result.put("end", actual.period().end().toString());
        result.set("latestWeightKg", plain(actual.body().latestWeightKg()));
        result.set("weightChangeKg", plain(actual.body().weightChangeKg()));
        result.set("averageSleepHours", plain(actual.recovery().averageSleepHours()));
        result.put("averageSteps", actual.recovery().averageSteps());
        result.put("sleepDaysLogged", (int) actual.recovery().sleepDaysLogged());
        result.put("stepsDaysLogged", (int) actual.recovery().stepsDaysLogged());
        result.put("scheduledWorkouts", (int) actual.training().scheduledWorkouts());
        result.put("completedWorkouts", (int) actual.training().completedWorkouts());
        result.put("missedWorkouts", (int) actual.training().missedWorkouts());
        result.set("adherencePercentage", plain(actual.training().adherencePercentage()));
        result.put("extraWorkouts", (int) actual.training().extraWorkouts());
        return result;
    }

    private DashboardResponse dashboard(LocalDate today) {
        Clock clock = Clock.fixed(today.atTime(12, 0).toInstant(ZoneOffset.UTC), ZoneOffset.UTC);
        return new DashboardService(
                        clock,
                        goals,
                        metricRepository,
                        dailyLogRepository,
                        workoutRepository,
                        missedReasonRepository,
                        activityRepository,
                        workoutAnalytics(clock),
                        plans)
                .getDashboard();
    }

    /** The dashboard in the shape of the contract, with records named by their keys. */
    private JsonNode dashboard(LocalDate today, Map<Long, String> keys) {
        DashboardResponse actual = dashboard(today);
        ObjectNode result = mapper.createObjectNode();
        result.put("today", today.toString());
        result.set("currentWeightKg", plain(actual.body().currentWeightKg()));
        result.set("weightRemainingKg", plain(actual.body().weightRemainingKg()));
        result.put("latestWorkout", key(actual.training().latestWorkout(), keys));
        result.put("completedThisWeek", (int) actual.training().completedThisWeek());
        result.put("missedThisWeek", (int) actual.training().missedThisWeek());
        ArrayNode week = result.putArray("week");
        for (DashboardResponse.Day day : actual.week()) {
            ObjectNode node = week.addObject();
            node.put("date", day.date().toString());
            node.put("status", day.status().name());
            node.put("plannedWorkoutType", day.plannedWorkoutType());
            node.put("workoutType", day.workoutType());
            node.put("session", key(day.session(), keys));
            node.put("sleepMinutes", day.sleepMinutes());
            node.put("steps", day.steps());
            node.put("estimatedCalories", day.estimatedCalories());
            node.set("weightKg", plain(day.weightKg()));
        }
        return result;
    }

    private static String key(WorkoutSummaryResponse workout, Map<Long, String> keys) {
        return workout == null ? null : keys.get(workout.id());
    }

    /** Reads a number back as JSON would write it, so 84.50 equals 84.5. */
    private JsonNode plain(BigDecimal value) {
        return value == null
                ? mapper.nullNode()
                : mapper.readTree(value.stripTrailingZeros().toPlainString());
    }

    private static BigDecimal number(JsonNode node) {
        return new BigDecimal(node.asString());
    }

    private static String text(JsonNode node) {
        return node == null || node.isNull() ? null : node.asString();
    }
}
