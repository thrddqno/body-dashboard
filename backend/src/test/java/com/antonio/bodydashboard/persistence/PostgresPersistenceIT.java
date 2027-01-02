package com.antonio.bodydashboard.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.catchThrowable;

import com.antonio.bodydashboard.dto.BodyMetricRequest;
import com.antonio.bodydashboard.dto.DailyLogChanges;
import com.antonio.bodydashboard.dto.DailyLogRequest;
import com.antonio.bodydashboard.dto.DailyLogResponse;
import com.antonio.bodydashboard.dto.ExerciseSetRequest;
import com.antonio.bodydashboard.dto.HabitTargetsRequest;
import com.antonio.bodydashboard.dto.HabitTargetsResponse;
import com.antonio.bodydashboard.dto.WorkoutExerciseRequest;
import com.antonio.bodydashboard.dto.WorkoutRequest;
import com.antonio.bodydashboard.entity.BodyMetric;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.entity.EnergyLevel;
import com.antonio.bodydashboard.entity.SleepTarget;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.exception.DuplicateBodyMetricDateException;
import com.antonio.bodydashboard.exception.PersistenceConstraintViolation;
import com.antonio.bodydashboard.repository.BodyMetricRepository;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.BodyMetricService;
import com.antonio.bodydashboard.service.DailyLogService;
import com.antonio.bodydashboard.service.HabitTargetsService;
import com.antonio.bodydashboard.service.WorkoutService;
import java.math.BigDecimal;
import java.sql.Connection;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.Environment;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest
@Import(PostgresPersistenceIT.ContainerConfiguration.class)
class PostgresPersistenceIT {

    @Autowired
    private PostgreSQLContainer postgres;

    @Autowired
    private DataSource dataSource;

    @Autowired
    private Flyway flyway;

    @Autowired
    private Environment environment;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private BodyMetricRepository bodyMetricRepository;

    @Autowired
    private DailyLogRepository dailyLogRepository;

    @Autowired
    private WorkoutRepository workoutRepository;

    @Autowired
    private BodyMetricService bodyMetricService;

    @Autowired
    private DailyLogService dailyLogService;

    @Autowired
    private WorkoutService workoutService;

    @Autowired
    private HabitTargetsService habitTargetsService;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void replacesOneSetOfHabitTargetsAndKeepsTheOthers() {
        LocalDate monday = LocalDate.of(2040, 1, 2);
        SleepTarget night = new SleepTarget(LocalTime.of(23, 30), LocalTime.of(6, 45));
        habitTargetsService.save(
                monday, new HabitTargetsRequest(Map.of(DayOfWeek.MONDAY, night, DayOfWeek.FRIDAY, night), 8000));
        habitTargetsService.save(monday.plusDays(7), new HabitTargetsRequest(Map.of(), 9000));
        SleepTarget later = new SleepTarget(LocalTime.of(0, 30), LocalTime.of(8, 0));
        habitTargetsService.save(monday, new HabitTargetsRequest(Map.of(DayOfWeek.MONDAY, later), null));

        assertThat(habitTargetsService.getAll())
                .containsExactly(
                        new HabitTargetsResponse(monday, Map.of(DayOfWeek.MONDAY, later), null),
                        new HabitTargetsResponse(monday.plusDays(7), Map.of(), 9000));
    }

    @BeforeEach
    void cleanDatabase() {
        workoutRepository.deleteAll();
        dailyLogRepository.deleteAll();
        bodyMetricRepository.deleteAll();
    }

    @Test
    void startsPostgresAppliesFlywayAndValidatesJpaSchema() throws Exception {
        assertThat(postgres.isRunning()).isTrue();
        try (Connection connection = dataSource.getConnection()) {
            assertThat(connection.getMetaData().getDatabaseProductName()).isEqualTo("PostgreSQL");
        }
        assertThat(environment.getProperty("spring.jpa.hibernate.ddl-auto")).isEqualTo("validate");
        assertThat(flyway.info().pending()).isEmpty();
        assertThat(flyway.info().applied())
                .extracting(info -> info.getVersion().getVersion())
                .containsExactly(
                        "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17",
                        "18", "19");
    }

    @Test
    void enforcesNamedConstraintsAndNumericDefinitions() {
        List<String> constraints = jdbcTemplate.queryForList(
                "select conname from pg_constraint where connamespace = 'public'::regnamespace", String.class);
        assertThat(constraints)
                .contains(
                        "uq_body_metrics_date",
                        "chk_body_metrics_weight_kg_positive",
                        "uq_daily_logs_date",
                        "chk_daily_logs_energy_value",
                        "chk_workouts_status",
                        "chk_exercise_sets_rir_range");

        assertNumericColumn("body_metrics", "weight_kg", 6, 2);
        assertNumericColumn("body_metrics", "waist_cm", 6, 2);
        assertNumericColumn("body_metrics", "body_fat_percentage", 5, 2);
        assertNumericColumn("exercise_sets", "weight_kg", 7, 2);

        assertThatThrownBy(() -> jdbcTemplate.update(
                        "insert into body_metrics (date, weight_kg) values (?, ?)",
                        LocalDate.of(2026, 1, 1),
                        BigDecimal.ZERO))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbcTemplate.update(
                        "insert into daily_logs (date, energy) values (?, ?)", LocalDate.of(2026, 1, 2), "EXHAUSTED"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbcTemplate.update(
                        "insert into workouts (date, workout_type, status) values (?, ?, ?)",
                        LocalDate.of(2026, 1, 3),
                        "UPPER",
                        "DONE"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbcTemplate.update(
                        "insert into body_metrics (date, weight_kg) values (?, ?)",
                        LocalDate.of(2026, 1, 4),
                        new BigDecimal("10000.00")))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void preservesPrecisionUniquenessAndNestedAggregatePersistence() {
        BodyMetric metric = new BodyMetric();
        metric.setDate(LocalDate.of(2026, 2, 1));
        metric.setWeightKg(new BigDecimal("9999.99"));
        BodyMetric saved = bodyMetricRepository.saveAndFlush(metric);

        assertThat(bodyMetricRepository.findById(saved.getId()).orElseThrow().getWeightKg())
                .isEqualByComparingTo("9999.99");
        BodyMetric duplicate = new BodyMetric();
        duplicate.setDate(metric.getDate());
        duplicate.setWeightKg(new BigDecimal("80.00"));
        Throwable duplicateFailure = catchThrowable(() -> bodyMetricRepository.saveAndFlush(duplicate));
        assertThat(duplicateFailure).isInstanceOf(DataIntegrityViolationException.class);
        assertThat(PersistenceConstraintViolation.isConstraint(duplicateFailure, "uq_body_metrics_date"))
                .isTrue();

        WorkoutRequest workout = new WorkoutRequest(
                LocalDate.of(2026, 2, 2),
                "UPPER",
                WorkoutStatus.COMPLETED,
                null,
                List.of(new WorkoutExerciseRequest(
                        "Bench Press", 1, List.of(new ExerciseSetRequest(1, new BigDecimal("80.25"), 8, 2, false)))),
                55);
        Long workoutId = workoutService.create(workout).id();
        assertThat(jdbcTemplate.queryForObject(
                        "select count(*) from workout_exercises where workout_id = ?", Long.class, workoutId))
                .isEqualTo(1L);
        assertThat(jdbcTemplate.queryForObject("select count(*) from exercise_sets", Long.class))
                .isEqualTo(1L);
    }

    @Test
    void runsLastExerciseAndFreshnessQueriesOnPostgres() {
        Long earlier = workoutService
                .create(new WorkoutRequest(
                        LocalDate.of(2026, 2, 2),
                        "UPPER",
                        WorkoutStatus.COMPLETED,
                        null,
                        List.of(new WorkoutExerciseRequest(
                                " Bench Press ",
                                1,
                                List.of(new ExerciseSetRequest(1, new BigDecimal("80.25"), 8, 2, false)))),
                        null))
                .id();
        workoutService.create(new WorkoutRequest(
                LocalDate.of(2026, 2, 3),
                "UPPER",
                WorkoutStatus.COMPLETED,
                null,
                List.of(new WorkoutExerciseRequest("bench press", 1, List.of())),
                null));

        assertThat(workoutService.findLastExercise("BENCH PRESS", LocalDate.of(2026, 2, 10), null))
                .hasValueSatisfying(last -> {
                    assertThat(last.workoutId()).isEqualTo(earlier);
                    assertThat(last.sets()).hasSize(1);
                });
        assertThat(workoutService.findLastExercise("Bench Press", LocalDate.of(2026, 2, 10), earlier))
                .isEmpty();

        LocalDateTime past = LocalDateTime.of(2000, 1, 1, 0, 0);
        assertThat(workoutRepository.existsByCreatedAtAfterOrUpdatedAtAfter(past, past))
                .isTrue();
        assertThat(dailyLogRepository.existsByCreatedAtAfterOrUpdatedAtAfter(past, past))
                .isFalse();
        assertThat(bodyMetricRepository.existsByCreatedAtAfter(past)).isFalse();
    }

    @Test
    void returnsTheBodyMetricDuplicateDomainError() {
        BodyMetricRequest request =
                new BodyMetricRequest(LocalDate.of(2026, 3, 1), new BigDecimal("80.00"), null, null);
        bodyMetricService.create(request);

        assertThatThrownBy(() -> bodyMetricService.create(request))
                .isInstanceOf(DuplicateBodyMetricDateException.class)
                .hasMessage("Body metric already exists for date: 2026-03-01");
    }

    @Test
    void postgresExposesTheNamedConstraintDuringConcurrentFirstInserts() throws Exception {
        LocalDate date = LocalDate.of(2026, 3, 2);
        CyclicBarrier afterRead = new CyclicBarrier(2);

        try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
            Future<Throwable> first = executor.submit(() -> insertDailyLogAfterRead(date, 4000, afterRead));
            Future<Throwable> second = executor.submit(() -> insertDailyLogAfterRead(date, 9000, afterRead));

            List<Throwable> results = Arrays.asList(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS));
            assertThat(results).filteredOn(result -> result == null).hasSize(1);
            assertThat(results)
                    .filteredOn(result -> result != null)
                    .singleElement()
                    .satisfies(failure -> {
                        assertThat(failure).isInstanceOf(DataIntegrityViolationException.class);
                        assertThat(PersistenceConstraintViolation.isConstraint(failure, "uq_daily_logs_date"))
                                .isTrue();
                    });
        }

        assertThat(dailyLogRepository.count()).isEqualTo(1);
    }

    @Test
    void concurrentFirstDailyUpsertsBothSucceedAndLeaveOneCompleteReplacement() throws Exception {
        LocalDate date = LocalDate.of(2026, 4, 1);
        DailyLogRequest first =
                new DailyLogRequest(420, 4000, EnergyLevel.LOW, "first pain", null, 2000, 120, null, null, null);
        DailyLogRequest second =
                new DailyLogRequest(480, 9000, EnergyLevel.HIGH, null, "second recovery", 2500, 170, null, null, null);
        CountDownLatch start = new CountDownLatch(1);

        try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
            Future<DailyLogResponse> firstResult = executor.submit(() -> upsertAfter(start, date, first));
            Future<DailyLogResponse> secondResult = executor.submit(() -> upsertAfter(start, date, second));
            start.countDown();

            DailyLogResponse firstResponse = firstResult.get(15, TimeUnit.SECONDS);
            DailyLogResponse secondResponse = secondResult.get(15, TimeUnit.SECONDS);
            assertThat(firstResponse.id()).isEqualTo(secondResponse.id());
        }

        assertThat(dailyLogRepository.count()).isEqualTo(1);
        var persisted = dailyLogRepository.findByDate(date).orElseThrow();
        assertThat(List.of(persisted.getSleepMinutes(), persisted.getSteps()))
                .isIn(List.of(420, 4000), List.of(480, 9000));
        if (persisted.getSleepMinutes() == 420) {
            assertThat(persisted.getEnergy()).isEqualTo(EnergyLevel.LOW);
            assertThat(persisted.getPainNotes()).isEqualTo("first pain");
            assertThat(persisted.getRecoveryNotes()).isNull();
            assertThat(persisted.getEstimatedCalories()).isEqualTo(2000);
            assertThat(persisted.getEstimatedProteinGrams()).isEqualTo(120);
        } else {
            assertThat(persisted.getEnergy()).isEqualTo(EnergyLevel.HIGH);
            assertThat(persisted.getPainNotes()).isNull();
            assertThat(persisted.getRecoveryNotes()).isEqualTo("second recovery");
            assertThat(persisted.getEstimatedCalories()).isEqualTo(2500);
            assertThat(persisted.getEstimatedProteinGrams()).isEqualTo(170);
        }
    }

    @Test
    void concurrentChangesToDifferentDailyFieldsAreBothKept() throws Exception {
        LocalDate date = LocalDate.of(2026, 4, 2);
        DailyLogRequest steps = new DailyLogRequest(null, 9000, null, null, null, null, null, null, null, null);
        DailyLogRequest energy =
                new DailyLogRequest(null, null, EnergyLevel.HIGH, null, null, null, null, null, null, null);
        CountDownLatch start = new CountDownLatch(1);

        try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
            List<Future<DailyLogResponse>> saves = List.of(steps, energy).stream()
                    .map(values -> executor.submit(() -> {
                        start.await();
                        return dailyLogService.saveChanges(date, new DailyLogChanges(values, null));
                    }))
                    .toList();
            start.countDown();
            for (var save : saves) save.get(15, TimeUnit.SECONDS);
        }

        var persisted = dailyLogRepository.findByDate(date).orElseThrow();
        assertThat(persisted.getSteps()).isEqualTo(9000);
        assertThat(persisted.getEnergy()).isEqualTo(EnergyLevel.HIGH);
    }

    private Throwable insertDailyLogAfterRead(LocalDate date, int steps, CyclicBarrier afterRead) {
        try {
            transactionTemplate.executeWithoutResult(status -> {
                assertThat(dailyLogRepository.findByDate(date)).isEmpty();
                try {
                    afterRead.await(10, TimeUnit.SECONDS);
                } catch (Exception exception) {
                    throw new IllegalStateException(exception);
                }
                var dailyLog = new DailyLog();
                dailyLog.setDate(date);
                dailyLog.setSteps(steps);
                dailyLogRepository.saveAndFlush(dailyLog);
            });
            return null;
        } catch (Throwable failure) {
            return failure;
        }
    }

    private DailyLogResponse upsertAfter(CountDownLatch start, LocalDate date, DailyLogRequest request)
            throws InterruptedException {
        start.await();
        return dailyLogService.upsert(date, request);
    }

    private void assertNumericColumn(String table, String column, int precision, int scale) {
        Map<String, Object> definition = jdbcTemplate.queryForMap("""
				select numeric_precision, numeric_scale
				from information_schema.columns
				where table_schema = 'public' and table_name = ? and column_name = ?
				""", table, column);
        assertThat(((Number) definition.get("numeric_precision")).intValue()).isEqualTo(precision);
        assertThat(((Number) definition.get("numeric_scale")).intValue()).isEqualTo(scale);
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class ContainerConfiguration {

        @Bean
        @ServiceConnection
        PostgreSQLContainer postgresContainer() {
            return new PostgreSQLContainer("postgres:16-alpine");
        }
    }
}
