package com.antonio.bodydashboard.sync;

import static org.assertj.core.api.Assertions.assertThat;

import com.antonio.bodydashboard.dto.BodyMetricChanges;
import com.antonio.bodydashboard.dto.BodyMetricRequest;
import com.antonio.bodydashboard.dto.DailyLogChanges;
import com.antonio.bodydashboard.dto.DailyLogRequest;
import com.antonio.bodydashboard.dto.ExerciseSetRequest;
import com.antonio.bodydashboard.dto.RoutineRequest;
import com.antonio.bodydashboard.dto.WorkoutExerciseRequest;
import com.antonio.bodydashboard.dto.WorkoutRequest;
import com.antonio.bodydashboard.entity.LateReason;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.repository.BodyMetricRepository;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.BodyMetricService;
import com.antonio.bodydashboard.service.DailyLogService;
import com.antonio.bodydashboard.service.RoutineService;
import com.antonio.bodydashboard.service.WorkoutAutoResolveService;
import com.antonio.bodydashboard.service.WorkoutMoveService;
import com.antonio.bodydashboard.service.WorkoutService;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Sync behaviour over real HTTP, run against both H2 and PostgreSQL by the subclasses. */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "body-dashboard.sync.token=" + SyncScenarios.TOKEN)
@ActiveProfiles("test")
abstract class SyncScenarios {
    static final String TOKEN = "test-token-test-token-test-token-1234";
    static final LocalDate DAY = LocalDate.of(2020, 3, 4);

    @LocalServerPort
    int port;

    @Autowired
    ObjectMapper mapper;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    WorkoutService workouts;

    @Autowired
    DailyLogService dailyLogs;

    @Autowired
    BodyMetricService metrics;

    @Autowired
    RoutineService routines;

    @Autowired
    WorkoutMoveService moves;

    @Autowired
    WorkoutAutoResolveService autoResolve;

    @Autowired
    WorkoutRepository workoutRepository;

    @Autowired
    DailyLogRepository dailyLogRepository;

    @Autowired
    BodyMetricRepository metricRepository;

    @BeforeEach
    void clean() {
        workoutRepository.deleteAll();
        dailyLogRepository.deleteAll();
        metricRepository.deleteAll();
        jdbc.update("delete from applied_sync_ops");
        jdbc.update("delete from deleted_records");
        jdbc.update("delete from workout_moves");
        jdbc.update("delete from missed_reasons");
        jdbc.update("delete from activities");
        jdbc.update("delete from schedule_changes where starts_on > date '1970-01-01'");
        jdbc.update("delete from routines where id not in"
                + " (select routine_id from schedule_changes where routine_id is not null) and name <> 'FULLBODY'");
        jdbc.update("update routines set archived = false, edited_at = null");
        jdbc.update("update schedule_changes set edited_at = null");
    }

    @Test
    void refusesMissingAndWrongTokens() throws Exception {
        for (String path : List.of("/api/sync", "/api/sync/", "/api/sync;x=1")) {
            assertThat(post(path, null, Map.of("ops", List.of())).statusCode()).isEqualTo(401);
            assertThat(post(path, "wrong-token-wrong-token-wrong-token", Map.of("ops", List.of()))
                            .statusCode())
                    .isEqualTo(401);
        }
        var bad = post("/api/sync", null, Map.of("ops", List.of(log(Map.of("steps", 1), null, Instant.now()))));
        assertThat(bad.body()).isEmpty();
        assertThat(dailyLogRepository.count()).isZero();
    }

    @Test
    void returnsEverythingThePhoneShowsOffline() throws Exception {
        dailyLogs.upsert(DAY, logRequest(420, 5000, null));
        JsonNode reply = sync();

        assertThat(reply.path("dailyLogs")).hasSize(1);
        assertThat(reply.path("routines")).hasSize(5);
        assertThat(reply.path("schedule")).hasSize(7);
        assertThat(reply.path("goal").path("stage1TargetKg").asInt()).isEqualTo(82);
        assertThat(reply.path("days").size()).isBetween(15, 21);
        assertThat(reply.path("weekly").isObject()).isTrue();
        assertThat(reply.path("analysis").isNull()).isTrue();
        assertThat(Instant.parse(reply.path("generatedAt").asString())).isBeforeOrEqualTo(Instant.now());
    }

    @Test
    void resendingAWorkoutNeverCreatesASecondOne() throws Exception {
        UUID clientId = UUID.randomUUID();
        var op = workout(null, clientId, workoutBody("COMPLETED", "22.5", 10), null, Instant.now());

        assertThat(status(sync(op))).isEqualTo("APPLIED");
        JsonNode reply = sync(op, op);

        assertThat(reply.path("results"))
                .allSatisfy(
                        result -> assertThat(result.path("status").asString()).isEqualTo("APPLIED"));
        assertThat(reply.path("workouts")).hasSize(1);
        String id = reply.path("workouts").get(0).path("id").asString();
        assertThat(reply.path("workoutClientIds").path(id).asString()).isEqualTo(clientId.toString());
    }

    @Test
    void resendingAnOldChangeDoesNotUndoALaterEdit() throws Exception {
        var op = log(Map.of("steps", 4000), null, Instant.now());
        sync(op);
        dailyLogs.upsert(DAY, logRequest(null, 9000, null));

        sync(op);

        assertThat(dailyLogs.getByDate(DAY).steps()).isEqualTo(9000);
    }

    @Test
    void keepsChangesToDifferentFieldsFromBothSides() throws Exception {
        dailyLogs.upsert(DAY, logRequest(null, 5000, null));
        dailyLogs.upsert(DAY, logRequest(null, 5000, 2100));

        // The phone was offline before the calories arrived and only added sleep.
        JsonNode reply = sync(log(
                Map.of("steps", 5000, "sleepMinutes", 450),
                Map.of("steps", 5000),
                Instant.now().minusSeconds(3600)));

        assertThat(status(reply)).isEqualTo("APPLIED");
        assertThat(dailyLogs.getByDate(DAY).sleepMinutes()).isEqualTo(450);
        assertThat(dailyLogs.getByDate(DAY).estimatedCalories()).isEqualTo(2100);
    }

    @Test
    void newerServerEditWinsAndNamesTheLostField() throws Exception {
        dailyLogs.upsert(DAY, logRequest(null, 9000, null));
        var op = log(
                Map.of("steps", 7000, "sleepMinutes", 450),
                Map.of("steps", 5000),
                Instant.now().minusSeconds(3600));

        for (JsonNode reply : List.of(sync(op), sync(op))) {
            JsonNode result = reply.path("results").get(0);
            assertThat(result.path("status").asString()).isEqualTo("SUPERSEDED");
            assertThat(result.path("fields")).hasSize(1);
            assertThat(result.path("fields").get(0).asString()).isEqualTo("steps");
        }
        assertThat(dailyLogs.getByDate(DAY).steps()).isEqualTo(9000);
        assertThat(dailyLogs.getByDate(DAY).sleepMinutes()).isEqualTo(450);
    }

    @Test
    void correctionsFromBothSidesMeet() throws Exception {
        var metric = metrics.create(new BodyMetricRequest(DAY, new BigDecimal("72.60"), null, null));
        metrics.correct(
                metric.id(),
                new BodyMetricChanges(
                        new BodyMetricRequest(DAY, new BigDecimal("71"), null, null),
                        new BodyMetricRequest(DAY, new BigDecimal("72.6"), null, null)));
        var finished = workouts.create(workoutRequest(WorkoutStatus.COMPLETED, "20", 8));

        // Both were made on the phone before it saw the corrected weight.
        Map<String, Object> waist = Map.of("date", DAY.toString(), "weightKg", 72.6, "waistCm", 80);
        Map<String, Object> opened = Map.of("date", DAY.toString(), "weightKg", 72.6);
        JsonNode reply = sync(
                op("SAVE_BODY_METRIC", waist, opened, Instant.now()),
                workout(
                        finished.id(),
                        null,
                        workoutBody("COMPLETED", "22.5", 8),
                        workoutBody("COMPLETED", "20", 8),
                        Instant.now()));

        assertThat(reply.path("results"))
                .allSatisfy(
                        result -> assertThat(result.path("status").asString()).isEqualTo("APPLIED"));
        var saved = reply.path("bodyMetrics").get(0);
        assertThat(saved.path("weightKg").asDouble()).isEqualTo(71);
        assertThat(saved.path("waistCm").asDouble()).isEqualTo(80);
        var corrected = workouts.getById(finished.id());
        assertThat(corrected.status()).isEqualTo(WorkoutStatus.COMPLETED);
        assertThat(corrected.exercises().getFirst().sets().getFirst().weightKg())
                .isEqualByComparingTo("22.5");
    }

    @Test
    void aLaterWebSaveBeatsAnOlderPhoneEditOfTheSameField() throws Exception {
        dailyLogs.upsert(DAY, logRequest(null, 5000, null));
        dailyLogs.saveChanges(DAY, new DailyLogChanges(logRequest(null, 9000, null), logRequest(null, 5000, null)));

        // Made on the phone before that save, and sent after it. Only the steps are in conflict.
        JsonNode reply = sync(log(
                Map.of("steps", 7000, "sleepMinutes", 450),
                Map.of("steps", 5000),
                Instant.now().minusSeconds(3600)));

        assertThat(status(reply)).isEqualTo("SUPERSEDED");
        assertThat(reply.path("results").get(0).path("fields").get(0).asString())
                .isEqualTo("steps");
        assertThat(dailyLogs.getByDate(DAY).steps()).isEqualTo(9000);
        assertThat(dailyLogs.getByDate(DAY).sleepMinutes()).isEqualTo(450);
    }

    @Test
    void newerPhoneEditWinsAndTheReplacedVersionIsKept() throws Exception {
        dailyLogs.upsert(DAY, logRequest(null, 9000, null));
        setEditedAt("daily_logs", Instant.now().minusSeconds(3600));

        var op = log(Map.of("steps", 7000), Map.of("steps", 5000), Instant.now());
        assertThat(status(sync(op))).isEqualTo("APPLIED");

        assertThat(dailyLogs.getByDate(DAY).steps()).isEqualTo(7000);
        assertThat(jdbc.queryForObject("select replaced_json from applied_sync_ops", String.class))
                .contains("9000");
    }

    @Test
    void recordsFromBeforeSyncExistedUseTheirLastUpdateTime() throws Exception {
        dailyLogs.upsert(DAY, logRequest(null, 9000, null));
        jdbc.update("update daily_logs set edited_at = null");

        var older = log(Map.of("steps", 7000), null, Instant.now().minusSeconds(60));
        assertThat(status(sync(older))).isEqualTo("SUPERSEDED");
        var newer = log(Map.of("steps", 7000), null, Instant.now());
        assertThat(status(sync(newer))).isEqualTo("APPLIED");
    }

    @Test
    void aPhoneClockRunningAheadCannotBeatLaterEdits() throws Exception {
        var ahead = Instant.now().plusSeconds(86_400);
        sync(log(Map.of("steps", 4000), null, ahead));
        dailyLogs.upsert(DAY, logRequest(null, 9000, null));

        var stale =
                log(Map.of("steps", 4500), Map.of("steps", 4000), Instant.now().minusSeconds(60));
        assertThat(status(sync(stale))).isEqualTo("SUPERSEDED");
        assertThat(dailyLogs.getByDate(DAY).steps()).isEqualTo(9000);
    }

    @Test
    void neverMixesSetsFromTwoVersions() throws Exception {
        var saved = workouts.create(workoutRequest(WorkoutStatus.PLANNED, "20", 8));
        workouts.updateWorkout(saved.id(), workoutRequest(WorkoutStatus.PLANNED, "30", 5));
        setEditedAt("workouts", Instant.now().minusSeconds(3600));

        var base = workoutBody("PLANNED", "20.00", 8);
        var phone = workoutBody("COMPLETED", "22.5", 10, 9);
        assertThat(status(sync(workout(saved.id(), null, phone, base, Instant.now()))))
                .isEqualTo("APPLIED");

        var result = workouts.getById(saved.id());
        assertThat(result.status()).isEqualTo(WorkoutStatus.COMPLETED);
        assertThat(result.exercises()).hasSize(1);
        assertThat(result.exercises().getFirst().sets())
                .extracting(set -> set.weightKg().stripTrailingZeros().toPlainString() + "x" + set.reps())
                .containsExactly("22.5x10", "22.5x9");
    }

    @Test
    void theMidnightJobDoesNotBeatAWorkoutLoggedOffline() throws Exception {
        var saved = workouts.create(workoutRequest(WorkoutStatus.PLANNED, "20", 8));
        setEditedAt("workouts", Instant.now().minusSeconds(7200));
        assertThat(autoResolve.resolvePastWorkouts().missedTraining()).isEqualTo(1);

        var phone = workoutBody("COMPLETED", "20", 8);
        var op = workout(
                saved.id(),
                null,
                phone,
                workoutBody("PLANNED", "20", 8),
                Instant.now().minusSeconds(3600));
        assertThat(status(sync(op))).isEqualTo("APPLIED");
        assertThat(workouts.getById(saved.id()).status()).isEqualTo(WorkoutStatus.COMPLETED);
    }

    @Test
    void aNewerPhoneEditStillReachesACompletedWorkout() throws Exception {
        var saved = workouts.create(workoutRequest(WorkoutStatus.COMPLETED, "20", 8));
        var op = workout(
                saved.id(), null, workoutBody("COMPLETED", "25", 8), workoutBody("COMPLETED", "20", 8), Instant.now());
        assertThat(status(sync(op))).isEqualTo("APPLIED");
        assertThat(workouts.getById(saved.id())
                        .exercises()
                        .getFirst()
                        .sets()
                        .getFirst()
                        .weightKg())
                .isEqualByComparingTo("25");
    }

    @Test
    void anAppWithoutDurationsDoesNotEraseThem() throws Exception {
        UUID clientId = UUID.randomUUID();
        var timed = new HashMap<>(workoutBody("COMPLETED", "20", 8));
        timed.put("durationMinutes", 55);
        var first = sync(workout(null, clientId, timed, null, Instant.now().minusSeconds(60)));
        assertThat(first.path("workouts").get(0).path("durationMinutes").asInt())
                .isEqualTo(55);

        var older = sync(workout(
                null, clientId, workoutBody("COMPLETED", "25", 8), workoutBody("COMPLETED", "20", 8), Instant.now()));
        assertThat(status(older)).isEqualTo("APPLIED");
        assertThat(older.path("workouts").get(0).path("durationMinutes").asInt())
                .isEqualTo(55);
    }

    @Test
    void separateWorkoutsOnOneDayStaySeparate() throws Exception {
        workouts.create(workoutRequest(WorkoutStatus.PLANNED, "20", 8));
        var op = workout(null, UUID.randomUUID(), workoutBody("COMPLETED", "25", 8), null, Instant.now());
        assertThat(sync(op).path("workouts")).hasSize(2);
    }

    @Test
    void mergesAMeasurementTakenOnBothSidesTheSameDay() throws Exception {
        metrics.create(new BodyMetricRequest(DAY, new BigDecimal("72.60"), new BigDecimal("80"), null));
        var op = op("SAVE_BODY_METRIC", Map.of("date", DAY.toString(), "weightKg", 72.4), null, Instant.now());
        assertThat(status(sync(op))).isEqualTo("APPLIED");

        assertThat(metrics.getAll()).hasSize(1);
        assertThat(metrics.getAll().getFirst().weightKg()).isEqualByComparingTo("72.4");
        assertThat(metrics.getAll().getFirst().waistCm()).isEqualByComparingTo("80");
    }

    @Test
    void refusedChangesSayWhyAndDoNotBlockTheOthers() throws Exception {
        JsonNode reply = sync(
                log(Map.of("steps", -5), null, Instant.now()),
                log(Map.of("energy", "NOT_A_LEVEL"), null, Instant.now()),
                workout(Long.MAX_VALUE, null, workoutBody("PLANNED", "20", 8), null, Instant.now()),
                workout(null, null, workoutBody("PLANNED", "20", 8), null, Instant.now()),
                log(Map.of("steps", 5000), null, Instant.now()));

        assertThat(reply.path("results"))
                .extracting(result -> result.path("status").asString())
                .containsExactly("REJECTED", "REJECTED", "REJECTED", "REJECTED", "APPLIED");
        assertThat(reply.path("results").get(0).path("message").asString()).contains("steps");
        assertThat(jdbc.queryForObject("select count(*) from applied_sync_ops", Long.class))
                .isEqualTo(1);
        assertThat(workoutRepository.count()).isZero();
    }

    @Test
    void importedHealthFillsAndRefreshesOnlyWhatNobodyTyped() throws Exception {
        JsonNode log = importHealth(5000, 430);
        assertThat(log.path("importedFields")).hasSize(2);
        assertThat(jdbc.queryForObject("select edited_at from daily_logs", java.sql.Timestamp.class))
                .isNull();

        // Later the same day, and sent twice.
        importHealth(7000, 430);
        importHealth(7000, 430);
        assertThat(dailyLogs.getByDate(DAY).steps()).isEqualTo(7000);

        dailyLogs.upsert(DAY, logRequest(430, 6500, 2100));
        log = importHealth(9000, 440);
        assertThat(log.path("steps").asInt()).isEqualTo(6500);
        assertThat(log.path("sleepMinutes").asInt()).isEqualTo(440);
        assertThat(log.path("estimatedCalories").asInt()).isEqualTo(2100);
        assertThat(log.path("importedFields")).hasSize(1);

        dailyLogs.upsert(DAY, logRequest(440, null, 2100));
        assertThat(importHealth(9000, 440).path("steps").asInt()).isEqualTo(9000);
        assertThat(dailyLogRepository.count()).isEqualTo(1);
    }

    @Test
    void missingOrImpossibleHealthNumbersChangeNothing() throws Exception {
        for (Integer bad : new Integer[] {null, 0, -4, 5_000_000}) {
            assertThat(importHealth(bad, bad).isMissingNode()).isTrue();
        }
        importHealth(5000, null);
        assertThat(importHealth(null, 430).path("steps").asInt()).isEqualTo(5000);
    }

    @Test
    void aPhoneEditBeatsAnImportThatArrivedFirst() throws Exception {
        var typed = log(Map.of("steps", 6500, "painNotes", "Knee"), null, Instant.now());
        var added = log(
                Map.of("steps", 6500, "painNotes", "Knee", "sleepMinutes", 400),
                Map.of("steps", 6500, "painNotes", "Knee"),
                Instant.now().minusSeconds(60));
        importHealth(5000, 430);

        assertThat(status(sync(typed))).isEqualTo("APPLIED");
        assertThat(status(sync(added))).isEqualTo("APPLIED");

        var saved = dailyLogs.getByDate(DAY);
        assertThat(saved.steps()).isEqualTo(6500);
        assertThat(saved.sleepMinutes()).isEqualTo(400);
        assertThat(saved.painNotes()).isEqualTo("Knee");
        assertThat(importHealth(9000, 440).path("importedFields")).isEmpty();
    }

    @Test
    void savingAFormOpenedBeforeAnImportKeepsTheNewerNumbers() throws Exception {
        importHealth(5000, 430);
        importHealth(7000, 430);
        var form = log(
                Map.of("steps", 5000, "sleepMinutes", 430, "energy", "HIGH"),
                Map.of("steps", 5000, "sleepMinutes", 430),
                Instant.now());
        assertThat(status(sync(form))).isEqualTo("APPLIED");
        assertThat(dailyLogs.getByDate(DAY).steps()).isEqualTo(7000);
    }

    /** The phone shows readings by the same rule before they are synced. Its rules.test.ts runs these cases too. */
    @Test
    void healthCasesSharedWithThePhoneHold() throws Exception {
        JsonNode contract = mapper.readTree(new ClassPathResource("contract/phone-rules.json").getInputStream());
        for (JsonNode expected : contract.get("healthImports")) {
            dailyLogRepository.deleteAll();
            if (!expected.get("imported").isNull()) {
                importHealth(expected.get("imported"));
            }
            JsonNode typed = expected.get("typed");
            if (!typed.isNull()) {
                dailyLogs.upsert(HEALTH_DAY, mapper.convertValue(typed, DailyLogRequest.class));
            }
            JsonNode log = importHealth(expected.get("reading"));

            JsonNode result = expected.get("expected");
            String name = expected.get("name").asString();
            assertThat(log.isMissingNode()).as(name).isEqualTo(result.isNull());
            if (!result.isNull()) {
                for (String field : List.of("steps", "sleepMinutes", "sleepStart", "wakeTime")) {
                    assertThat(log.path(field).asString(""))
                            .as("%s: %s", name, field)
                            .isEqualTo(result.path(field).asString(""));
                }
                assertThat(log.get("importedFields"))
                        .as(name)
                        .containsExactlyInAnyOrderElementsOf(result.get("importedFields"));
            }
        }
    }

    private static final LocalDate HEALTH_DAY = LocalDate.of(2026, 1, 20);

    private JsonNode importHealth(JsonNode reading) throws Exception {
        Map<String, Object> day =
                new HashMap<>(mapper.convertValue(reading, new TypeReference<Map<String, Object>>() {}));
        day.put("date", HEALTH_DAY.toString());
        return sendHealth(day);
    }

    @Test
    void savingAFormWithImportedTimesKeepsThemImportedAndAnEditOfOneBeatsTheBand() throws Exception {
        String evening = DAY.minusDays(1) + "T23:30:00";
        Map<String, Object> night = Map.of(
                "date", DAY.toString(), "sleepMinutes", 380, "sleepStart", evening, "wakeTime", DAY + "T06:00:00");
        assertThat(sendHealth(night).path("importedFields")).hasSize(3);
        Map<String, Object> seen = Map.of("sleepMinutes", 380, "sleepStart", evening, "wakeTime", DAY + "T06:00:00");
        Map<String, Object> edited =
                Map.of("sleepMinutes", 380, "sleepStart", evening, "wakeTime", DAY + "T06:45:00", "energy", "HIGH");
        assertThat(status(sync(log(edited, seen, Instant.now().minusSeconds(3600)))))
                .isEqualTo("APPLIED");

        JsonNode log = sendHealth(night);
        assertThat(log.path("wakeTime").asString()).isEqualTo(DAY + "T06:45:00");
        assertThat(log.path("sleepMinutes").asInt()).isEqualTo(380);
        assertThat(log.path("importedFields").toString()).isEqualTo("[\"sleepMinutes\",\"sleepStart\"]");
    }

    @Test
    void aPhoneFromBeforeSleepTimesKeepsThemAndBadTimesAreRefused() throws Exception {
        sendHealth(Map.of(
                "date", DAY.toString(), "sleepStart", DAY.minusDays(1) + "T23:30:00", "wakeTime", DAY + "T06:00:00"));
        assertThat(status(sync(log(Map.of("steps", 5000), Map.of(), Instant.now()))))
                .isEqualTo("APPLIED");
        assertThat(dailyLogs.getByDate(DAY).wakeTime()).isEqualTo(DAY.atTime(6, 0));

        assertThat(message(sync(log(
                        Map.of("sleepStart", DAY + "T07:00:00", "wakeTime", DAY + "T06:00:00"),
                        Map.of("sleepStart", DAY.minusDays(1) + "T23:30:00", "wakeTime", DAY + "T06:00:00"),
                        Instant.now()))))
                .isEqualTo("wakeTime must be after sleepStart");
    }

    @Test
    void sendsHabitsAndTargetsAndSavesWhyABedtimeWasLate() throws Exception {
        JsonNode reply = sync(log(Map.of("lateReason", "GAMING"), Map.of(), Instant.now()));
        assertThat(status(reply)).isEqualTo("APPLIED");
        assertThat(reply.path("dailyLogs").path(0).path("lateReason").asString())
                .isEqualTo("GAMING");
        assertThat(reply.path("habits").path("habits")).hasSize(5);
        assertThat(reply.path("habitTargets").isArray()).isTrue();

        sync(log(Map.of("steps", 5000), Map.of(), Instant.now()));
        assertThat(dailyLogs.getByDate(DAY).lateReason()).isEqualTo(LateReason.GAMING);
    }

    /** Returns the day's log as the phone receives it. */
    private JsonNode importHealth(Integer steps, Integer sleepMinutes) throws Exception {
        Map<String, Object> day = new HashMap<>();
        day.put("date", DAY.toString());
        day.put("steps", steps);
        day.put("sleepMinutes", sleepMinutes);
        return sendHealth(day);
    }

    private JsonNode sendHealth(Map<String, Object> day) throws Exception {
        var response = post("/api/sync", TOKEN, Map.of("ops", List.of(), "health", List.of(day)));
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        return mapper.readTree(response.body()).path("dailyLogs").path(0);
    }

    static Map<String, Object> op(String type, Map<String, Object> body, Map<String, Object> base, Instant at) {
        Map<String, Object> op = new HashMap<>();
        op.put("id", UUID.randomUUID());
        op.put("type", type);
        op.put("occurredAt", at.toString());
        op.put("body", body);
        op.put("base", base);
        return op;
    }

    @Test
    void aNewRoutineAndItsDayArriveTogetherAndOnlyOnce() throws Exception {
        UUID id = UUID.randomUUID();
        var routine = routine(id, routineBody("Push day", false, "Bench Press"), null, Instant.now());
        var schedule = op("SAVE_SCHEDULE", day("MONDAY", id), day("MONDAY", UPPER_A), Instant.now());

        for (JsonNode reply : List.of(sync(routine, schedule), sync(routine, schedule))) {
            assertThat(reply.path("results"))
                    .allSatisfy(result ->
                            assertThat(result.path("status").asString()).isEqualTo("APPLIED"));
            assertThat(reply.path("routines")).hasSize(6);
            assertThat(reply.path("schedule")).hasSize(8);
        }
        assertThat(routines.getSchedule()).containsEntry(DayOfWeek.MONDAY, id);
    }

    @Test
    void scheduleChangesToDifferentDaysAreBothKeptAndTheSameDayGoesToTheNewer() throws Exception {
        routines.saveSchedule(Map.of(DayOfWeek.WEDNESDAY, UPPER_A));
        Map<String, Object> base = days("WEDNESDAY", null, "THURSDAY", null);
        var older = op(
                "SAVE_SCHEDULE",
                days("WEDNESDAY", LOWER_A, "THURSDAY", LOWER_A),
                base,
                Instant.now().minusSeconds(3600));

        JsonNode result = sync(older).path("results").get(0);

        assertThat(result.path("status").asString()).isEqualTo("SUPERSEDED");
        assertThat(result.path("fields")).hasSize(1);
        assertThat(result.path("fields").get(0).asString()).isEqualTo("WEDNESDAY");
        assertThat(routines.getSchedule())
                .containsEntry(DayOfWeek.WEDNESDAY, UPPER_A)
                .containsEntry(DayOfWeek.THURSDAY, LOWER_A);

        // Made later, so it wins, although the server changed the day as well.
        assertThat(status(sync(op("SAVE_SCHEDULE", day("WEDNESDAY", LOWER_A), day("WEDNESDAY", null), Instant.now()))))
                .isEqualTo("APPLIED");
        assertThat(routines.getSchedule()).containsEntry(DayOfWeek.WEDNESDAY, LOWER_A);
    }

    @Test
    void anOfflineScheduleChangeStillAppliesAfterTheServerChangedTheDayAndBack() throws Exception {
        routines.saveSchedule(Map.of(DayOfWeek.MONDAY, LOWER_A));
        routines.saveSchedule(Map.of(DayOfWeek.MONDAY, UPPER_A));

        sync(op(
                "SAVE_SCHEDULE",
                day("MONDAY", LOWER_A),
                day("MONDAY", UPPER_A),
                Instant.now().minusSeconds(3 * 86_400)));

        assertThat(routines.getSchedule()).containsEntry(DayOfWeek.MONDAY, LOWER_A);
    }

    // In the default schedule Monday, Tuesday, Saturday and Sunday are gym days. This week is long past.
    private static final LocalDate MONDAY = DAY.minusDays(2);
    private static final LocalDate TUESDAY = DAY.minusDays(1);

    private static Map<String, Object> move(LocalDate from, LocalDate base, LocalDate to, Instant at) {
        var op = op("SAVE_MOVE", target(to), base == null ? null : target(base), at);
        op.put("date", from);
        return op;
    }

    private static Map<String, Object> target(LocalDate to) {
        Map<String, Object> body = new HashMap<>();
        body.put("to", to);
        return body;
    }

    private void logTraining(LocalDate date, String type) {
        workouts.create(new WorkoutRequest(date, type, WorkoutStatus.COMPLETED, null, List.of(), null));
    }

    private static Map<String, Object> reason(String base, String reason, Instant at) {
        Map<String, Object> body = new HashMap<>();
        body.put("reason", reason);
        Map<String, Object> started = new HashMap<>();
        started.put("reason", base);
        var op = op("SAVE_MISSED_REASON", body, base == null ? null : started, at);
        op.put("date", MONDAY);
        return op;
    }

    @Test
    void anOfflineReasonForAMissedDayIsSavedOnceAndCanBeCleared() throws Exception {
        Instant at = Instant.now().minusSeconds(600);
        var op = reason(null, "SLEPT_LATE", at);
        for (JsonNode reply : List.of(sync(op), sync(op))) {
            assertThat(status(reply)).isEqualTo("APPLIED");
            assertThat(reply.path("missedReasons")).hasSize(1);
            assertThat(reply.path("missedReasons").get(0).path("date").asString())
                    .isEqualTo(MONDAY.toString());
            assertThat(reply.path("missedReasons").get(0).path("reason").asString())
                    .isEqualTo("SLEPT_LATE");
        }
        assertThat(sync(reason("SLEPT_LATE", null, at.plusSeconds(60))).path("missedReasons"))
                .isEmpty();
    }

    @Test
    void theNewerOfTwoReasonsWinsAndADoneDayKeepsNone() throws Exception {
        Instant at = Instant.now().minusSeconds(600);
        sync(reason(null, "NO_TIME", at));
        JsonNode older = sync(reason(null, "OTHER", at.minusSeconds(60)));
        assertThat(status(older)).isEqualTo("SUPERSEDED");
        assertThat(older.path("missedReasons").get(0).path("reason").asString()).isEqualTo("NO_TIME");

        logTraining(MONDAY, "UPPER_A");
        JsonNode late = sync(reason(null, "OTHER", at));
        assertThat(status(late)).isEqualTo("APPLIED");
        assertThat(late.path("missedReasons")).isEmpty();
    }

    private static Map<String, Object> activity(
            UUID id, Map<String, Object> base, Map<String, Object> body, Instant at) {
        var op = op("SAVE_ACTIVITY", body, base, at);
        op.put("clientId", id);
        return op;
    }

    private static Map<String, Object> badminton(Integer minutes, boolean deleted) {
        Map<String, Object> body = new HashMap<>();
        body.put("date", DAY);
        body.put("name", "Badminton");
        body.put("minutes", minutes);
        body.put("note", null);
        body.put("deleted", deleted);
        return body;
    }

    @Test
    void anOfflineActivityIsSavedOnceEditedAndDeleted() throws Exception {
        UUID id = UUID.randomUUID();
        Instant at = Instant.now().minusSeconds(600);
        var create = activity(id, null, badminton(null, false), at);
        for (JsonNode reply : List.of(sync(create), sync(create))) {
            assertThat(status(reply)).isEqualTo("APPLIED");
            assertThat(reply.path("activities")).hasSize(1);
            assertThat(reply.path("activities").get(0).path("name").asString()).isEqualTo("Badminton");
            assertThat(reply.path("workouts")).isEmpty();
        }
        JsonNode edited = sync(activity(id, badminton(null, false), badminton(90, false), at.plusSeconds(60)));
        assertThat(edited.path("activities").get(0).path("minutes").asInt()).isEqualTo(90);

        JsonNode older = sync(activity(id, badminton(null, false), badminton(30, false), at.plusSeconds(30)));
        assertThat(status(older)).isEqualTo("SUPERSEDED");
        assertThat(older.path("activities").get(0).path("minutes").asInt()).isEqualTo(90);

        assertThat(sync(activity(id, badminton(90, false), badminton(90, true), at.plusSeconds(90)))
                        .path("activities"))
                .isEmpty();
        // An edit of the deleted one is kept out of sight, not brought back.
        assertThat(sync(activity(id, badminton(90, false), badminton(45, false), at.plusSeconds(120)))
                        .path("activities"))
                .isEmpty();
    }

    @Test
    void anOfflineMoveIsTakenAfterItsNewDayHasPassed() throws Exception {
        var op = move(MONDAY, null, DAY, Instant.now().minusSeconds(5 * 86_400));

        for (JsonNode reply : List.of(sync(op), sync(op))) {
            assertThat(status(reply)).isEqualTo("APPLIED");
            assertThat(reply.path("workoutMoves")).hasSize(1);
            JsonNode saved = reply.path("workoutMoves").get(0);
            assertThat(saved.path("fromDate").asString()).isEqualTo(MONDAY.toString());
            assertThat(saved.path("toDate").asString()).isEqualTo(DAY.toString());
            assertThat(saved.path("workoutType").asString()).isEqualTo("UPPER_A");
        }
    }

    @Test
    void theFirstOfTwoDevicesKeepsTheDayAndTheRestOfTheSyncContinues() throws Exception {
        moves.move(MONDAY, DAY);

        JsonNode reply = sync(
                move(TUESDAY, null, DAY, Instant.now().minusSeconds(3600)),
                log(Map.of("steps", 100), null, Instant.now()));

        assertThat(status(reply)).isEqualTo("REJECTED");
        assertThat(message(reply)).isEqualTo("Wednesday already holds another moved workout");
        assertThat(reply.path("results").get(1).path("status").asString()).isEqualTo("APPLIED");
        assertThat(moves.getAll()).singleElement().satisfies(move -> assertThat(move.fromDate())
                .isEqualTo(MONDAY));

        // The same session to another day is refused too, and the same day again is not a change.
        assertThat(message(sync(move(MONDAY, null, DAY.plusDays(1), Instant.now()))))
                .isEqualTo("Monday was already moved to Wednesday");
        assertThat(status(sync(move(MONDAY, null, DAY, Instant.now())))).isEqualTo("APPLIED");
    }

    @Test
    void aLateUndoIsRefusedOnceTheMovedWorkoutIsDone() throws Exception {
        moves.move(MONDAY, DAY);
        logTraining(DAY, "UPPER_A");

        JsonNode reply = sync(move(MONDAY, DAY, null, Instant.now().minusSeconds(3 * 86_400)));

        assertThat(status(reply)).isEqualTo("REJECTED");
        assertThat(message(reply)).contains("already done on Wednesday");
        assertThat(moves.getAll()).hasSize(1);
        assertThat(workoutRepository.count()).isOne();
    }

    @Test
    void anUndoneMoveFreesTheDayAndAnOlderOfflineMoveDoesNotBringItBack() throws Exception {
        moves.move(MONDAY, DAY);
        assertThat(status(sync(move(MONDAY, DAY, null, Instant.now())))).isEqualTo("APPLIED");
        assertThat(moves.getAll()).isEmpty();

        assertThat(message(sync(move(MONDAY, null, DAY, Instant.now().minusSeconds(3600)))))
                .contains("undone on another device");
        assertThat(status(sync(move(TUESDAY, null, DAY, Instant.now())))).isEqualTo("APPLIED");
        // Moved and undone before it was ever sent, so it says nothing about the server's move.
        assertThat(status(sync(move(TUESDAY, null, null, Instant.now())))).isEqualTo("APPLIED");
        assertThat(moves.getAll()).hasSize(1);
        // Undone and moved elsewhere while offline arrives as one change.
        assertThat(status(sync(move(TUESDAY, DAY, DAY.plusDays(1), Instant.now()))))
                .isEqualTo("APPLIED");
        assertThat(moves.getAll()).singleElement().satisfies(move -> assertThat(move.toDate())
                .isEqualTo(DAY.plusDays(1)));
    }

    @Test
    void refusesMovesTheWeekDoesNotAllow() throws Exception {
        logTraining(TUESDAY, "LOWER_A");
        Map<Map<String, Object>, String> refused = Map.of(
                move(MONDAY, null, MONDAY.minusDays(1), Instant.now()), "later day in the same week",
                move(MONDAY, null, MONDAY.plusDays(7), Instant.now()), "later day in the same week",
                move(MONDAY, null, DAY.plusDays(3), Instant.now()), "Saturday is not a rest day",
                move(DAY, null, DAY.plusDays(1), Instant.now()), "Wednesday is not a gym day",
                move(TUESDAY, null, DAY, Instant.now()), "Tuesday is already done");
        for (var entry : refused.entrySet()) {
            assertThat(message(sync(entry.getKey()))).contains(entry.getValue());
        }
        assertThat(moves.getAll()).isEmpty();
    }

    @Test
    void aMoveThatStoppedApplyingDoesNotKeepTheDay() throws Exception {
        moves.move(MONDAY, DAY);
        logTraining(MONDAY, "UPPER_A");

        assertThat(status(sync(move(TUESDAY, null, DAY, Instant.now())))).isEqualTo("APPLIED");
        assertThat(moves.getAll()).singleElement().satisfies(move -> assertThat(move.fromDate())
                .isEqualTo(TUESDAY));
    }

    @Test
    void routineEditsToDifferentFieldsAreBothKept() throws Exception {
        var base = routineBody("UPPER_A", false, "Row");
        routines.save(UPPER_A, mapper.convertValue(base, RoutineRequest.class));
        routines.save(UPPER_A, mapper.convertValue(routineBody("UPPER_A", false, "Row", "Curl"), RoutineRequest.class));

        assertThat(status(sync(routine(
                        UPPER_A,
                        routineBody("Heavy", false, "Row"),
                        base,
                        Instant.now().minusSeconds(3600)))))
                .isEqualTo("APPLIED");

        var saved = routines.getAll().stream()
                .filter(routine -> routine.id().equals(UPPER_A))
                .findFirst()
                .orElseThrow();
        assertThat(saved.name()).isEqualTo("Heavy");
        assertThat(saved.exercises()).hasSize(2);
        jdbc.update("update routines set name = 'UPPER_A' where id = ?", UPPER_A);
    }

    @Test
    void refusesRoutineChangesItCannotStoreAndSaysWhy() throws Exception {
        assertThat(message(sync(routine(UUID.randomUUID(), routineBody("lower a", false), null, Instant.now()))))
                .contains("already have a routine");
        assertThat(message(sync(
                        op("SAVE_SCHEDULE", day("MONDAY", UUID.randomUUID()), day("MONDAY", UPPER_A), Instant.now()))))
                .contains("Monday no longer exists");
        assertThat(routines.getSchedule()).containsEntry(DayOfWeek.MONDAY, UPPER_A);

        // Deleted on the PC, edited on the phone: the edit must not vanish without a word.
        var base = routineBody("UPPER_A", false, "Row");
        routines.save(UPPER_A, mapper.convertValue(routineBody("UPPER_A", true, "Row"), RoutineRequest.class));
        assertThat(message(sync(routine(UPPER_A, routineBody("UPPER_A", false, "Curl"), base, Instant.now()))))
                .contains("deleted");
        assertThat(routines.getSchedule()).containsEntry(DayOfWeek.MONDAY, null);
    }

    @Test
    void aDeletionReachesTheServerOnceAndRemembersWhatWasDeleted() throws Exception {
        UUID clientId = UUID.randomUUID();
        var body = workoutBody("COMPLETED", "22.5", 10);
        sync(workout(null, clientId, body, null, Instant.now()));
        metrics.create(new BodyMetricRequest(DAY, new BigDecimal("72.60"), null, null));
        var workout = deleteWorkout(null, clientId, body);
        var metric = deleteMetric(metricBody("72.6"), Instant.now());

        JsonNode reply = sync(workout, metric);
        assertThat(reply.path("results"))
                .allSatisfy(
                        result -> assertThat(result.path("status").asString()).isEqualTo("APPLIED"));
        assertThat(reply.path("workouts")).isEmpty();
        assertThat(reply.path("bodyMetrics")).isEmpty();
        assertThat(reply.path("deletedWorkouts").get(0).asString()).isEqualTo(clientId.toString());
        assertThat(jdbc.queryForList("select contents_json from deleted_records order by id", String.class))
                .satisfiesExactly(
                        contents -> assertThat(contents).contains("UPPER_B", "22.5"),
                        contents -> assertThat(contents).contains(DAY.toString(), "72.6"));

        // Again under the same ID, and as another change from a phone that did not know.
        sync(workout, metric);
        assertThat(sync(deleteWorkout(null, clientId, body), deleteMetric(metricBody("72.6"), Instant.now()))
                        .path("results"))
                .allSatisfy(
                        result -> assertThat(result.path("status").asString()).isEqualTo("APPLIED"));
        assertThat(jdbc.queryForObject("select count(*) from deleted_records", Long.class))
                .isEqualTo(2);
    }

    @Test
    void anEditNeverBringsBackAWorkoutDeletedOnTheServer() throws Exception {
        UUID clientId = UUID.randomUUID();
        var body = workoutBody("COMPLETED", "22.5", 10);
        sync(workout(null, clientId, body, null, Instant.now()));
        Long fromPhone = workoutRepository.findAll().getFirst().getId();
        Long fromWebsite = workouts.create(workoutRequest(WorkoutStatus.COMPLETED, "22.5", 10))
                .id();
        assertThat(delete("/api/workouts/" + fromPhone, body)).isEqualTo(204);
        assertThat(delete("/api/workouts/" + fromWebsite, body)).isEqualTo(204);

        var edit = workoutBody("COMPLETED", "25", 10);
        JsonNode reply = sync(
                workout(null, clientId, edit, body, Instant.now()),
                workout(fromWebsite, null, edit, body, Instant.now()));
        assertThat(reply.path("results"))
                .allSatisfy(
                        result -> assertThat(result.path("status").asString()).isEqualTo("DELETED"));
        assertThat(reply.path("workouts")).isEmpty();

        // "Restore it with my edit" is a new record.
        assertThat(sync(workout(null, UUID.randomUUID(), edit, null, Instant.now()))
                        .path("workouts"))
                .hasSize(1);
    }

    @Test
    void aWeighInFromBeforeTheDeletionNeedsADecisionAndALaterOneIsNew() throws Exception {
        Instant before = Instant.now();
        Long id = metrics.create(new BodyMetricRequest(DAY, new BigDecimal("72.6"), new BigDecimal("80"), null))
                .id();
        assertThat(delete("/api/body-metrics/" + id, metricBody("72.6"))).isEqualTo(409);
        assertThat(delete("/api/body-metrics/" + id, Map.of("date", DAY.toString(), "weightKg", 72.6, "waistCm", 80)))
                .isEqualTo(204);

        assertThat(status(sync(op("SAVE_BODY_METRIC", metricBody("72"), null, before))))
                .isEqualTo("DELETED");
        assertThat(status(sync(op("SAVE_BODY_METRIC", metricBody("72"), metricBody("72.6"), Instant.now()))))
                .isEqualTo("DELETED");
        assertThat(metricRepository.count()).isZero();

        assertThat(status(sync(op("SAVE_BODY_METRIC", metricBody("71"), null, Instant.now()))))
                .isEqualTo("APPLIED");
        assertThat(metrics.getAll()).singleElement().satisfies(metric -> {
            assertThat(metric.weightKg()).isEqualByComparingTo("71");
            assertThat(metric.waistCm()).isNull();
        });
    }

    @Test
    void aDeletionWaitsWhenTheServerHasAnEditItDidNotKnow() throws Exception {
        UUID clientId = UUID.randomUUID();
        var seen = workoutBody("COMPLETED", "22.5", 10);
        sync(workout(null, clientId, seen, null, Instant.now()));
        var edited = workoutBody("COMPLETED", "25", 10);
        sync(workout(null, clientId, edited, seen, Instant.now()));
        metrics.create(new BodyMetricRequest(DAY, new BigDecimal("72.6"), new BigDecimal("80"), null));

        // Even when the deletion is the newer of the two.
        var deletion = deleteWorkout(null, clientId, seen);
        JsonNode reply = sync(deletion, deleteMetric(metricBody("72"), Instant.now()));
        assertThat(reply.path("results").get(0).path("status").asString()).isEqualTo("SUPERSEDED");
        assertThat(reply.path("results").get(0).path("fields").toString()).isEqualTo("[\"exercises\"]");
        assertThat(reply.path("results").get(1).path("status").asString()).isEqualTo("SUPERSEDED");
        assertThat(reply.path("results").get(1).path("fields").toString()).isEqualTo("[\"weightKg\",\"waistCm\"]");
        assertThat(reply.path("workouts")).hasSize(1);
        assertThat(reply.path("bodyMetrics")).hasSize(1);
        assertThat(reply.path("deletedWorkouts")).isEmpty();
        assertThat(status(sync(deletion))).isEqualTo("SUPERSEDED");

        // "Delete it anyway" carries the version it now knows.
        assertThat(sync(deleteWorkout(null, clientId, edited)).path("workouts")).isEmpty();
    }

    private static Map<String, Object> deleteWorkout(Long id, UUID clientId, Map<String, Object> seen) {
        var op = workout(id, clientId, Map.of(), seen, Instant.now());
        op.put("type", "DELETE_WORKOUT");
        return op;
    }

    private static Map<String, Object> deleteMetric(Map<String, Object> seen, Instant at) {
        var op = op("DELETE_BODY_METRIC", Map.of(), seen, at);
        op.put("date", DAY.toString());
        return op;
    }

    private static Map<String, Object> metricBody(String weight) {
        return Map.of("date", DAY.toString(), "weightKg", new BigDecimal(weight));
    }

    private int delete(String path, Object seen) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Content-Type", "application/json")
                .method("DELETE", BodyPublishers.ofString(mapper.writeValueAsString(seen)));
        try (HttpClient client = HttpClient.newHttpClient()) {
            return client.send(request.build(), BodyHandlers.discarding()).statusCode();
        }
    }

    static final UUID UPPER_A = UUID.fromString("00000000-0000-4000-8000-000000000001");
    static final UUID LOWER_A = UUID.fromString("00000000-0000-4000-8000-000000000002");

    static Map<String, Object> routine(UUID id, Map<String, Object> body, Map<String, Object> base, Instant at) {
        var op = op("SAVE_ROUTINE", body, base, at);
        op.put("clientId", id);
        return op;
    }

    static Map<String, Object> routineBody(String name, boolean archived, String... exercises) {
        return Map.of(
                "name",
                name,
                "archived",
                archived,
                "exercises",
                java.util.Arrays.stream(exercises)
                        .map(exercise -> Map.of("name", exercise, "sets", 3, "reps", "8-12"))
                        .toList());
    }

    static Map<String, Object> day(String day, UUID routine) {
        return days(day, routine);
    }

    private static Map<String, Object> days(Object... pairs) {
        Map<String, Object> days = new HashMap<>();
        for (int i = 0; i < pairs.length; i += 2) {
            days.put((String) pairs[i], pairs[i + 1]);
        }
        return days;
    }

    private static String message(JsonNode reply) {
        assertThat(status(reply)).isEqualTo("REJECTED");
        return reply.path("results").get(0).path("message").asString();
    }

    static Map<String, Object> log(Map<String, Object> body, Map<String, Object> base, Instant at) {
        var op = op("SAVE_DAILY_LOG", body, base, at);
        op.put("date", DAY.toString());
        return op;
    }

    static Map<String, Object> workout(
            Long id, UUID clientId, Map<String, Object> body, Map<String, Object> base, Instant at) {
        var op = op("SAVE_WORKOUT", body, base, at);
        op.put("workoutId", id);
        op.put("clientId", clientId);
        return op;
    }

    static Map<String, Object> workoutBody(String status, String weight, int... reps) {
        List<Map<String, Object>> sets = new java.util.ArrayList<>();
        for (int rep : reps) {
            sets.add(Map.of("setNumber", sets.size() + 1, "weightKg", new BigDecimal(weight), "reps", rep));
        }
        return Map.of(
                "date",
                DAY.toString(),
                "workoutType",
                "UPPER_B",
                "status",
                status,
                "exercises",
                List.of(Map.of("exerciseName", "Press", "orderIndex", 1, "sets", sets)));
    }

    private static WorkoutRequest workoutRequest(WorkoutStatus status, String weight, int reps) {
        var set = new ExerciseSetRequest(1, new BigDecimal(weight), reps, null, false);
        return new WorkoutRequest(
                DAY, "UPPER_B", status, null, List.of(new WorkoutExerciseRequest("Press", 1, List.of(set))), null);
    }

    private static DailyLogRequest logRequest(Integer sleep, Integer steps, Integer calories) {
        return new DailyLogRequest(sleep, steps, null, null, null, calories, null, null, null, null);
    }

    private void setEditedAt(String table, Instant at) {
        jdbc.update("update " + table + " set edited_at = ?", java.sql.Timestamp.from(at));
    }

    static String status(JsonNode reply) {
        return reply.path("results").get(0).path("status").asString();
    }

    @SafeVarargs
    final JsonNode sync(Map<String, Object>... ops) throws Exception {
        var response = post("/api/sync", TOKEN, Map.of("ops", List.of(ops)));
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        return mapper.readTree(response.body());
    }

    private HttpResponse<String> post(String path, String token, Object body) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString(mapper.writeValueAsString(body)));
        if (token != null) {
            request.header("Authorization", "Bearer " + token);
        }
        try (HttpClient client = HttpClient.newHttpClient()) {
            return client.send(request.build(), BodyHandlers.ofString());
        }
    }
}
