package com.antonio.bodydashboard.service;

import static com.antonio.bodydashboard.service.Lists.nullSafe;

import com.antonio.bodydashboard.dto.BodyMetricRequest;
import com.antonio.bodydashboard.dto.DailyLogRequest;
import com.antonio.bodydashboard.dto.ExerciseSetRequest;
import com.antonio.bodydashboard.dto.PlanExercise;
import com.antonio.bodydashboard.dto.RoutineRequest;
import com.antonio.bodydashboard.dto.SyncRequest;
import com.antonio.bodydashboard.dto.SyncResponse;
import com.antonio.bodydashboard.dto.SyncResponse.Result;
import com.antonio.bodydashboard.dto.SyncResponse.Status;
import com.antonio.bodydashboard.dto.WorkoutExerciseRequest;
import com.antonio.bodydashboard.dto.WorkoutRequest;
import com.antonio.bodydashboard.entity.BodyMetric;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.entity.ExerciseSet;
import com.antonio.bodydashboard.entity.Routine;
import com.antonio.bodydashboard.entity.ScheduleChange;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutExercise;
import com.antonio.bodydashboard.exception.InvalidRequestException;
import com.antonio.bodydashboard.exception.WorkoutNotFoundException;
import com.antonio.bodydashboard.repository.BodyMetricRepository;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import com.antonio.bodydashboard.repository.RoutineRepository;
import com.antonio.bodydashboard.repository.ScheduleChangeRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.ai.WeeklyAiAnalysisService;
import com.antonio.bodydashboard.service.analytics.WeekRange;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/** Applies changes made offline on the phone, then returns everything the phone shows offline. */
@Service
public class SyncService {
    private static final int DAYS_AHEAD = 14;

    private final WorkoutRepository workoutRepository;
    private final DailyLogRepository dailyLogRepository;
    private final BodyMetricRepository bodyMetricRepository;
    private final WorkoutService workoutService;
    private final DailyLogService dailyLogService;
    private final BodyMetricService bodyMetricService;
    private final RoutineRepository routineRepository;
    private final ScheduleChangeRepository scheduleRepository;
    private final RoutineService routineService;
    private final DashboardService dashboardService;
    private final WeeklyAnalyticsService weeklyAnalyticsService;
    private final WeeklyAiAnalysisService weeklyAiAnalysisService;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate write;
    private final TransactionTemplate snapshot;
    private final Validator validator;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public SyncService(
            WorkoutRepository workoutRepository,
            DailyLogRepository dailyLogRepository,
            BodyMetricRepository bodyMetricRepository,
            WorkoutService workoutService,
            DailyLogService dailyLogService,
            BodyMetricService bodyMetricService,
            RoutineRepository routineRepository,
            ScheduleChangeRepository scheduleRepository,
            RoutineService routineService,
            DashboardService dashboardService,
            WeeklyAnalyticsService weeklyAnalyticsService,
            WeeklyAiAnalysisService weeklyAiAnalysisService,
            JdbcTemplate jdbc,
            PlatformTransactionManager transactionManager,
            Validator validator,
            ObjectMapper objectMapper,
            Clock clock) {
        this.workoutRepository = workoutRepository;
        this.dailyLogRepository = dailyLogRepository;
        this.bodyMetricRepository = bodyMetricRepository;
        this.workoutService = workoutService;
        this.dailyLogService = dailyLogService;
        this.bodyMetricService = bodyMetricService;
        this.routineRepository = routineRepository;
        this.scheduleRepository = scheduleRepository;
        this.routineService = routineService;
        this.dashboardService = dashboardService;
        this.weeklyAnalyticsService = weeklyAnalyticsService;
        this.weeklyAiAnalysisService = weeklyAiAnalysisService;
        this.jdbc = jdbc;
        this.write = new TransactionTemplate(transactionManager);
        this.snapshot = new TransactionTemplate(transactionManager);
        this.snapshot.setReadOnly(true);
        // One consistent view across all the reads below, even while the website is saving.
        this.snapshot.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        this.validator = validator;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    public SyncResponse sync(SyncRequest request) {
        List<Result> results = request.ops().stream().map(this::replay).toList();
        nullSafe(request.health()).forEach(this::importHealth);
        return snapshot.execute(status -> {
            Instant generatedAt = clock.instant();
            LocalDate today = LocalDate.now(clock);
            return new SyncResponse(
                    generatedAt,
                    results,
                    workoutService.getAll(),
                    workoutRepository.findByClientIdNotNull().stream()
                            .collect(Collectors.toMap(Workout::getId, Workout::getClientId)),
                    dailyLogService.getAll(),
                    bodyMetricService.getAll(),
                    routineService.getAll(),
                    routineService.getScheduleChanges(),
                    dashboardService.getGoal(),
                    dashboardService.getDays(WeekRange.containing(today).start(), today.plusDays(DAYS_AHEAD)),
                    weeklyAnalyticsService.getCurrentWeekSummary(),
                    weeklyAiAnalysisService.latest().orElse(null));
        });
    }

    private Result replay(SyncRequest.Op op) {
        try {
            try {
                return applyOnce(op);
            } catch (DataIntegrityViolationException exception) {
                // The website may have created the same day's record meanwhile; the second attempt merges into it.
                return applyOnce(op);
            }
        } catch (WorkoutNotFoundException | InvalidRequestException | IllegalArgumentException exception) {
            return rejected(op, exception.getMessage());
        } catch (DataIntegrityViolationException | JacksonException exception) {
            return rejected(op, "Contains a value the server cannot store");
        }
    }

    private static Result rejected(SyncRequest.Op op, String message) {
        return new Result(op.id(), Status.REJECTED, List.of(), message);
    }

    private Result applyOnce(SyncRequest.Op op) {
        return write.execute(status -> {
            // Waits for a concurrent resend of the same change, so only one of them applies it.
            int inserted = jdbc.update("insert into applied_sync_ops (id) values (?) on conflict do nothing", op.id());
            if (inserted == 0) {
                return objectMapper.readValue(
                        jdbc.queryForObject(
                                "select result_json from applied_sync_ops where id = ?", String.class, op.id()),
                        Result.class);
            }
            Outcome outcome =
                    switch (op.type()) {
                        case SAVE_WORKOUT -> saveWorkout(op);
                        case SAVE_DAILY_LOG -> saveDailyLog(op);
                        case SAVE_BODY_METRIC -> saveBodyMetric(op);
                        case SAVE_ROUTINE -> saveRoutine(op);
                        case SAVE_SCHEDULE -> saveSchedule(op);
                    };
            List<String> kept = outcome.merge().keptFromServer();
            Result result = kept.isEmpty()
                    ? new Result(op.id(), Status.APPLIED, List.of(), null)
                    : new Result(op.id(), Status.SUPERSEDED, kept, "A newer change was already on the server");
            jdbc.update(
                    "update applied_sync_ops set result_json = ?, replaced_json = ? where id = ?",
                    objectMapper.writeValueAsString(result),
                    outcome.merge().replacedServer() ? objectMapper.writeValueAsString(outcome.before()) : null,
                    op.id());
            return result;
        });
    }

    /** What the merge did, and the server's version from before it. */
    private record Outcome(FieldMerge merge, Object before) {}

    private Outcome saveWorkout(SyncRequest.Op op) {
        WorkoutRequest phone = canonical(body(op, WorkoutRequest.class));
        WorkoutRequest base = canonical(base(op, WorkoutRequest.class));
        Workout workout = findWorkout(op).orElseGet(Workout::new);
        boolean isNew = workout.getId() == null;
        WorkoutRequest server = isNew ? base : canonical(toRequest(workout));

        // shortcut: edit times are kept per record, not per field, so an unrelated newer edit can win a field.
        // The losing version is never dropped; keep times per field if that turns up often.
        FieldMerge merge = new FieldMerge(isNewer(op, workout.getEditedAt(), workout.getUpdatedAt()));
        WorkoutRequest merged = new WorkoutRequest(
                merge.pick("date", base.date(), server.date(), phone.date()),
                merge.pick("workoutType", base.workoutType(), server.workoutType(), phone.workoutType()),
                merge.pick("status", base.status(), server.status(), phone.status()),
                merge.pick("notes", base.notes(), server.notes(), phone.notes()),
                merge.pick("exercises", base.exercises(), server.exercises(), phone.exercises()),
                merge.pick(
                        "durationMinutes", base.durationMinutes(), server.durationMinutes(), phone.durationMinutes()));
        if (isNew || !merged.equals(server)) {
            Instant editedAt = latest(op, workout.getEditedAt());
            workoutService.replaceDetails(workout, merged);
            workout.setStatus(merged.status());
            workout.setEditedAt(editedAt);
            if (isNew) {
                workout.setClientId(op.clientId());
            }
            workoutRepository.saveAndFlush(workout);
        }
        return new Outcome(merge, server);
    }

    /** Empty when the phone is sending a workout the server has never seen. */
    private Optional<Workout> findWorkout(SyncRequest.Op op) {
        if (op.workoutId() != null) {
            return Optional.of(workoutRepository
                    .findLockedById(op.workoutId())
                    .orElseThrow(() -> new WorkoutNotFoundException(op.workoutId())));
        }
        if (op.clientId() == null) {
            throw new IllegalArgumentException("A workout ID is required");
        }
        return workoutRepository.findLockedByClientId(op.clientId());
    }

    private Outcome saveDailyLog(SyncRequest.Op op) {
        if (op.date() == null) {
            throw new IllegalArgumentException("date is required");
        }
        DailyLogRequest phone = canonical(body(op, DailyLogRequest.class));
        DailyLogRequest base = canonical(base(op, DailyLogRequest.class));
        DailyLog log = dailyLogRepository.findLockedByDate(op.date()).orElseGet(DailyLog::new);
        boolean isNew = log.getId() == null;
        DailyLogRequest server = isNew ? base : canonical(toRequest(log));

        FieldMerge merge = new FieldMerge(isNewer(op, log.getEditedAt(), log.getUpdatedAt()));
        DailyLogRequest merged = new DailyLogRequest(
                merge.pick(
                        "sleepMinutes",
                        base(
                                base.sleepMinutes(),
                                server.sleepMinutes(),
                                log.getImportedSleepMinutes(),
                                phone.sleepMinutes()),
                        server.sleepMinutes(),
                        phone.sleepMinutes()),
                merge.pick(
                        "steps",
                        base(base.steps(), server.steps(), log.getImportedSteps(), phone.steps()),
                        server.steps(),
                        phone.steps()),
                merge.pick("energy", base.energy(), server.energy(), phone.energy()),
                merge.pick("painNotes", base.painNotes(), server.painNotes(), phone.painNotes()),
                merge.pick("recoveryNotes", base.recoveryNotes(), server.recoveryNotes(), phone.recoveryNotes()),
                merge.pick(
                        "estimatedCalories",
                        base.estimatedCalories(),
                        server.estimatedCalories(),
                        phone.estimatedCalories()),
                merge.pick(
                        "estimatedProteinGrams",
                        base.estimatedProteinGrams(),
                        server.estimatedProteinGrams(),
                        phone.estimatedProteinGrams()));
        if (isNew || !merged.equals(server)) {
            Instant editedAt = latest(op, log.getEditedAt());
            log.setDate(op.date());
            DailyLogPersistenceService.replaceDetails(log, merged);
            log.setEditedAt(editedAt);
            dailyLogRepository.saveAndFlush(log);
        }
        return new Outcome(merge, server);
    }

    /** Fills what nobody typed. It is not an edit, so it leaves editedAt alone. */
    private void importHealth(SyncRequest.HealthDay day) {
        Integer steps = within(day.steps(), 200_000);
        Integer sleep = within(day.sleepMinutes(), 1440);
        if (day.date() == null || (steps == null && sleep == null)) {
            return;
        }
        try {
            write.executeWithoutResult(status -> {
                DailyLog log = dailyLogRepository.findLockedByDate(day.date()).orElseGet(DailyLog::new);
                boolean fillSteps = canFill(steps, log.getSteps(), log.getImportedSteps());
                boolean fillSleep = canFill(sleep, log.getSleepMinutes(), log.getImportedSleepMinutes());
                if (!fillSteps && !fillSleep) {
                    return;
                }
                log.setDate(day.date());
                if (fillSteps) {
                    log.setSteps(steps);
                    log.setImportedSteps(steps);
                }
                if (fillSleep) {
                    log.setSleepMinutes(sleep);
                    log.setImportedSleepMinutes(sleep);
                }
                dailyLogRepository.saveAndFlush(log);
            });
        } catch (DataIntegrityViolationException exception) {
            // The website created this day's log at the same moment. The next sync sends the same numbers again.
        }
    }

    /** A bad reading is skipped, because refusing the request would also hold up the changes sent with it. */
    private static Integer within(Integer value, int max) {
        return value != null && value > 0 && value <= max ? value : null;
    }

    private static boolean canFill(Integer value, Integer current, Integer imported) {
        return value != null && !value.equals(current) && (current == null || current.equals(imported));
    }

    /** An imported value is nobody's edit, so a phone edit replaces it whatever its time. */
    private static Integer base(Integer base, Integer server, Integer imported, Integer phone) {
        return server != null && server.equals(imported) && !Objects.equals(phone, base) ? server : base;
    }

    private Outcome saveBodyMetric(SyncRequest.Op op) {
        BodyMetricRequest phone = canonical(body(op, BodyMetricRequest.class));
        BodyMetricRequest base = canonical(base(op, BodyMetricRequest.class));
        BodyMetric metric = bodyMetricRepository.findLockedByDate(phone.date()).orElseGet(BodyMetric::new);
        boolean isNew = metric.getId() == null;
        BodyMetricRequest server = isNew
                ? base
                : canonical(new BodyMetricRequest(
                        metric.getDate(), metric.getWeightKg(), metric.getWaistCm(), metric.getBodyFatPercentage()));

        FieldMerge merge = new FieldMerge(isNewer(op, metric.getEditedAt(), metric.getCreatedAt()));
        BodyMetricRequest merged = new BodyMetricRequest(
                phone.date(),
                merge.pick("weightKg", base.weightKg(), server.weightKg(), phone.weightKg()),
                merge.pick("waistCm", base.waistCm(), server.waistCm(), phone.waistCm()),
                merge.pick(
                        "bodyFatPercentage",
                        base.bodyFatPercentage(),
                        server.bodyFatPercentage(),
                        phone.bodyFatPercentage()));
        if (isNew || !merged.equals(server)) {
            Instant editedAt = latest(op, metric.getEditedAt());
            BodyMetricService.replaceDetails(metric, merged);
            metric.setEditedAt(editedAt);
            bodyMetricRepository.saveAndFlush(metric);
        }
        return new Outcome(merge, server);
    }

    private Outcome saveRoutine(SyncRequest.Op op) {
        if (op.clientId() == null) {
            throw new IllegalArgumentException("A routine ID is required");
        }
        RoutineRequest phone = canonical(body(op, RoutineRequest.class));
        RoutineRequest base = canonical(base(op, RoutineRequest.class));
        Routine routine = routineRepository.findLockedById(op.clientId()).orElseGet(() -> new Routine(op.clientId()));
        boolean isNew = routine.getName() == null;
        RoutineRequest server = isNew ? base : canonical(routineService.toRequest(routine));
        if (server.archived() && !base.archived() && !phone.archived()) {
            throw new IllegalArgumentException("This routine was deleted on the server");
        }

        FieldMerge merge = new FieldMerge(isNewer(op, routine.getEditedAt(), null));
        RoutineRequest merged = new RoutineRequest(
                merge.pick("name", base.name(), server.name(), phone.name()),
                merge.pick("exercises", base.exercises(), server.exercises(), phone.exercises()),
                merge.pick("archived", base.archived(), server.archived(), phone.archived()));
        if (isNew || !merged.equals(server)) {
            routineService.replaceDetails(routine, merged, latest(op, routine.getEditedAt()), madeOn(op));
        }
        return new Outcome(merge, server);
    }

    /** Each weekday is a field with its own edit time. */
    private Outcome saveSchedule(SyncRequest.Op op) {
        Map<DayOfWeek, UUID> phone = week(op.body());
        Map<DayOfWeek, UUID> base = week(op.base());
        List<ScheduleChange> changes = scheduleRepository.findAllLocked();
        Map<DayOfWeek, UUID> server = new EnumMap<>(DayOfWeek.class);
        FieldMerge merge = new FieldMerge(true);
        phone.forEach((day, routine) -> {
            Optional<ScheduleChange> latest = RoutineService.latest(changes, day);
            UUID stored = latest.map(ScheduleChange::getRoutineId).orElse(null);
            Instant editedAt = latest.map(ScheduleChange::getEditedAt).orElse(null);
            server.put(day, stored);
            UUID merged = merge.pick(day.name(), base.get(day), stored, routine, isNewer(op, editedAt, null));
            routineService.setDay(changes, day, merged, latest(op, editedAt), madeOn(op));
        });
        return new Outcome(merge, server);
    }

    private Map<DayOfWeek, UUID> week(Map<String, Object> days) {
        return objectMapper.convertValue(days == null ? Map.of() : days, new TypeReference<>() {});
    }

    private LocalDate madeOn(SyncRequest.Op op) {
        return LocalDate.ofInstant(occurredAt(op), clock.getZone());
    }

    /** A phone clock running ahead must not beat edits that have not happened yet. */
    private Instant occurredAt(SyncRequest.Op op) {
        Instant now = clock.instant();
        return op.occurredAt().isAfter(now) ? now : op.occurredAt();
    }

    private boolean isNewer(SyncRequest.Op op, Instant editedAt, LocalDateTime fallback) {
        if (editedAt == null && fallback == null) {
            return true;
        }
        Instant server = editedAt != null
                ? editedAt
                : fallback.atZone(ZoneId.systemDefault()).toInstant();
        return occurredAt(op).isAfter(server);
    }

    private Instant latest(SyncRequest.Op op, Instant editedAt) {
        Instant at = occurredAt(op);
        return editedAt != null && editedAt.isAfter(at) ? editedAt : at;
    }

    private <T> T body(SyncRequest.Op op, Class<T> type) {
        T body = objectMapper.convertValue(op.body(), type);
        String errors = validator.validate(body).stream()
                .map(ConstraintViolation::getMessage)
                .distinct()
                .sorted()
                .collect(Collectors.joining("; "));
        if (!errors.isEmpty()) {
            throw new IllegalArgumentException(errors);
        }
        return body;
    }

    private <T> T base(SyncRequest.Op op, Class<T> type) {
        return objectMapper.convertValue(op.base() == null ? Map.of() : op.base(), type);
    }

    // Canonical forms make equal values compare equal: 22.5 and 22.50, blank and missing notes, set order.

    private static WorkoutRequest canonical(WorkoutRequest request) {
        return new WorkoutRequest(
                request.date(),
                request.workoutType(),
                request.status(),
                blankToNull(request.notes()),
                nullSafe(request.exercises()).stream()
                        .map(exercise -> new WorkoutExerciseRequest(
                                exercise.exerciseName(),
                                exercise.orderIndex(),
                                nullSafe(exercise.sets()).stream()
                                        .map(set -> new ExerciseSetRequest(
                                                set.setNumber(),
                                                canonical(set.weightKg()),
                                                set.reps(),
                                                set.rir(),
                                                Boolean.TRUE.equals(set.warmup())))
                                        .sorted(Comparator.comparing(ExerciseSetRequest::setNumber))
                                        .toList()))
                        .sorted(Comparator.comparing(WorkoutExerciseRequest::orderIndex))
                        .toList(),
                request.durationMinutes());
    }

    private static DailyLogRequest canonical(DailyLogRequest request) {
        return new DailyLogRequest(
                request.sleepMinutes(),
                request.steps(),
                request.energy(),
                blankToNull(request.painNotes()),
                blankToNull(request.recoveryNotes()),
                request.estimatedCalories(),
                request.estimatedProteinGrams());
    }

    private static BodyMetricRequest canonical(BodyMetricRequest request) {
        return new BodyMetricRequest(
                request.date(),
                canonical(request.weightKg()),
                canonical(request.waistCm()),
                canonical(request.bodyFatPercentage()));
    }

    private static RoutineRequest canonical(RoutineRequest request) {
        return new RoutineRequest(
                request.name() == null ? null : request.name().strip(),
                nullSafe(request.exercises()).stream()
                        .map(exercise -> new PlanExercise(
                                exercise.name().strip(),
                                exercise.sets(),
                                blankToNull(exercise.setPrescription()),
                                blankToNull(exercise.reps()),
                                blankToNull(exercise.rir()),
                                blankToNull(exercise.rest()),
                                blankToNull(exercise.notes())))
                        .toList(),
                request.archived());
    }

    private static BigDecimal canonical(BigDecimal value) {
        return value == null ? null : value.stripTrailingZeros();
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private static WorkoutRequest toRequest(Workout workout) {
        return new WorkoutRequest(
                workout.getDate(),
                workout.getWorkoutType(),
                workout.getStatus(),
                workout.getNotes(),
                workout.getExercises().stream().map(SyncService::toRequest).toList(),
                workout.getDurationMinutes());
    }

    private static WorkoutExerciseRequest toRequest(WorkoutExercise exercise) {
        return new WorkoutExerciseRequest(
                exercise.getExerciseName(),
                exercise.getOrderIndex(),
                exercise.getSets().stream().map(SyncService::toRequest).toList());
    }

    private static ExerciseSetRequest toRequest(ExerciseSet set) {
        return new ExerciseSetRequest(
                set.getSetNumber(), set.getWeightKg(), set.getReps(), set.getRir(), set.isWarmup());
    }

    private static DailyLogRequest toRequest(DailyLog log) {
        return new DailyLogRequest(
                log.getSleepMinutes(),
                log.getSteps(),
                log.getEnergy(),
                log.getPainNotes(),
                log.getRecoveryNotes(),
                log.getEstimatedCalories(),
                log.getEstimatedProteinGrams());
    }
}
