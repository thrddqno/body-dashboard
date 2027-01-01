package com.antonio.bodydashboard.service;

import static com.antonio.bodydashboard.service.Lists.nullSafe;

import com.antonio.bodydashboard.dto.ActivityRequest;
import com.antonio.bodydashboard.dto.BodyMetricRequest;
import com.antonio.bodydashboard.dto.DailyLogRequest;
import com.antonio.bodydashboard.dto.MissedReasonRequest;
import com.antonio.bodydashboard.dto.PlanExercise;
import com.antonio.bodydashboard.dto.RoutineRequest;
import com.antonio.bodydashboard.dto.SyncRequest;
import com.antonio.bodydashboard.dto.SyncResponse;
import com.antonio.bodydashboard.dto.SyncResponse.Result;
import com.antonio.bodydashboard.dto.SyncResponse.Status;
import com.antonio.bodydashboard.dto.WorkoutMoveRequest;
import com.antonio.bodydashboard.dto.WorkoutRequest;
import com.antonio.bodydashboard.entity.Activity;
import com.antonio.bodydashboard.entity.BodyMetric;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.entity.MissedReason;
import com.antonio.bodydashboard.entity.MissedWorkoutReason;
import com.antonio.bodydashboard.entity.Routine;
import com.antonio.bodydashboard.entity.ScheduleChange;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.exception.InvalidRequestException;
import com.antonio.bodydashboard.exception.RecordDeletedException;
import com.antonio.bodydashboard.exception.WorkoutNotFoundException;
import com.antonio.bodydashboard.repository.BodyMetricRepository;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import com.antonio.bodydashboard.repository.RoutineRepository;
import com.antonio.bodydashboard.repository.ScheduleChangeRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.ai.WeeklyAiAnalysisService;
import com.antonio.bodydashboard.service.analytics.HabitService;
import com.antonio.bodydashboard.service.analytics.WeekRange;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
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
    private final WorkoutMoveService workoutMoveService;
    private final MissedReasonService missedReasonService;
    private final ActivityService activityService;
    private final DashboardService dashboardService;
    private final WeeklyAnalyticsService weeklyAnalyticsService;
    private final WeeklyAiAnalysisService weeklyAiAnalysisService;
    private final HabitService habitService;
    private final HabitTargetsService habitTargetsService;
    private final DeletedRecords deletedRecords;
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
            WorkoutMoveService workoutMoveService,
            MissedReasonService missedReasonService,
            ActivityService activityService,
            DashboardService dashboardService,
            WeeklyAnalyticsService weeklyAnalyticsService,
            WeeklyAiAnalysisService weeklyAiAnalysisService,
            HabitService habitService,
            HabitTargetsService habitTargetsService,
            DeletedRecords deletedRecords,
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
        this.workoutMoveService = workoutMoveService;
        this.missedReasonService = missedReasonService;
        this.activityService = activityService;
        this.dashboardService = dashboardService;
        this.weeklyAnalyticsService = weeklyAnalyticsService;
        this.weeklyAiAnalysisService = weeklyAiAnalysisService;
        this.habitService = habitService;
        this.habitTargetsService = habitTargetsService;
        this.deletedRecords = deletedRecords;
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
                    deletedRecords.workoutIds(),
                    dailyLogService.getAll(),
                    bodyMetricService.getAll(),
                    routineService.getAll(),
                    routineService.getScheduleChanges(),
                    workoutMoveService.getAll(),
                    missedReasonService.getAll(),
                    activityService.getAll(),
                    dashboardService.getGoal(),
                    dashboardService.getDays(WeekRange.containing(today).start(), today.plusDays(DAYS_AHEAD)),
                    weeklyAnalyticsService.getCurrentWeekSummary(),
                    weeklyAiAnalysisService.latest().orElse(null),
                    habitService.today(),
                    habitTargetsService.getAll());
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
        } catch (RecordDeletedException exception) {
            return new Result(op.id(), Status.DELETED, List.of(), exception.getMessage());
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
                        case SAVE_MOVE -> saveMove(op);
                        case SAVE_MISSED_REASON -> saveMissedReason(op);
                        case SAVE_ACTIVITY -> saveActivity(op);
                        case DELETE_WORKOUT -> deleteWorkout(op);
                        case DELETE_BODY_METRIC -> deleteBodyMetric(op);
                    };
            List<String> kept = outcome.kept();
            Result result = kept.isEmpty()
                    ? new Result(op.id(), Status.APPLIED, List.of(), null)
                    : new Result(op.id(), Status.SUPERSEDED, kept, "A newer change was already on the server");
            jdbc.update(
                    "update applied_sync_ops set result_json = ?, replaced_json = ? where id = ?",
                    objectMapper.writeValueAsString(result),
                    outcome.replaced() == null ? null : objectMapper.writeValueAsString(outcome.replaced()),
                    op.id());
            return result;
        });
    }

    /** Fields the server kept, and its earlier version when the phone replaced an edit in it. */
    private record Outcome(List<String> kept, Object replaced) {
        static Outcome of(FieldMerge merge, Object before) {
            return new Outcome(merge.keptFromServer(), merge.replacedServer() ? before : null);
        }
    }

    private Outcome deleteWorkout(SyncRequest.Op op) {
        if (op.workoutId() == null && op.clientId() == null) {
            throw new IllegalArgumentException("A workout ID is required");
        }
        Optional<Workout> found = op.workoutId() != null
                ? workoutRepository.findLockedById(op.workoutId())
                : workoutRepository.findLockedByClientId(op.clientId());
        List<String> unseen = found.map(workout -> differing(
                        WorkoutService.canonical(base(op, WorkoutRequest.class)), WorkoutService.toRequest(workout)))
                .orElse(List.of());
        if (unseen.isEmpty()) {
            found.ifPresent(workout -> workoutService.remove(workout, occurredAt(op)));
        }
        return new Outcome(unseen, null);
    }

    private Outcome deleteBodyMetric(SyncRequest.Op op) {
        if (op.date() == null) {
            throw new IllegalArgumentException("date is required");
        }
        Optional<BodyMetric> found = bodyMetricRepository.findLockedByDate(op.date());
        List<String> unseen = found.map(metric -> differing(
                        BodyMetricService.canonical(base(op, BodyMetricRequest.class)),
                        BodyMetricService.toRequest(metric)))
                .orElse(List.of());
        if (unseen.isEmpty()) {
            found.ifPresent(metric -> bodyMetricService.remove(metric, occurredAt(op)));
        }
        return new Outcome(unseen, null);
    }

    private List<String> differing(Object seen, Object server) {
        Map<String, Object> before = objectMapper.convertValue(seen, new TypeReference<>() {});
        Map<String, Object> now = objectMapper.convertValue(server, new TypeReference<>() {});
        return now.keySet().stream()
                .filter(field -> !Objects.equals(before.get(field), now.get(field)))
                .toList();
    }

    private Outcome saveWorkout(SyncRequest.Op op) {
        WorkoutRequest phone = WorkoutService.canonical(body(op, WorkoutRequest.class));
        WorkoutRequest base = WorkoutService.canonical(base(op, WorkoutRequest.class));
        Workout workout = findWorkout(op).orElseGet(Workout::new);
        boolean isNew = workout.getId() == null;
        WorkoutRequest server = isNew ? base : WorkoutService.toRequest(workout);

        // shortcut: edit times are kept per record, not per field, so an unrelated newer edit can win a field.
        // The losing version is never dropped; keep times per field if that turns up often.
        FieldMerge merge = new FieldMerge(isNewer(op, workout.getEditedAt(), workout.getUpdatedAt()));
        WorkoutRequest merged = WorkoutService.merge(merge, base, server, phone);
        if (isNew || !merged.equals(server)) {
            Instant editedAt = latest(op, workout.getEditedAt());
            workoutService.replaceDetails(workout, merged);
            workout.setStatus(merged.status());
            workout.setEditedAt(editedAt);
            if (isNew) {
                workout.setClientId(op.clientId());
            }
            workoutService.store(workout);
        }
        return Outcome.of(merge, server);
    }

    /** Empty when the phone is sending a workout the server has never seen. */
    private Optional<Workout> findWorkout(SyncRequest.Op op) {
        if (op.workoutId() != null) {
            return Optional.of(workoutRepository
                    .findLockedById(op.workoutId())
                    .orElseThrow(() -> deletedRecords.contains(DeletedRecords.Kind.WORKOUT, op.workoutId())
                            ? new RecordDeletedException("workout")
                            : new WorkoutNotFoundException(op.workoutId())));
        }
        if (op.clientId() == null) {
            throw new IllegalArgumentException("A workout ID is required");
        }
        Optional<Workout> workout = workoutRepository.findLockedByClientId(op.clientId());
        if (workout.isEmpty() && deletedRecords.containsWorkout(op.clientId())) {
            throw new RecordDeletedException("workout");
        }
        return workout;
    }

    private Outcome saveDailyLog(SyncRequest.Op op) {
        if (op.date() == null) {
            throw new IllegalArgumentException("date is required");
        }
        DailyLogRequest phone = DailyLogPersistenceService.canonical(body(op, DailyLogRequest.class));
        DailyLogRequest base = DailyLogPersistenceService.canonical(base(op, DailyLogRequest.class));
        DailyLog log = dailyLogRepository.findLockedByDate(op.date()).orElseGet(DailyLog::new);
        boolean isNew = log.getId() == null;
        DailyLogRequest server = isNew ? base : DailyLogPersistenceService.toRequest(log);

        FieldMerge merge = new FieldMerge(isNewer(op, log.getEditedAt(), log.getUpdatedAt()));
        DailyLogRequest started = new DailyLogRequest(
                base(base.sleepMinutes(), server.sleepMinutes(), log.getImportedSleepMinutes(), phone.sleepMinutes()),
                base(base.steps(), server.steps(), log.getImportedSteps(), phone.steps()),
                base.energy(),
                base.painNotes(),
                base.recoveryNotes(),
                base.estimatedCalories(),
                base.estimatedProteinGrams(),
                base(base.sleepStart(), server.sleepStart(), log.getImportedSleepStart(), phone.sleepStart()),
                base(base.wakeTime(), server.wakeTime(), log.getImportedWakeTime(), phone.wakeTime()),
                base.lateReason());
        DailyLogRequest merged = DailyLogPersistenceService.merge(merge, started, server, phone);
        if (isNew || !merged.equals(server)) {
            Instant editedAt = latest(op, log.getEditedAt());
            log.setDate(op.date());
            DailyLogPersistenceService.replaceDetails(log, merged);
            log.setEditedAt(editedAt);
            dailyLogRepository.saveAndFlush(log);
        }
        return Outcome.of(merge, server);
    }

    /** Fills what nobody typed. It is not an edit, so it leaves editedAt alone. */
    private void importHealth(SyncRequest.HealthDay day) {
        Integer steps = within(day.steps(), 200_000);
        Integer sleep = within(day.sleepMinutes(), 1440);
        LocalDateTime start = SleepTimes.toMinute(day.sleepStart());
        LocalDateTime wake = SleepTimes.toMinute(day.wakeTime());
        boolean night = day.date() != null && SleepTimes.isImportableNight(day.date(), start, wake);
        if (day.date() == null || (steps == null && sleep == null && !night)) {
            return;
        }
        try {
            write.executeWithoutResult(status -> {
                DailyLog log = dailyLogRepository.findLockedByDate(day.date()).orElseGet(DailyLog::new);
                boolean fillSteps = canFill(steps, log.getSteps(), log.getImportedSteps());
                boolean fillSleep = canFill(sleep, log.getSleepMinutes(), log.getImportedSleepMinutes());
                boolean fillStart = night && canFill(start, log.getSleepStart(), log.getImportedSleepStart());
                boolean fillWake = night && canFill(wake, log.getWakeTime(), log.getImportedWakeTime());
                // A typed time can contradict the other one from the band.
                if (SleepTimes.problem(
                                day.date(),
                                fillStart ? start : log.getSleepStart(),
                                fillWake ? wake : log.getWakeTime())
                        .isPresent()) {
                    fillStart = false;
                    fillWake = false;
                }
                if (!fillSteps && !fillSleep && !fillStart && !fillWake) {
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
                if (fillStart) {
                    log.setSleepStart(start);
                    log.setImportedSleepStart(start);
                }
                if (fillWake) {
                    log.setWakeTime(wake);
                    log.setImportedWakeTime(wake);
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

    private static <T> boolean canFill(T value, T current, T imported) {
        return value != null && !value.equals(current) && (current == null || current.equals(imported));
    }

    /** An imported value is nobody's edit, so a phone edit replaces it whatever its time. */
    private static <T> T base(T base, T server, T imported, T phone) {
        return server != null && server.equals(imported) && !Objects.equals(phone, base) ? server : base;
    }

    private Outcome saveBodyMetric(SyncRequest.Op op) {
        BodyMetricRequest phone = BodyMetricService.canonical(body(op, BodyMetricRequest.class));
        BodyMetricRequest base = BodyMetricService.canonical(base(op, BodyMetricRequest.class));
        BodyMetric metric = bodyMetricRepository.findLockedByDate(phone.date()).orElseGet(BodyMetric::new);
        boolean isNew = metric.getId() == null;
        // A weigh-in is known by its date. One made after the deletion is a new record.
        if (isNew
                && (op.base() == null
                        ? deletedRecords.containsMetricDeletedAfter(phone.date(), occurredAt(op))
                        : deletedRecords.containsMetric(phone.date()))) {
            throw new RecordDeletedException("measurement");
        }
        BodyMetricRequest server = isNew ? base : BodyMetricService.toRequest(metric);

        FieldMerge merge = new FieldMerge(isNewer(op, metric.getEditedAt(), metric.getCreatedAt()));
        BodyMetricRequest merged = BodyMetricService.merge(merge, base, server, phone);
        if (isNew || !merged.equals(server)) {
            Instant editedAt = latest(op, metric.getEditedAt());
            BodyMetricService.replaceDetails(metric, merged);
            metric.setEditedAt(editedAt);
            bodyMetricRepository.saveAndFlush(metric);
        }
        return Outcome.of(merge, server);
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
        return Outcome.of(merge, server);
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
        return Outcome.of(merge, server);
    }

    private Outcome saveMove(SyncRequest.Op op) {
        if (op.date() == null) {
            throw new IllegalArgumentException("date is required");
        }
        workoutMoveService.replay(
                op.date(),
                base(op, WorkoutMoveRequest.class).to(),
                objectMapper.convertValue(op.body(), WorkoutMoveRequest.class).to(),
                occurredAt(op));
        return new Outcome(List.of(), null);
    }

    private Outcome saveMissedReason(SyncRequest.Op op) {
        if (op.date() == null) {
            throw new IllegalArgumentException("date is required");
        }
        MissedReason base = base(op, MissedReasonRequest.class).reason();
        MissedWorkoutReason row = missedReasonService.find(op.date());
        boolean isNew = row.getEditedAt() == null;
        MissedReason server = isNew ? base : row.getReason();

        FieldMerge merge = new FieldMerge(isNewer(op, row.getEditedAt(), null));
        MissedReason merged = merge.pick(
                "reason",
                base,
                server,
                objectMapper.convertValue(op.body(), MissedReasonRequest.class).reason());
        if (isNew || merged != server) {
            missedReasonService.store(row, merged, latest(op, row.getEditedAt()));
        }
        return Outcome.of(merge, server);
    }

    /** Deleting is a field like the others, so an edit made elsewhere since then is not lost without a word. */
    private Outcome saveActivity(SyncRequest.Op op) {
        if (op.clientId() == null) {
            throw new IllegalArgumentException("An activity ID is required");
        }
        ActivityRequest phone = ActivityService.canonical(body(op, ActivityRequest.class));
        ActivityRequest base = ActivityService.canonical(base(op, ActivityRequest.class));
        Activity activity = activityService.find(op.clientId());
        boolean isNew = activity.getEditedAt() == null;
        ActivityRequest server = isNew ? base : ActivityService.toRequest(activity);

        FieldMerge merge = new FieldMerge(isNewer(op, activity.getEditedAt(), null));
        ActivityRequest merged = new ActivityRequest(
                merge.pick("date", base.date(), server.date(), phone.date()),
                merge.pick("name", base.name(), server.name(), phone.name()),
                merge.pick("minutes", base.minutes(), server.minutes(), phone.minutes()),
                merge.pick("note", base.note(), server.note(), phone.note()),
                merge.pick("deleted", base.deleted(), server.deleted(), phone.deleted()));
        if (isNew || !merged.equals(server)) {
            activityService.store(activity, isNew ? phone : merged, latest(op, activity.getEditedAt()));
        }
        return Outcome.of(merge, server);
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

    private static RoutineRequest canonical(RoutineRequest request) {
        return new RoutineRequest(
                request.name() == null ? null : request.name().strip(),
                nullSafe(request.exercises()).stream()
                        .map(exercise -> new PlanExercise(
                                exercise.name().strip(),
                                exercise.sets(),
                                FieldMerge.blankToNull(exercise.setPrescription()),
                                FieldMerge.blankToNull(exercise.reps()),
                                FieldMerge.blankToNull(exercise.rir()),
                                FieldMerge.blankToNull(exercise.rest()),
                                FieldMerge.blankToNull(exercise.notes())))
                        .toList(),
                request.archived());
    }
}
